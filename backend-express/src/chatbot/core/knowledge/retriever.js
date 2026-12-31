import { containsPhrase, normalizeSimple, tokenize } from '../nlu/textNormalizer.js';

const FAQ_STOP_WORDS = new Set([
  'la', 'gi', 'vay', 'nhi', 'a', 'the', 'nao', 'nhu', 'co', 'khong',
  'duoc', 'cho', 'hoi', 'minh', 'toi', 'ban', 'cua', 'o', 'dau', 'sao',
  'nay', 'do', 'kia', 'mot', 'cac', 'nhung', 'va', 'hay', 'hoac', 'voi',
  'de', 'thi', 'ma', 'nghia', 'giai', 'thich', 'hieu', 'biet', 'dung', 'lam',
]);

export class Retriever {
  constructor(knowledgeRepository) {
    this.repo = knowledgeRepository;
  }

  retrieve({ topic, query, role = 'GUEST', maxSections = 4 }) {
    const effectiveRole = role === 'INTERNAL' ? 'CUSTOMER' : role;
    const queryTokens = tokenize(query);
    const allSections = this.repo.knowledgeSections.filter(
      (sec) =>
        (sec.roles.includes(effectiveRole) || sec.roles.includes('ALL')) &&
        (sec.topic !== 'CINEMEET_INFO' || topic === 'CINEMEET_INFO')
    );

    const scored = allSections
      .filter((sec) => sec.topic !== 'LIMITS')
      .map((sec) => {
        let score = 0;
        if (topic && sec.topic === topic.toUpperCase()) score += 10;
        for (const t of queryTokens) {
          if (t.length >= 2 && sec.normalizedTokens.has(t)) score += 1;
        }
        return { sec, score };
      })
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, Math.max(1, maxSections - 1))
      .map((item) => item.sec);

    const limitsSection = allSections.find((sec) => sec.topic === 'LIMITS');
    if (limitsSection) {
      scored.push(limitsSection);
    }
    return scored;
  }

  findBestFaq({ query, topic, role = 'GUEST', minScore = 0.5 }) {
    const effectiveRole = role === 'INTERNAL' ? 'CUSTOMER' : role;
    const normQuery = normalizeSimple(query);
    const contentQueryTokens = new Set(tokenize(query).filter((t) => !FAQ_STOP_WORDS.has(t)));
    if (!normQuery) return null;

    let best = null;
    for (const entry of this.repo.faqEntries) {
      if (entry.topic === 'CINEMEET_INFO' && topic !== 'CINEMEET_INFO') continue;
      const roles = (entry.roles || []).map((r) => r.toUpperCase());
      if (roles.length > 0 && !roles.includes(effectiveRole) && !roles.includes('ALL')) continue;

      let bestScore = 0;
      if (topic && entry.topic === topic) {
        bestScore = Math.max(bestScore, 0.55);
      }

      for (const alias of entry.normalizedAliases || []) {
        if (normQuery === alias) {
          bestScore = 1.0;
          break;
        }
        if (alias.length >= 4 && containsPhrase(normQuery, alias)) {
          bestScore = Math.max(bestScore, 0.9);
          continue;
        }
        if (normQuery.length >= 5 && containsPhrase(alias, normQuery)) {
          bestScore = Math.max(bestScore, 0.85);
          continue;
        }
        const contentAliasTokens = tokenize(alias).filter((t) => !FAQ_STOP_WORDS.has(t));
        if (contentAliasTokens.length === 0 || contentQueryTokens.size === 0) {
          continue;
        }
        let contentHits = 0;
        for (const t of contentAliasTokens) {
          if (contentQueryTokens.has(t)) contentHits += 1;
        }
        if (contentHits >= 1) {
          // Single-token content aliases must not override multi-token questions (e.g. "ve cua toi" vs "huy ve hoan tien")
          if (contentAliasTokens.length === 1 && contentQueryTokens.size >= 3) {
            continue;
          }
          const recallA = contentHits / contentAliasTokens.length;
          const recallQ = contentHits / contentQueryTokens.size;
          const overlap = recallA >= 0.75 ? 0.55 + recallA * 0.3 : recallA * recallQ * 0.9;
          bestScore = Math.max(bestScore, overlap);
        }
      }

      const topicBonus = topic && entry.topic === topic ? 0.1 : 0;
      const finalScore = bestScore >= minScore ? bestScore + topicBonus : bestScore;
      if (bestScore >= minScore && (!best || finalScore > best.score)) {
        best = { entry, score: finalScore };
      }
    }

    return best;
  }
}
