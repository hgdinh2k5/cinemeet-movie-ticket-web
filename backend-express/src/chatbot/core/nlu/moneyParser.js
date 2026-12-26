import { normalizeText } from './textNormalizer.js';

export const parseMoney = (text) => {
  const q = normalizeText(text);
  // Match e.g. "200k", "150 nghin", "150 ngan", "1 trieu", "150000 vnd"
  const trieuMatch = q.match(/(\d+(?:[.,]\d+)?)\s*(?:trieu|tr)\b/);
  if (trieuMatch) {
    return Math.round(parseFloat(trieuMatch[1].replace(',', '.')) * 1_000_000);
  }
  const kMatch = q.match(/(\d+(?:[.,]\d+)?)\s*(?:k|nghin|ngan)\b/);
  if (kMatch) {
    return Math.round(parseFloat(kMatch[1].replace(',', '.')) * 1_000);
  }
  const vndMatch = q.match(/(\d{1,3}(?:[.,]\d{3})+|\d{5,})\s*(?:d|đ|vnd|dong)?\b/);
  if (vndMatch) {
    return Number(vndMatch[1].replace(/[.,]/g, ''));
  }
  return null;
};
