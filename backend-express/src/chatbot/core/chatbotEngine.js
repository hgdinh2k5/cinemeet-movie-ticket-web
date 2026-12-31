import { KnowledgeRepository } from './knowledge/knowledgeRepository.js';
import { Retriever } from './knowledge/retriever.js';
import { PromptLoader } from './llm/promptLoader.js';
import { PromptBuilder } from './llm/promptBuilder.js';
import { GeminiLlmClient } from './llm/geminiLlmClient.js';
import { InputGuard } from './guard/inputGuard.js';
import { OutputValidator } from './guard/outputValidator.js';
import { IntentRouter } from './nlu/intentRouter.js';
import { FollowUpResolver } from './nlu/followUpResolver.js';
import { SlotExtractor } from './nlu/slotExtractor.js';
import { EntityRegistry } from './data/entityRegistry.js';
import { ToolExecutor } from './data/toolExecutor.js';
import { CinemaDataAdapter } from '../domain/cinemaDataAdapter.js';
import { handlePrepareBookingDraft } from '../domain/prepareBookingHandler.js';
import {
  availabilityHandler,
  compareHandler,
  detailHandler,
  fallbackHandler,
  hotMoviesHandler,
  listHandler,
  listRemainingMoviesHandler,
  moreMoviesHandler,
  personalHandler,
  quoteHandler,
  recommendHandler,
} from './handlers/deterministicHandlers.js';
import { MovieStatus } from '../../constants/enums.js';
import { normalizeSimple } from './nlu/textNormalizer.js';

export class ChatbotEngine {
  constructor({
    knowledgeRepository = new KnowledgeRepository(),
    adapter = new CinemaDataAdapter(),
    llmClient = new GeminiLlmClient(),
    promptLoader = null,
  } = {}) {
    this.repo = knowledgeRepository;
    this.retriever = new Retriever(this.repo);
    this.promptLoader = promptLoader || new PromptLoader(this.repo);
    this.promptBuilder = new PromptBuilder();
    this.adapter = adapter;
    this.llmClient = llmClient;
    this.inputGuard = new InputGuard(this.repo);
    this.outputValidator = new OutputValidator(this.repo.profile?.project?.output_format || 'PLAIN_TEXT');
    this.intentRouter = new IntentRouter(this.repo);
    this.followUpResolver = new FollowUpResolver(this.repo);
    this.slotExtractor = new SlotExtractor(this.repo);
    this.entityRegistry = new EntityRegistry(this.repo);
    this.toolExecutor = new ToolExecutor(this.entityRegistry, this.adapter);
  }

  getSuggestions(role = 'GUEST') {
    return this.repo.getSuggestions(role === 'CUSTOMER' ? 'CUSTOMER' : 'GUEST');
  }

  getPromptVersion() {
    return this.promptLoader.version();
  }

