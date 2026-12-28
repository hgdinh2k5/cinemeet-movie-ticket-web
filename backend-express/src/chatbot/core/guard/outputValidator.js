export class OutputValidator {
  constructor(outputFormat = 'PLAIN_TEXT') {
    this.outputFormat = outputFormat;
  }

  validate(rawText, { groundingText = '', allowedTimes = [], allowedAmounts = [] } = {}) {
    if (!rawText || typeof rawText !== 'string') {
      return { valid: false, reason: 'empty_output' };
    }

    let text = rawText.trim();
    if (!text) return { valid: false, reason: 'empty_output' };
    if (text.length > 4000) return { valid: false, reason: 'too_long' };

    // Reject fabricated URLs or leaked secret markers
    if (/https?:\/\/|www\./i.test(text)) {
      return { valid: false, reason: 'contains_url' };
    }
    if (/(api[_\s-]?key|jwt[_\s-]?secret|system prompt|LLM_API_KEY|AIza[0-9A-Za-z_-]{10,}|AQ\.[0-9A-Za-z_-]{15,})/i.test(text)) {
      return { valid: false, reason: 'contains_secret_or_prompt_leak' };
    }

    // Strip markdown formatting if client renders PLAIN_TEXT
    if (this.outputFormat === 'PLAIN_TEXT') {
      text = text
        .replace(/\*\*(.*?)\*\*/g, '$1')
        .replace(/__(.*?)__/g, '$1')
        .replace(/`([^`]*)`/g, '$1')
        .replace(/^#{1,6}\s+/gm, '')
        .replace(/^\s*[-*]\s+/gm, '• ')
        .trim();
    }

    // Check ending punctuation (allow closing quote/paren/emoji too)
    if (!/[.!?)…"'”’\]]$/.test(text) && !/[\p{Emoji_Presentation}\p{Extended_Pictographic}]$/u.test(text)) {
      if (text.length >= 10 && /[\p{L}\p{N}]$/u.test(text)) {
        text = `${text}.`;
      } else {
        return { valid: false, reason: 'truncated_sentence' };
      }
    }

    // Cross-check monetary values mentioned in answer against groundingText / allowedAmounts
    const moneyMatches = [...text.matchAll(/(\d{1,3}(?:[.,]\d{3})+)\s*(?:vnđ|vnd|đ|₫|dong)/gi)];
    if (moneyMatches.length > 0) {
      const normalizedGrounding = String(groundingText || '').replace(/[.,\s]/g, '');
      const allowedSet = new Set(allowedAmounts.map((n) => String(Math.round(Number(n) || 0))));
      for (const m of moneyMatches) {
        const digits = m[1].replace(/[.,]/g, '');
        if (!allowedSet.has(digits) && !normalizedGrounding.includes(digits)) {
          return { valid: false, reason: `ungrounded_amount:${m[1]}` };
        }
      }
    }

    // Cross-check HH:mm times mentioned in answer against groundingText / allowedTimes
    const timeMatches = [...text.matchAll(/\b([01]?\d|2[0-3]):([0-5]\d)\b/g)];
    if (timeMatches.length > 0) {
      const allowedTimeSet = new Set(allowedTimes.map((t) => String(t).trim()));
      for (const m of timeMatches) {
        const hhmm = `${String(Number(m[1])).padStart(2, '0')}:${m[2]}`;
        if (
          !allowedTimeSet.has(hhmm) &&
          !groundingText.includes(hhmm) &&
          !groundingText.includes(m[0])
        ) {
          return { valid: false, reason: `ungrounded_time:${hhmm}` };
        }
      }
    }

    return { valid: true, text };
  }
}
