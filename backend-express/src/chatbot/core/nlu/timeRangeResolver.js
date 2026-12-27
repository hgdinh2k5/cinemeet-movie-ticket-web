import { normalizeText } from './textNormalizer.js';

const pad2 = (n) => String(n).padStart(2, '0');

export const resolveTimeRange = (text) => {
  const q = normalizeText(text);
  let fromTime = null;
  let toTime = null;
  let exactTime = null;
  let isAmbiguousHour = false;
  let rawHour = null;

  // Named periods
  if (/\bsang\b/.test(q)) {
    fromTime = '06:00';
    toTime = '11:59';
  } else if (/\btrua\b/.test(q)) {
    fromTime = '11:00';
    toTime = '13:59';
  } else if (/\bchieu\b/.test(q)) {
    fromTime = '13:00';
    toTime = '17:59';
  } else if (/\b(toi|toi nay|buoi toi)\b/.test(q)) {
    fromTime = '18:00';
    toTime = '23:59';
  } else if (/\b(khuya|muon|dem)\b/.test(q)) {
    fromTime = '21:30';
    toTime = '23:59';
  }

  // "sau 8h" / "tu 19h"
  const afterMatch = q.match(/\b(?:sau|tu)\s*(\d{1,2})\s*(?:h|:|gio)\s*(\d{1,2})?\s*(sang|chieu|toi|dem)?\b/);
  if (afterMatch) {
    let h = Number(afterMatch[1]);
    const m = afterMatch[2] ? Number(afterMatch[2]) : 0;
    const period = afterMatch[3];
    if (h >= 1 && h <= 11 && (period === 'toi' || period === 'chieu' || period === 'dem' || /\btoi\b/.test(q))) {
      h += 12;
    }
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      fromTime = `${pad2(h)}:${pad2(m)}`;
      toTime = toTime || '23:59';
    }
  }

  // Exact time patterns: "19:30", "19h30", "19h", "7h30 toi", "21 gio 30"
  const exactMatch = q.match(/\b(\d{1,2})\s*(?::|h|gio)\s*(\d{2})?\s*(sang|trua|chieu|toi|dem|pm|am)?\b/);
  if (exactMatch && !/\b(?:sau|tu)\s*\d{1,2}\s*(?:h|:|gio)/.test(q)) {
    let h = Number(exactMatch[1]);
    const m = exactMatch[2] ? Number(exactMatch[2]) : 0;
    const period = exactMatch[3];

    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      if (period === 'pm' || period === 'toi' || period === 'chieu' || period === 'dem') {
        if (h >= 1 && h <= 11) h += 12;
        exactTime = `${pad2(h)}:${pad2(m)}`;
      } else if (period === 'am' || period === 'sang') {
        if (h === 12) h = 0;
        exactTime = `${pad2(h)}:${pad2(m)}`;
      } else if (h >= 1 && h <= 11) {
        if (/\b(toi|chieu|dem)\b/.test(q)) {
          exactTime = `${pad2(h + 12)}:${pad2(m)}`;
        } else if (/\bsang\b/.test(q)) {
          exactTime = `${pad2(h)}:${pad2(m)}`;
        } else {
          // Ambiguous e.g. "7h" without sang/toi
          isAmbiguousHour = true;
          rawHour = { hour: h, minute: m };
          exactTime = `${pad2(h)}:${pad2(m)}`;
        }
      } else {
        exactTime = `${pad2(h)}:${pad2(m)}`;
      }
    }
  }

  return {
    fromTime,
    toTime,
    exactTime,
    isAmbiguousHour,
    rawHour,
  };
};