  async answer({ message, history = [], ctx }) {
    // 1. Validate request & check role/enabled
    const cleanText = this.inputGuard.validateRequest(message, ctx);

    // 2 & 3. Guardrails (injection, secrets, emergency, internal, spoiler, off-topic, greeting)
    const guardReply = this.inputGuard.checkGuardrails(cleanText, ctx);
    if (guardReply) {
      return this.#finalize(guardReply, ctx.clientContext?.lastSlots || null);
    }

    // Load live catalog (read-only) for slot extraction & INJECT grounding
    const catalog = await this.adapter.getCatalog(ctx);

    // 4 & 5. Intent Routing + Slot Extraction
    const rawRoute = this.intentRouter.route(cleanText);
    const rawSlots = this.slotExtractor.extract(cleanText, { now: ctx.now, catalog });

    // Infer implicit topic if user mentioned a mood/movie/ticketCount without explicit keyword
    let effectiveRoute = rawRoute;
    if (!effectiveRoute.topic) {
      const normClean = normalizeSimple(cleanText);
      if (/\bphim\b/.test(normClean) && /\b(hot|ban chay|an khach|noi bat|xem nhieu|top|thinh hanh)\b/.test(normClean)) {
        effectiveRoute = { topic: 'MOVIES_HOT', intent: 'LIST', action: 'OPEN_MOVIES_LIST', requiresSlots: [] };
      } else if (rawSlots.comparedMovies?.length >= 2) {
        effectiveRoute = { topic: 'MOVIE_DETAIL', intent: 'COMPARE', action: 'OPEN_MOVIES_LIST', requiresSlots: [] };
      } else if (rawSlots.attributeMatchedMovies?.length > 0 || rawSlots.languagePref || rawSlots.maxDuration) {
        effectiveRoute = { topic: 'MOVIE_DETAIL', intent: 'DETAIL', action: 'OPEN_MOVIE', requiresSlots: [] };
      } else if (rawSlots.mood || rawSlots.childAge) {
        effectiveRoute = { topic: 'MOOD_RECOMMEND', intent: 'RECOMMEND', action: 'OPEN_MOVIES_LIST', requiresSlots: [] };
      } else if (rawSlots.movie && rawSlots.ticketCount && (rawSlots.cinema || rawSlots.timeRange?.exactTime)) {
        effectiveRoute = { topic: 'BOOKING_ASSIST', intent: 'PREPARE_BOOKING', action: 'OPEN_BOOKING_CONFIRM_FORM', requiresSlots: [] };
      } else if (rawSlots.movie && (rawSlots.date || rawSlots.timeRange?.exactTime)) {
        effectiveRoute = { topic: 'SHOWTIMES', intent: 'AVAILABILITY', action: 'OPEN_BOOKING', requiresSlots: [] };
      } else if (rawSlots.movie) {
        effectiveRoute = { topic: 'MOVIE_DETAIL', intent: 'DETAIL', action: 'OPEN_MOVIE', requiresSlots: [] };
      } else if (rawSlots.genres?.length > 0) {
        effectiveRoute = { topic: 'MOVIES_NOW', intent: 'LIST', action: 'OPEN_MOVIES_LIST', requiresSlots: [] };
      } else if (/\bphim\b/.test(normClean) && !rawSlots.movieQuery) {
        effectiveRoute = { topic: 'MOVIES_NOW', intent: 'LIST', action: 'OPEN_MOVIES_LIST', requiresSlots: [] };
      }
    }

    // Merge follow-up slots from previous turn (multi-turn context)
    const merged = this.followUpResolver.mergeWithPrevious({
      currentSlots: rawSlots,
      previousSlots: ctx.clientContext?.lastSlots || null,
      currentRoute: effectiveRoute,
      text: cleanText,
    });
    const slots = merged.slots;
    const route = merged.route;

    // Track active slots to return to frontend
    const previousSlots = ctx.clientContext?.lastSlots || null;
    const nextSlots = {
      lastTopic: route.topic || null,
      movie: slots.movie || null,
      cinema: slots.cinema || null,
      date: slots.date || null,
      timeRange: slots.timeRange || null,
      ticketCount: slots.ticketCount || null,
      combos: slots.combos || [],
      mood: slots.mood || null,
      lastGenres:
        slots.genres?.length > 0
          ? slots.genres
          : route.topic === 'MOVIES_MORE'
            ? previousSlots?.lastGenres || []
            : [],
      shownMovieIds:
        route.topic === 'MOVIES_MORE' || route.topic === 'MOVIES_LIST_REMAINING'
          ? [...(previousSlots?.shownMovieIds || [])]
          : [],
      shownMovieTitles:
        route.topic === 'MOVIES_MORE' || route.topic === 'MOVIES_LIST_REMAINING'
          ? [...(previousSlots?.shownMovieTitles || [])]
          : [],
      hasRemainingMoviesToOffer: false,
      remainingMovieIds: [],
      remainingStatus: null,
    };

    // 7. Role gating for personal topics
    if (!this.intentRouter.isTopicAllowedForRole(route.topic, ctx.role)) {
      const loginEntry = this.repo.getSystemEntry('LOGIN_REQUIRED');
      return this.#finalize(
        {
          answer: loginEntry.answer,
          responseType: 'LOGIN_REQUIRED',
          actions: [{ type: 'LOGIN', label: 'Đăng nhập ngay', params: {} }],
          cards: [],
          quickReplies: ['Phim nào đang chiếu?', 'Đặt vé nhanh qua trợ lý'],
          sources: [{ knowledgeId: loginEntry.id, label: loginEntry.source }],
          requiresHumanSupport: false,
          bookingDraft: null,
        },
        nextSlots
      );
    }

