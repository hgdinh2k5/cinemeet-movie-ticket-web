export const normalizeText = (text = '') => {
  return String(text)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .replace(/[^\p{L}\p{N}\s:/.-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

export const normalizeSimple = (text = '') => {
  return normalizeText(text)
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

export const tokenize = (text = '') => {
  const clean = normalizeSimple(text);
  return clean ? clean.split(' ').filter(Boolean) : [];
};

export const containsPhrase = (normalizedHaystack, normalizedPhrase) => {
  if (!normalizedHaystack || !normalizedPhrase) return false;
  const h = ` ${normalizeSimple(normalizedHaystack)} `;
  const p = ` ${normalizeSimple(normalizedPhrase)} `;
  return p.trim().length > 0 && h.includes(p);
};

export const formatVnd = (amount) => {
  const num = Math.round(Number(amount) || 0);
  return `${num.toLocaleString('vi-VN')} VNĐ`;
};
