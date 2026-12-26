import { normalizeSimple, tokenize } from '../nlu/textNormalizer.js';

export class Retriever {
  constructor(knowledgeRepository) {
    this.repo = knowledgeRepository;
  }

  retrieve({ topic, query, role = 'GUEST', maxSections = 4 }) {
    const effectiveRole = role === 'INTERNAL' ? 'CUSTOMER' : role;
    const queryTokens = tokenize(query);
    const allSections = this.repo.knowledgeSections.filter(
      (sec) => sec.roles.includes(effectiveRole) || sec.roles.includes('ALL')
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
    const queryTokens = new Set(tokenize(query));
    if (!normQuery) return null;

    let best = null;
    for (const entry of this.repo.faqEntries) {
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
        if (normQuery.includes(alias) || alias.includes(normQuery)) {
          bestScore = Math.max(bestScore, 0.85);
          continue;
        }
        const aliasTokens = tokenize(alias);
        if (aliasTokens.length > 0 && queryTokens.size > 0) {
          let hits = 0;
          for (const t of aliasTokens) {
            if (queryTokens.has(t)) hits += 1;
          }
          const overlap = hits / Math.max(aliasTokens.length, 1);
          bestScore = Math.max(bestScore, overlap);
        }
      }

      if (bestScore >= minScore && (!best || bestScore > best.score)) {
        best = { entry, score: bestScore };
      }
    }

    return best;
  }
}
