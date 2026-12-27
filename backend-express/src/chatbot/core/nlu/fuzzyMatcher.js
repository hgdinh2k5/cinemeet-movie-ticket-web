import { normalizeSimple, tokenize } from './textNormalizer.js';

const levenshtein = (a, b) => {
  if (a === b) return 0;
  const al = a.length;
  const bl = b.length;
  if (al === 0) return bl;
  if (bl === 0) return al;

  const dp = Array.from({ length: al + 1 }, () => new Array(bl + 1).fill(0));
  for (let i = 0; i <= al; i += 1) dp[i][0] = i;
  for (let j = 0; j <= bl; j += 1) dp[0][j] = j;

  for (let i = 1; i <= al; i += 1) {
    for (let j = 1; j <= bl; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[al][bl];
};

const stringSimilarity = (a, b) => {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const dist = levenshtein(a, b);
  return 1 - dist / Math.max(a.length, b.length);
};

export const scoreNameMatch = (queryText, candidateText) => {
  const q = normalizeSimple(queryText);
  const c = normalizeSimple(candidateText);
  if (!q || !c) return 0;
  if (q === c) return 1.0;

  // Contained phrase check (e.g. "dune" inside "dune hanh tinh cat phan hai", or vice versa inside user sentence)
  if (c.length >= 2 && ` ${q} `.includes(` ${c} `)) {
    return c.length >= 3 ? 0.94 : 0.88;
  }
  if (q.length >= 3 && ` ${c} `.includes(` ${q} `)) {
    const ratio = q.length / c.length;
    return Math.min(0.95, Math.max(0.86, 0.8 + ratio * 0.15));
  }

  const qTokens = tokenize(q);
  const cTokens = tokenize(c);
  if (qTokens.length === 0 || cTokens.length === 0) return 0;

  // Token overlap (recall of candidate tokens in query, or query tokens in candidate)
  let hitC = 0;
  for (const ct of cTokens) {
    if (qTokens.some((qt) => qt === ct || (qt.length >= 3 && ct.length >= 3 && stringSimilarity(qt, ct) >= 0.8))) {
      hitC += 1;
    }
  }
  const recallC = hitC / cTokens.length;

  let hitQ = 0;
  for (const qt of qTokens) {
    if (cTokens.some((ct) => ct === qt || (qt.length >= 3 && ct.length >= 3 && stringSimilarity(qt, ct) >= 0.8))) {
      hitQ += 1;
    }
  }
  const recallQ = hitQ / qTokens.length;

  const tokenScore = Math.max(
    recallC * 0.92,
    recallC >= 0.5 ? recallQ * 0.86 : recallQ * recallC * 1.1
  );
  const editScore = stringSimilarity(q, c);
  return Math.max(tokenScore, editScore);
};

export const fuzzyFind = (queryText, items, getTexts, { limit = 5, minScore = 0.55 } = {}) => {
  if (!queryText || !Array.isArray(items) || items.length === 0) return [];
  const scored = [];

  for (const item of items) {
    const texts = (getTexts(item) || []).filter(Boolean);
    let bestScore = 0;
    for (const t of texts) {
      const s = scoreNameMatch(queryText, t);
      if (s > bestScore) bestScore = s;
    }
    if (bestScore >= minScore) {
      scored.push({ item, score: Number(bestScore.toFixed(3)) });
    }
  }

  return scored.sort((a, b) => b.score - a.score).slice(0, limit);
};