    // 8. Phase 2: Assisted booking -> READ-ONLY BookingDraft + Confirmation Form
    if (route.topic === 'BOOKING_ASSIST' || route.intent === 'PREPARE_BOOKING') {
      const draftResult = await handlePrepareBookingDraft({
        adapter: this.adapter,
        ctx,
        slots,
        catalog,
      });
      return this.#finalize(
        {
          answer: draftResult.answer,
          responseType: draftResult.responseType,
          actions: draftResult.actions,
          cards: draftResult.cards,
          quickReplies: draftResult.quickReplies,
          sources: draftResult.sources,
          requiresHumanSupport: false,
          bookingDraft: draftResult.bookingDraft,
        },
        draftResult.activeSlots || nextSlots,
        catalog
      );
    }

    // 9. Deterministic handlers
    let deterministicReply = null;
    let userSnapshot = null;

    if (route.topic === 'MY_TICKETS' || route.intent === 'PERSONAL') {
      deterministicReply = await personalHandler({ adapter: this.adapter, ctx });
      userSnapshot = await this.adapter.userSnapshot(ctx);
      return this.#finalize({ ...deterministicReply, responseType: 'GROUNDED_ANSWER' }, nextSlots);
    }

    if (['POLICY_AGE', 'POLICY_REFUND', 'PAYMENT', 'ACCOUNT', 'BOOKING_HOWTO', 'CINEMEET_INFO', 'WEBSITE_FEATURES', 'GLOSSARY'].includes(route.topic)) {
      const faq = this.retriever.findBestFaq({
        query: cleanText,
        topic: route.topic,
        role: ctx.role,
        minScore: 0.5,
      });
      if (faq) {
        deterministicReply = {
          answer: faq.entry.answer,
          actions: faq.entry.action ? [{ ...faq.entry.action, label: faq.entry.title || 'Mở ngay' }] : [],
          cards: [],
          quickReplies: ['Phim nào đang chiếu?', 'Đặt vé nhanh qua trợ lý'],
          sources: [{ knowledgeId: faq.entry.id, label: faq.entry.source || 'FAQ' }],
          precomputedLines: [faq.entry.answer],
          returnDirectly: route.topic === 'CINEMEET_INFO',
        };
      }
    }

    if (!deterministicReply) {
      if (route.topic === 'MOVIES_MORE' || route.topic === 'MOVIES_LIST_REMAINING') {
        // Safety net: also scan recent model turns in history for already-listed movie titles
        const modelHistoryText = (Array.isArray(history) ? history : [])
          .filter((h) => h && (h.role === 'model' || h.role === 'assistant') && typeof h.text === 'string')
          .slice(-6)
          .map((h) => normalizeSimple(h.text))
          .join('\n');

        if (modelHistoryText) {
          const histExcludeSet = new Set((slots.excludeMovieIds || []).map(String));
          for (const m of catalog.movies || []) {
            const normTitle = normalizeSimple(m.title || '');
            if (!normTitle) continue;
            if (normTitle === 'mai') {
              if (
                /(?:^|[\n•*-]\s*)(?:top\s*\d+\s*:\s*)?mai\b|\bphim mai\b/.test(modelHistoryText)
              ) {
                histExcludeSet.add(String(m.id));
              }
            } else if (normTitle.length >= 3 && modelHistoryText.includes(normTitle)) {
              histExcludeSet.add(String(m.id));
            }
          }
          slots.excludeMovieIds = [...histExcludeSet];
        }
      }

      if (route.topic === 'MOVIES_LIST_REMAINING') {
        deterministicReply = await listRemainingMoviesHandler({
          adapter: this.adapter,
          ctx,
          catalog,
          slots,
          previousSlots,
        });
      } else if (route.topic === 'MOVIES_MORE') {
        deterministicReply = await moreMoviesHandler({
          adapter: this.adapter,
          ctx,
          catalog,
          slots,
          previousSlots,
        });
        if (deterministicReply?.resetShown) {
          nextSlots.shownMovieIds = [];
          nextSlots.shownMovieTitles = [];
        }
        if (deterministicReply?.suggestedMovie && !nextSlots.movie) {
          nextSlots.movie = {
            id: deterministicReply.suggestedMovie.id,
            title: deterministicReply.suggestedMovie.title,
          };
        }
      } else if (route.topic === 'MOVIES_HOT') {
        deterministicReply = await hotMoviesHandler({ adapter: this.adapter, ctx, catalog, limit: 5 });
        if (deterministicReply?.suggestedMovie && !nextSlots.movie) {
          nextSlots.movie = {
            id: deterministicReply.suggestedMovie.id,
            title: deterministicReply.suggestedMovie.title,
          };
        }
      } else if (route.topic === 'MOOD_RECOMMEND' || route.intent === 'RECOMMEND') {
        deterministicReply = await recommendHandler({ adapter: this.adapter, ctx, catalog, slots });
        if (deterministicReply?.suggestedMovie && !nextSlots.movie) {
          nextSlots.movie = {
            id: deterministicReply.suggestedMovie.id,
            title: deterministicReply.suggestedMovie.title,
          };
        }
      } else if (route.topic === 'MOVIE_DETAIL' && route.intent === 'COMPARE') {
        deterministicReply = compareHandler({ catalog, slots, previousSlots });
      } else if (route.topic === 'MOVIE_DETAIL' && route.intent === 'DETAIL') {
        deterministicReply = detailHandler({ slots, catalog });
        if (deterministicReply?.suggestedMovie && !nextSlots.movie) {
          nextSlots.movie = {
            id: deterministicReply.suggestedMovie.id,
            title: deterministicReply.suggestedMovie.title,
          };
        }
      } else if (route.topic === 'SHOWTIMES' || route.topic === 'SEATS') {
        deterministicReply = await availabilityHandler({ adapter: this.adapter, ctx, slots, catalog });
      } else if (route.topic === 'TICKET_PRICE' || route.intent === 'QUOTE') {
        deterministicReply = await quoteHandler({ adapter: this.adapter, ctx, slots, catalog });
      } else if (['MOVIES_NOW', 'MOVIES_COMING', 'COMBOS', 'PROMOTIONS', 'CINEMAS'].includes(route.topic)) {
        deterministicReply = await listHandler({ topic: route.topic, catalog, slots, adapter: this.adapter, ctx });
      }
    }

    // Track ALL shown Movie IDs & titles (not just cards) for non-repeating multi-turn follow-ups
    if (deterministicReply && !deterministicReply.resetShown) {
      const idSet = new Set(nextSlots.shownMovieIds || []);
      const titleSet = new Set(nextSlots.shownMovieTitles || []);
      for (const excludedId of slots.excludeMovieIds || []) {
        if (route.topic === 'MOVIES_MORE' || route.topic === 'MOVIES_LIST_REMAINING') {
          idSet.add(String(excludedId));
        }
      }
      if (Array.isArray(deterministicReply.shownMovieIds)) {
        for (const mid of deterministicReply.shownMovieIds) {
          if (mid) idSet.add(String(mid));
        }
      }
      for (const c of deterministicReply.cards || []) {
        if (c.entity === 'Movie' && c.id) {
          idSet.add(String(c.id));
          if (c.title) titleSet.add(c.title);
        }
      }
      nextSlots.shownMovieIds = [...idSet].slice(-100);
      nextSlots.shownMovieTitles = [...titleSet].slice(-100);
    }

    // Persist remaining movies offer for affirmative follow-up ("ok đề xuất đi")
    if (deterministicReply?.hasRemainingMoviesToOffer && Array.isArray(deterministicReply.remainingMovieIds)) {
      nextSlots.hasRemainingMoviesToOffer = true;
      nextSlots.remainingMovieIds = deterministicReply.remainingMovieIds;
      nextSlots.remainingStatus = deterministicReply.remainingStatus || null;
    } else if (deterministicReply?.clearRemainingOffer) {
      nextSlots.hasRemainingMoviesToOffer = false;
      nextSlots.remainingMovieIds = [];
      nextSlots.remainingStatus = null;
    }

    // "Code tính, AI nói": If LLM is enabled, let Gemini rephrase grounded facts naturally.
    // Force direct code return when listing ALL remaining movies so LLM doesn't omit titles.
    const shouldReturnDirectly =
      Boolean(deterministicReply) &&
      (!this.llmClient?.isEnabled() || Boolean(deterministicReply.returnDirectly));

    if (shouldReturnDirectly) {
      return this.#finalize(
        {
          answer: deterministicReply.answer,
          responseType: 'GROUNDED_ANSWER',
          actions: deterministicReply.actions || [],
          cards: deterministicReply.cards || [],
          quickReplies: deterministicReply.quickReplies || [],
          sources: deterministicReply.sources || [],
          requiresHumanSupport: false,
          bookingDraft: null,
        },
        nextSlots,
        catalog
      );
    }

    // 10 & 11. Build Grounded System Prompt + Call Gemini with Tool Loop
    const knowledgeSections = this.retriever.retrieve({
      topic: route.topic,
      query: cleanText,
      role: ctx.role,
    });

    if (this.llmClient?.isEnabled()) {
      const precomputedLines = [
        ...(deterministicReply?.precomputedLines || []),
        ...(deterministicReply?.answer && !deterministicReply?.precomputedLines?.length
          ? [deterministicReply.answer]
          : []),
      ];

      const runtimeBlock = this.promptBuilder.buildRuntimeBlock({
        ctx,
        route,
        slots,
        catalog,
        retrievalRows: deterministicReply?.retrievalRows || [],
        precomputedLines,
        knowledgeSections,
        userSnapshot,
      });

      const systemInstruction = this.promptLoader.buildSystemInstruction(runtimeBlock);
      const llmResult = await this.llmClient.generateWithTools({
        systemInstruction,
        history,
        userMessage: cleanText,
        functionDeclarations: this.entityRegistry.getGeminiFunctionDeclarations(),
        toolExecutor: this.toolExecutor,
        ctx,
        catalog,
      });

      // 12. Output Validator
      if (llmResult?.text) {
        const groundingText = `${this.promptLoader.staticPrompt}\n${runtimeBlock}\n${llmResult.toolOutputsText || ''}\n${deterministicReply?.answer || ''}`;
        const validation = this.outputValidator.validate(llmResult.text, {
          groundingText,
          allowedTimes: [
            ...(deterministicReply?.allowedTimes || []),
            ...(llmResult.allowedTimes || []),
          ],
          allowedAmounts: [
            ...(deterministicReply?.allowedAmounts || []),
            ...(llmResult.allowedAmounts || []),
          ],
        });

        if (validation.valid) {
          const bookingDraft = ctx.pendingBookingDraft || null;
          const actions = bookingDraft
            ? [{ type: 'OPEN_BOOKING_CONFIRM_FORM', label: 'Mở phiếu xác nhận đặt vé', params: { draftId: bookingDraft.draftId } }]
            : deterministicReply?.actions || [];

          return this.#finalize(
            {
              answer: validation.text,
              responseType: 'AI_GROUNDED',
              actions,
              cards: deterministicReply?.cards || [],
              quickReplies: deterministicReply?.quickReplies || this.repo.getSuggestions(ctx.role).slice(0, 3),
              sources: [
                ...(deterministicReply?.sources || []),
                ...knowledgeSections.map((s) => ({ knowledgeId: s.topic, label: s.source })),
              ].slice(0, 4),
              requiresHumanSupport: false,
              bookingDraft,
            },
            bookingDraft
              ? {
                  lastTopic: 'BOOKING_ASSIST',
                  movie: { id: bookingDraft.movie.id, title: bookingDraft.movie.title },
                  cinema: { id: bookingDraft.cinema.id, name: bookingDraft.cinema.name },
                  date: bookingDraft.showtime.date,
                  timeRange: { exactTime: bookingDraft.showtime.time },
                  ticketCount: bookingDraft.requestedTicketCount || bookingDraft.seats.length,
                  combos: bookingDraft.combos.map((c) => ({ comboId: c.comboId, name: c.name, quantity: c.quantity })),
                }
              : nextSlots,
            catalog
          );
        }
      }
    }

    // 13. Fallback 3-tier
    const fb = fallbackHandler({
      retriever: this.retriever,
      knowledgeRepository: this.repo,
      query: cleanText,
      topic: route.topic,
      role: ctx.role,
      deterministicReply,
    });
    return this.#finalize(fb, nextSlots, catalog);
  }

  #needsCreativePhrasing(route, text) {
    if (route.topic === 'MOOD_RECOMMEND' || route.intent === 'RECOMMEND') return true;
    if (route.intent === 'COMPARE') return true;
    return !route.topic && text.length > 0;
  }

  #sanitizeQuickReplies(quickReplies = [], catalog = null) {
    if (!Array.isArray(quickReplies) || quickReplies.length === 0) return [];
    if (!catalog?.movies) return quickReplies;

    const bookableTitleSet = new Set(
      catalog.movies
        .filter((m) => m.status === MovieStatus.NOW_SHOWING && m.hasUpcomingShowtimes === true)
        .map((m) => normalizeSimple(m.title))
    );

    return quickReplies.filter((qr) => {
      if (typeof qr !== 'string') return false;
      const match = qr.trim().match(/^đặt\s+(?:\d+\s+)?vé\s+phim\s+(.+)$/i);
      if (!match) return true;
      const rawTitle = match[1].trim();
      const normTitle = normalizeSimple(rawTitle);
      if (!normTitle || /^(khac|nay|do|moi)$/.test(normTitle)) return true;
      return bookableTitleSet.has(normTitle);
    });
  }

  #finalize(reply, activeSlots, catalog = null) {
    return {
      answer: reply.answer,
      responseType: reply.responseType || 'GROUNDED_ANSWER',
      actions: reply.actions || [],
      cards: reply.cards || [],
      quickReplies: this.#sanitizeQuickReplies(reply.quickReplies || [], catalog),
      sources: reply.sources || [],
      requiresHumanSupport: Boolean(reply.requiresHumanSupport),
      bookingDraft: reply.bookingDraft || null,
      activeSlots: activeSlots || null,
      meta: {
        promptVersion: this.promptLoader.version(),
      },
    };
  }
}
