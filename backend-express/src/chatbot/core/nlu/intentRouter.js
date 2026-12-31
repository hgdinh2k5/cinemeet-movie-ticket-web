import { containsPhrase, normalizeSimple, normalizeText } from './textNormalizer.js';

export class IntentRouter {
  constructor(knowledgeRepository) {
    this.intents = knowledgeRepository.intentsConfig?.intents || [];
    this.guestAllowedTopics = new Set(
      knowledgeRepository.intentsConfig?.guest_allowed_topics || []
    );
  }

  route(text) {
    const raw = normalizeText(text);
    const q = normalizeSimple(text);
    if (!q && !raw) return { topic: null, intent: null, rule: null };

    for (const rule of this.intents) {
      const anyList = rule.any || [];
      const allList = rule.all || [];
      const regexList = rule.regex || [];
      const rawRegexList = rule.raw_regex || [];

      const anyMatched =
        (anyList.length === 0 && regexList.length === 0 && rawRegexList.length === 0) ||
        anyList.some((kw) => containsPhrase(q, kw)) ||
        regexList.some((pattern) => new RegExp(pattern, 'i').test(q)) ||
        rawRegexList.some((pattern) => new RegExp(pattern, 'i').test(raw));
      const allMatched = allList.length === 0 || allList.every((kw) => containsPhrase(q, kw));

      if (anyMatched && allMatched) {
        return {
          topic: rule.topic,
          intent: rule.intent,
          action: rule.action || null,
          requiresSlots: rule.requires_slots || [],
          rule,
        };
      }
    }

    return { topic: null, intent: null, action: null, requiresSlots: [], rule: null };
  }

  isTopicAllowedForRole(topic, role) {
    if (!topic) return true;
    if (role === 'CUSTOMER') return true;
    return this.guestAllowedTopics.has(topic);
  }
}
