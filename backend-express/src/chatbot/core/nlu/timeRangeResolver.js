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

  // "sau 8h" / "tu 19h" / "sau 8g toi"
  const afterMatch = q.match(/\b(?:sau|tu)\s*(\d{1,2})\s*(?::|h|g|gio)\s*(\d{1,2})?\s*(sang|chieu|toi|dem|am|pm)?\b/);
  if (afterMatch) {
    let h = Number(afterMatch[1]);
    const m = afterMatch[2] ? Number(afterMatch[2]) : 0;
    const period = afterMatch[3];
    if (h >= 1 && h <= 11 && (period === 'pm' || period === 'toi' || period === 'chieu' || period === 'dem' || /\btoi\b/.test(q))) {
      h += 12;
    } else if (h === 12 && (period === 'am' || period === 'sang' || period === 'dem')) {
      h = 0;
    }
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      fromTime = `${pad2(h)}:${pad2(m)}`;
      toTime = toTime || '23:59';
    }
  }

  // Exact time patterns: "19:30", "08:00", "19h30", "19h", "8g toi", "20g", "7h30 toi", "21 gio 30", "8pm"
  let exactMatch = q.match(/\b(\d{1,2})\s*(:|h|g|gio)\s*(\d{2})?(?:\s*(sang|trua|chieu|toi|dem|pm|am))?\b/);
  if (!exactMatch) {
    const amPmMatch = q.match(/\b(\d{1,2})\s*(am|pm)\b/);
    if (amPmMatch) {
      exactMatch = [amPmMatch[0], amPmMatch[1], '', undefined, amPmMatch[2]];
    }
  }
  if (exactMatch && !/\b(?:sau|tu|duoi)\s*\d{1,2}\s*(?::|h|g|gio)/.test(q)) {
    const rawHourStr = exactMatch[1];
    const sep = exactMatch[2];
    const rawMinStr = exactMatch[3];
    let h = Number(rawHourStr);
    const m = rawMinStr ? Number(rawMinStr) : 0;
    const period = exactMatch[4];
    const isExplicit24h = sep === ':' && rawHourStr.length === 2 && Boolean(rawMinStr);

    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      if (period === 'pm' || period === 'toi' || period === 'chieu' || period === 'dem') {
        if (h >= 1 && h <= 11) h += 12;
        else if (h === 12 && period === 'dem') h = 0;
        exactTime = `${pad2(h)}:${pad2(m)}`;
      } else if (period === 'am' || period === 'sang') {
        if (h === 12) h = 0;
        exactTime = `${pad2(h)}:${pad2(m)}`;
      } else if (period === 'trua') {
        exactTime = `${pad2(h)}:${pad2(m)}`;
      } else if (isExplicit24h || h >= 12 || h === 0) {
        exactTime = `${pad2(h)}:${pad2(m)}`;
      } else if (/\b(toi|chieu|dem)\b/.test(q)) {
        if (h >= 1 && h <= 11) h += 12;
        else if (h === 12 && /\bdem\b/.test(q)) h = 0;
        exactTime = `${pad2(h)}:${pad2(m)}`;
      } else if (/\bsang\b/.test(q)) {
        if (h === 12) h = 0;
        exactTime = `${pad2(h)}:${pad2(m)}`;
      } else if (/\btrua\b/.test(q)) {
        exactTime = `${pad2(h)}:${pad2(m)}`;
      } else {
        // Ambiguous e.g. "8g" / "8h" / "8:00" without sang/toi and without leading zero
        isAmbiguousHour = true;
        rawHour = { hour: h, minute: m };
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
