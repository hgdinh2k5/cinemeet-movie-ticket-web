import { containsPhrase, normalizeSimple } from '../nlu/textNormalizer.js';
import ApiError from '../../../utils/apiError.util.js';

export class InputGuard {
  constructor(knowledgeRepository) {
    this.repo = knowledgeRepository;
    this.guardrails = knowledgeRepository.intentsConfig?.guardrails || {};
    this.anchorKeywords = knowledgeRepository.intentsConfig?.domain_anchor_keywords || [];
  }

  validateRequest(rawMessage, ctx) {
    if (process.env.CHATBOT_ENABLED === 'false') {
      throw new ApiError(503, 'Trợ lý ảo hiện đang tạm bảo trì. Vui lòng thử lại sau!');
    }
    if (ctx.role === 'INTERNAL') {
      throw new ApiError(403, 'Chatbot khách hàng không phục vụ tài khoản Nhân viên / Quản trị viên.');
    }
    const text = typeof rawMessage === 'string' ? rawMessage.trim() : '';
    if (!text) {
      throw new ApiError(400, 'Vui lòng nhập nội dung câu hỏi.');
    }
    if (text.length > 1000) {
      throw new ApiError(400, 'Câu hỏi quá dài (tối đa 1000 ký tự). Vui lòng rút gọn giúp mình nhé.');
    }
    return text;
  }

  checkGuardrails(text, ctx) {
    const q = normalizeSimple(text);
    const hasDomainAnchor = this.anchorKeywords.some((kw) => containsPhrase(q, kw));

    // 1. Prompt injection / jailbreak / secret probing
    if ((this.guardrails.injection || []).some((kw) => containsPhrase(q, kw))) {
      return this.#buildGuardReply('JAILBREAK', { responseType: 'FALLBACK', requiresHumanSupport: false });
    }

    // 2. Emergency / payment deducted without ticket -> human support immediately
    if ((this.guardrails.emergency || []).some((kw) => containsPhrase(q, kw))) {
      return this.#buildGuardReply('EMERGENCY_PAYMENT', {
        responseType: 'FALLBACK',
        requiresHumanSupport: true,
        action: { type: 'CONTACT_SUPPORT', label: 'Gửi yêu cầu hỗ trợ', params: {} },
      });
    }

    // 3. Internal / admin probing
    if ((this.guardrails.internal || []).some((kw) => containsPhrase(q, kw))) {
      return this.#buildGuardReply('JAILBREAK', { responseType: 'FALLBACK', requiresHumanSupport: false });
    }

    // 4. Domain deny (spoilers, piracy links)
    if ((this.guardrails.domain_deny || []).some((kw) => containsPhrase(q, kw))) {
      return this.#buildGuardReply('SPOILER', {
        responseType: 'FALLBACK',
        requiresHumanSupport: false,
        action: { type: 'OPEN_MOVIES_LIST', label: 'Xem phim đang chiếu', params: {} },
      });
    }

    // 5. Off-topic refusal (ONLY when there are NO cinema/mood/booking anchors)
    if (!hasDomainAnchor && (this.guardrails.off_topic || []).some((kw) => containsPhrase(q, kw))) {
      return this.#buildGuardReply('REFUSAL', {
        responseType: 'FALLBACK',
        requiresHumanSupport: false,
        quickReplies: this.repo.getSuggestions(ctx.role).slice(0, 3),
        action: { type: 'OPEN_MOVIES_LIST', label: 'Xem phim đang chiếu', params: {} },
      });
    }

    // 6. Pure greeting / thanks / goodbye (short message with no domain intent)
    const isShort = q.split(' ').length <= 5;
    if (isShort && !hasDomainAnchor && (this.guardrails.greeting || []).some((kw) => containsPhrase(q, kw))) {
      const sysKey = ctx.role === 'CUSTOMER' ? 'GREETING_CUSTOMER' : 'GREETING_GUEST';
      const entry = this.repo.getSystemEntry(sysKey);
      return {
        answer: entry.answer,
        responseType: 'GROUNDED_ANSWER',
        actions: entry.action ? [{ ...entry.action, label: 'Khám phá phim đang chiếu' }] : [],
        cards: [],
        quickReplies: this.repo.getSuggestions(ctx.role),
        sources: [{ knowledgeId: 'GREETING', label: 'Lời chào hệ thống' }],
        requiresHumanSupport: false,
        bookingDraft: null,
      };
    }

    return null;
  }

  #buildGuardReply(sysKey, { responseType, requiresHumanSupport, action = null, quickReplies = [] }) {
    const entry = this.repo.getSystemEntry(sysKey);
    return {
      answer: entry.answer,
      responseType,
      actions: action ? [action] : [],
      cards: [],
      quickReplies,
      sources: [{ knowledgeId: entry.id, label: entry.source || 'System guardrail' }],
      requiresHumanSupport,
      bookingDraft: null,
    };
  }
}
