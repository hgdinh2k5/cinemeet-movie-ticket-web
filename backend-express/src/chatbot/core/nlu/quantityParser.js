import { normalizeSimple } from './textNormalizer.js';

export const parseSeatLabels = (text) => {
  const upper = String(text || '').toUpperCase();
  const matches = [];
  const regex = /(?:GHẾ|GHE|CHỖ|CHO|VỊ TRÍ|VI TRI)\s+([A-Z]\s*\d{1,2}(?:\s*(?:,|VÀ|VA|&|\s)\s*[A-Z]\s*\d{1,2})*)/gi;
  let m;
  while ((m = regex.exec(upper)) !== null) {
    const chunk = m[1];
    const codes = chunk.match(/\b([A-Z])\s*(\d{1,2})\b/g) || [];
    for (const c of codes) {
      const normalized = c.replace(/\s+/g, '');
      // Exclude age ratings like T13, T16, T18 and room formats 2D/3D
      if (/^T(13|16|18)$/.test(normalized)) continue;
      if (!matches.includes(normalized)) matches.push(normalized);
    }
  }

  // Fallback: standalone explicit seat codes after comma or multiple codes like "C4, C5"
  if (matches.length === 0) {
    const direct = upper.match(/\b([A-J])(\d{1,2})\b/g) || [];
    for (const c of direct) {
      if (/^T(13|16|18)$/.test(c)) continue;
      if (/^Q\d{1,2}$/.test(c)) continue; // Q7 = Quận 7
      if (/^P\d{1,2}$/.test(c)) continue; // P1 = Phòng 1
      if (!matches.includes(c)) matches.push(c);
    }
  }

  return matches;
};

export const parseTicketCount = (text, explicitSeatLabels = []) => {
  if (explicitSeatLabels.length > 0) {
    return explicitSeatLabels.length;
  }

  const q = normalizeSimple(text);
  // Look for "<N> ve" or "<N> nguoi" or "<N> cho"
  const veMatch = q.match(/\b(\d{1,2})\s*(?:ve|cho|ghe|nguoi)\b/);
  if (veMatch) {
    const n = Number(veMatch[1]);
    if (n >= 1 && n <= 10) return n;
  }

  const wordMap = {
    mot: 1,
    hai: 2,
    ba: 3,
    bon: 4,
    tu: 4,
    nam: 5,
    sau: 6,
  };
  const wordMatch = q.match(/\b(mot|hai|ba|bon|nam|sau)\s*(?:ve|nguoi|cho)\b/);
  if (wordMatch && wordMap[wordMatch[1]]) {
    return wordMap[wordMatch[1]];
  }

  // Check if couple keyword is used alone e.g. "cap doi" -> don't assume unless booking phrase
  return null;
};

export const parseComboRequests = (text, activeCombos = []) => {
  const q = normalizeSimple(text);
  if (!q || !Array.isArray(activeCombos) || activeCombos.length === 0) return [];

  // Only inspect combos if message mentions combo / bap / nuoc or combo name
  const hasComboCue = /\b(combo|bap|nuoc|my combo|couple)\b/.test(q);
  if (!hasComboCue) return [];

  const results = [];
  for (const combo of activeCombos) {
    const normName = normalizeSimple(combo.name);
    const keyTokens = normName
      .split(' ')
      .filter((t) => t.length >= 2 && !['bap', 'nuoc', 'lon', 'vua', 'mot', 'hai', 'cho', 'va', 'nguoi', 'co'].includes(t));

    // Direct match phrases
    const baseName = normalizeSimple(combo.name.split('(')[0]);
    const distinctiveTokens = [];
    if (baseName.includes('my combo')) distinctiveTokens.push('my combo');
    if (baseName.includes('couple')) distinctiveTokens.push('couple combo', 'combo couple', 'couple');
    if (baseName.includes('solo')) distinctiveTokens.push('solo combo', 'combo solo', 'solo');
    if (baseName.includes('family')) distinctiveTokens.push('family combo', 'combo family', 'family');

    let matchedPhrase = null;
    if (baseName.length >= 4 && q.includes(baseName)) {
      matchedPhrase = baseName;
    } else {
      for (const dt of distinctiveTokens) {
        if (q.includes(dt)) {
          matchedPhrase = dt;
          break;
        }
      }
    }

    if (!matchedPhrase && keyTokens.length >= 2) {
      const hits = keyTokens.filter((t) => t !== 'combo' && q.includes(t));
      if (hits.length >= 1 && q.includes('combo')) {
        matchedPhrase = hits[0];
      }
    }

    if (matchedPhrase) {
      // Find quantity right before matchedPhrase or right before "combo"
      const escaped = matchedPhrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const qtyBefore = q.match(new RegExp(`\\b(\\d{1,2})\\s*(?:phan\\s*|ly\\s*|set\\s*)?(?:combo\\s*)?${escaped}\\b`));
      const qtyAfter = q.match(new RegExp(`${escaped}\\s*(?:x|\\*)\\s*(\\d{1,2})\\b`));
      const qty = qtyBefore ? Number(qtyBefore[1]) : qtyAfter ? Number(qtyAfter[1]) : 1;

      results.push({
        comboId: combo.id,
        name: combo.name,
        quantity: Math.max(1, Math.min(20, qty)),
        rawRequestedQuantity: qty,
      });
    }
  }

  // Generic "1 combo" / "2 combo" when only 1 matches or default to first combo mentioned as "combo bap nuoc"
  if (results.length === 0) {
    const generic = q.match(/\b(\d{1,2})\s*(?:phan\s*)?combo\b/);
    if (generic && activeCombos.length === 1) {
      const qty = Number(generic[1]);
      results.push({
        comboId: activeCombos[0].id,
        name: activeCombos[0].name,
        quantity: qty,
        rawRequestedQuantity: qty,
      });
    }
  }

  return results;
};
