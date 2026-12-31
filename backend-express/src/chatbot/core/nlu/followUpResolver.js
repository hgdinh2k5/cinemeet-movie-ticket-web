import { containsPhrase, normalizeSimple } from './textNormalizer.js';

export class FollowUpResolver {
  constructor(knowledgeRepository) {
    this.markers = knowledgeRepository.intentsConfig?.follow_up_markers || [];
  }

  isFollowUp(text) {
    const q = normalizeSimple(text);
    if (!q) return false;
    return this.markers.some((m) => containsPhrase(q, m));
  }

  mergeWithPrevious({ currentSlots, previousSlots, currentRoute, text }) {
    if (!previousSlots || typeof previousSlots !== 'object') {
      return { slots: currentSlots, route: currentRoute, inherited: false };
    }

    const q = normalizeSimple(text);
    const hasRefPronoun = /\b(phim do|phim nay|phim dau|phim vua|cai do|cai nay|suat do|suat nay|rap do|rap nay|no)\b/.test(q);
    const isAffirmativeForRemaining =
      Boolean(previousSlots?.hasRemainingMoviesToOffer) &&
      !currentRoute.topic &&
      !currentSlots.movie &&
      !currentSlots.mood &&
      (!currentSlots.genres || currentSlots.genres.length === 0) &&
      /^(ok|oke|okay|u|uh|uhm|um|co|co a|dong y|duoc|duoc do|vang|da|yes|de xuat di|de xuat cho minh|de xuat them|cho minh xem|xem tiep|tiep di|ke tiep|liet ke tiep|liet ke di)\b/.test(
        q
      );
    const isMoreQuery =
      currentRoute.topic === 'MOVIES_MORE' ||
      currentRoute.topic === 'MOVIES_LIST_REMAINING' ||
      (/\b(con|ngoai ra|them|doi)\b/.test(q) &&
        /\b(khac|nua|them|nao)\b/.test(q) &&
        (!previousSlots.lastTopic ||
          ['MOVIES_NOW', 'MOVIES_HOT', 'MOVIES_MORE', 'MOVIES_LIST_REMAINING', 'MOOD_RECOMMEND', 'MOVIE_DETAIL', 'MOVIES_COMING'].includes(
            previousSlots.lastTopic
          )));
    const isAttributeQuery =
      /\b(ai dong|dien vien|dao dien|bao nhieu phut|dai bao lau|thoi luong|long tieng|phu de|quoc gia|nuoc nao|noi dung|ke ve|tom tat)\b/.test(q) &&
      Boolean(previousSlots.movie);
    const isBareNumberReply = /^\d{1,2}$/.test(q);
    const isBookingFollowUpReply =
      previousSlots.lastTopic === 'BOOKING_ASSIST' &&
      !currentSlots.movie &&
      (Boolean(currentSlots.ticketCount) ||
        (currentSlots.seatLabels?.length || 0) > 0 ||
        Boolean(currentSlots.cinema) ||
        Boolean(currentSlots.date) ||
        Boolean(currentSlots.timeRange?.exactTime) ||
        Boolean(currentSlots.timeRange?.fromTime) ||
        (currentSlots.combos?.length || 0) > 0 ||
        /\b(phong|room)\b/.test(q) ||
        isBareNumberReply);

    const followUp =
      this.isFollowUp(text) ||
      hasRefPronoun ||
      isAffirmativeForRemaining ||
      isMoreQuery ||
      isAttributeQuery ||
      isBookingFollowUpReply ||
      currentRoute.intent === 'PREPARE_BOOKING';

    if (!followUp) {
      return { slots: currentSlots, route: currentRoute, inherited: false };
    }

    const merged = { ...currentSlots };
    let inherited = false;

    if (isBareNumberReply && previousSlots.lastTopic === 'BOOKING_ASSIST' && !merged.ticketCount) {
      const parsedCount = Number(q);
      if (parsedCount >= 1) {
        merged.ticketCount = parsedCount;
        inherited = true;
      }
    }

    if (Array.isArray(previousSlots.remainingMovieIds) && previousSlots.remainingMovieIds.length > 0) {
      merged.remainingMovieIds = [...previousSlots.remainingMovieIds];
      merged.remainingStatus = previousSlots.remainingStatus || null;
      merged.hasRemainingMoviesToOffer = Boolean(previousSlots.hasRemainingMoviesToOffer);
    }

    if (Array.isArray(previousSlots.shownMovieIds) && previousSlots.shownMovieIds.length > 0) {
      merged.excludeMovieIds = [...previousSlots.shownMovieIds];
      merged.shownMovieTitles = [...(previousSlots.shownMovieTitles || [])];
    }
    if ((!merged.genres || merged.genres.length === 0) && previousSlots.lastGenres?.length > 0) {
      if (currentRoute.topic === 'MOVIES_MORE' || isMoreQuery) {
        merged.previousGenres = [...previousSlots.lastGenres];
      }
    }

    if (
      !merged.movie &&
      previousSlots.movie &&
      currentRoute.topic !== 'MOVIES_MORE' &&
      currentRoute.topic !== 'MOVIES_LIST_REMAINING' &&
      !isMoreQuery &&
      !isAffirmativeForRemaining
    ) {
      merged.movie = previousSlots.movie;
      inherited = true;
    }
    const effectiveBookingContext =
      currentRoute.topic === 'BOOKING_ASSIST' || isBookingFollowUpReply;

    if (!merged.cinema && previousSlots.cinema && currentRoute.topic !== 'CINEMAS') {
      if (effectiveBookingContext || ['SHOWTIMES', 'SEATS', 'TICKET_PRICE'].includes(currentRoute.topic) || hasRefPronoun) {
        merged.cinema = previousSlots.cinema;
        inherited = true;
      }
    }
    if (!merged.date && previousSlots.date && (effectiveBookingContext || ['SHOWTIMES', 'SEATS', 'TICKET_PRICE'].includes(currentRoute.topic))) {
      merged.date = previousSlots.date;
      inherited = true;
    }
    if (!merged.timeRange?.exactTime && !merged.timeRange?.fromTime && previousSlots.timeRange && effectiveBookingContext) {
      merged.timeRange = previousSlots.timeRange;
      inherited = true;
    }
    if (!merged.ticketCount && previousSlots.ticketCount && effectiveBookingContext) {
      merged.ticketCount = previousSlots.ticketCount;
      inherited = true;
    }
    if ((!merged.combos || merged.combos.length === 0) && previousSlots.combos?.length > 0 && effectiveBookingContext) {
      merged.combos = previousSlots.combos;
      inherited = true;
    }
    if (!merged.mood && previousSlots.mood && (!currentRoute.topic || currentRoute.topic === 'MOVIES_MORE' || isMoreQuery)) {
      merged.mood = previousSlots.mood;
      inherited = true;
    }

    let route = currentRoute;
    if (isAffirmativeForRemaining) {
      route = {
        topic: 'MOVIES_LIST_REMAINING',
        intent: 'LIST',
        action: 'OPEN_MOVIES_LIST',
        requiresSlots: [],
      };
      inherited = true;
    } else if (isBookingFollowUpReply && (!route.topic || route.topic === 'MOVIE_DETAIL')) {
      route = {
        topic: 'BOOKING_ASSIST',
        intent: 'PREPARE_BOOKING',
        action: 'OPEN_BOOKING_CONFIRM_FORM',
        requiresSlots: ['movie', 'cinema', 'showtime', 'ticketCount'],
      };
      inherited = true;
    } else if (!route.topic && isMoreQuery) {
      route = {
        topic: 'MOVIES_MORE',
        intent: 'RECOMMEND',
        action: 'OPEN_MOVIES_LIST',
        requiresSlots: [],
      };
      inherited = true;
    } else if (!route.topic && isAttributeQuery) {
      route = {
        topic: 'MOVIE_DETAIL',
        intent: 'DETAIL',
        action: 'OPEN_MOVIE',
        requiresSlots: [],
      };
      inherited = true;
    } else if (!route.topic && previousSlots.lastTopic) {
      if (merged.ticketCount || merged.cinema || merged.seatLabels?.length > 0) {
        if (previousSlots.lastTopic === 'BOOKING_ASSIST') {
          route = {
            topic: 'BOOKING_ASSIST',
            intent: 'PREPARE_BOOKING',
            action: 'OPEN_BOOKING_CONFIRM_FORM',
            requiresSlots: ['movie', 'cinema', 'showtime', 'ticketCount'],
          };
          inherited = true;
        }
      } else if (merged.date || merged.timeRange?.exactTime) {
        route = {
          topic: previousSlots.lastTopic === 'BOOKING_ASSIST' ? 'BOOKING_ASSIST' : 'SHOWTIMES',
          intent: previousSlots.lastTopic === 'BOOKING_ASSIST' ? 'PREPARE_BOOKING' : 'AVAILABILITY',
          action: previousSlots.lastTopic === 'BOOKING_ASSIST' ? 'OPEN_BOOKING_CONFIRM_FORM' : 'OPEN_BOOKING',
          requiresSlots: [],
        };
        inherited = true;
      }
    }

    return { slots: merged, route, inherited };
  }
}
