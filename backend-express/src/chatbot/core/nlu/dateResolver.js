import { getVietnamParts } from '../context/runtimeContext.js';
import { normalizeText } from './textNormalizer.js';

const pad2 = (n) => String(n).padStart(2, '0');

const addDays = (dateStr, days) => {
  const d = new Date(`${dateStr}T12:00:00+07:00`);
  d.setUTCDate(d.getUTCDate() + days);
  return getVietnamParts(d).dateStr;
};

const WEEKDAY_ALIASES = [
  { day: 0, patterns: ['chu nhat', 'cn'] },
  { day: 1, patterns: ['thu 2', 'thu hai', 't2'] },
  { day: 2, patterns: ['thu 3', 'thu ba', 't3'] },
  { day: 3, patterns: ['thu 4', 'thu tu', 't4'] },
  { day: 4, patterns: ['thu 5', 'thu nam', 't5'] },
  { day: 5, patterns: ['thu 6', 'thu sau', 't6'] },
  { day: 6, patterns: ['thu 7', 'thu bay', 't7'] },
];

export const resolveDate = (text, now = new Date()) => {
  const q = normalizeText(text);
  const vn = getVietnamParts(now);
  const today = vn.dateStr;

  // Explicit ISO date yyyy-MM-dd
  const isoMatch = q.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${y}-${pad2(Number(m))}-${pad2(Number(d))}`;
  }

  // Explicit dd/MM or dd/MM/yyyy or dd-MM
  const dmyMatch = q.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](20\d{2}))?\b/);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    let year = dmyMatch[3] ? Number(dmyMatch[3]) : vn.year;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      let candidate = `${year}-${pad2(month)}-${pad2(day)}`;
      if (!dmyMatch[3] && candidate < today) {
        candidate = `${year + 1}-${pad2(month)}-${pad2(day)}`;
      }
      return candidate;
    }
  }

  if (/\b(ngay kia|mot)\b/.test(q)) {
    return addDays(today, 2);
  }
  if (/\b(ngay mai|mai)\b/.test(q)) {
    return addDays(today, 1);
  }
  if (/\b(hom nay|toi nay|sang nay|chieu nay|trua nay|dem nay|dem|nay)\b/.test(q)) {
    return today;
  }

  // Weekend -> nearest Saturday (or today if Sat/Sun)
  if (/\bcuoi tuan\b/.test(q)) {
    if (vn.dayOfWeek === 6 || vn.dayOfWeek === 0) return today;
    const daysUntilSat = (6 - vn.dayOfWeek + 7) % 7;
    return addDays(today, daysUntilSat);
  }

  // Weekday
  const nextWeek = /\btuan sau\b|\btuan toi\b/.test(q);
  for (const entry of WEEKDAY_ALIASES) {
    const hit = entry.patterns.some((p) => new RegExp(`\\b${p}\\b`).test(q));
    if (hit) {
      let diff = (entry.day - vn.dayOfWeek + 7) % 7;
      if (nextWeek) diff += 7;
      return addDays(today, diff);
    }
  }

  return null;
};

export const formatDateDisplay = (dateStr) => {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr || '';
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y}`;
};
