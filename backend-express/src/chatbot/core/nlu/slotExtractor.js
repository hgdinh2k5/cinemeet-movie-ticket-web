import { resolveDate } from './dateResolver.js';
import { resolveTimeRange } from './timeRangeResolver.js';
import { parseMoney } from './moneyParser.js';
import { parseComboRequests, parseSeatLabels, parseTicketCount } from './quantityParser.js';
import { fuzzyFind } from './fuzzyMatcher.js';
import { containsPhrase, normalizeSimple } from './textNormalizer.js';

export class SlotExtractor {
  constructor(knowledgeRepository) {
    this.synonyms = knowledgeRepository.intentsConfig?.synonyms || {};
  }

  extract(text, { now = new Date(), catalog = {} } = {}) {
    const q = normalizeSimple(text);
    const movies = catalog.movies || [];
    const cinemas = catalog.cinemas || [];
    const combosCatalog = catalog.combos || [];

    const date = resolveDate(text, now);
    const timeRange = resolveTimeRange(text);
    const budget = parseMoney(text);
    const seatLabels = parseSeatLabels(text);
    const ticketCount = parseTicketCount(text, seatLabels);
    const combos = parseComboRequests(text, combosCatalog);

    // Match genres from synonyms
    const genres = [];
    for (const [canonical, keywords] of Object.entries(this.synonyms.genres || {})) {
      if (keywords.some((kw) => containsPhrase(q, kw))) {
        genres.push(canonical);
      }
    }

    // Match mood from synonyms
    let mood = null;
    for (const [moodKey, moodCfg] of Object.entries(this.synonyms.moods || {})) {
      const hit = (moodCfg.keywords || []).some((kw) => containsPhrase(q, kw));
      if (hit) {
        mood = {
          key: moodKey,
          label: moodCfg.label,
          targetGenres: moodCfg.targetGenres || [],
          allowedAgeRatings: moodCfg.allowedAgeRatings || [],
        };
        break;
      }
    }

    // Remove temporal, quantity, seat-code, time/date, and booking filler expressions
    // before fuzzy-matching movie titles so "ngày mai" does NOT match "Mai" and "2 vé" does NOT match "Vệ Binh Dải Ngân Hà 2"
    const textForMovieMatch = normalizeSimple(text)
      .replace(/\b(ngay mai|sang mai|trua mai|chieu mai|toi mai|dem mai|hom nay|toi nay|sang nay|chieu nay|ngay kia|cuoi tuan|tuan sau|tuan toi|thu hai|thu ba|thu tu|thu nam|thu sau|thu bay|chu nhat)\b/g, ' ')
      .replace(/\b(\d{1,2}|mot|hai|ba|bon|nam|sau|bay|tam|chin|muoi)\s*(ve|ghe|cho|nguoi|combo|phan)\b/g, ' ')
      .replace(/\bghe\s+[a-j]\d{1,2}(\s*,\s*[a-j]\d{1,2})*\b/g, ' ')
      .replace(/\b\d{1,2}\s*(?::|h|g|gio)\s*\d{0,2}\b/g, ' ')
      .replace(/\b\d{1,2}[/-]\d{1,2}([/-]\d{2,4})?\b/g, ' ')
      .replace(/\b(dat|mua|book|lay|chon|suat|chieu|luc|ngay|gio|tai|o|them|kem|voi|cho minh|cho toi)\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    // Fuzzy match movies (search inside cleaned text against movie titles & englishTitle)
    const shouldMatchMovie = textForMovieMatch.length >= 2 && !/^\d+$/.test(textForMovieMatch);
    const movieMatches = shouldMatchMovie
      ? fuzzyFind(
          textForMovieMatch,
          movies,
          (m) => {
            const aliases = [m.title, m.englishTitle].filter(Boolean);
            // Also allow part before ":" e.g. "Dune" from "Dune: Hành Tinh Cát - Phần Hai"
            if (m.title && m.title.includes(':')) {
              aliases.push(m.title.split(':')[0].trim());
            }
            return aliases;
          },
          { limit: 3, minScore: 0.82 }
        )
      : [];

    let movie = movieMatches.length > 0 ? movieMatches[0].item : null;
    let movieMatchScore = movieMatches.length > 0 ? movieMatches[0].score : 0;

    // Extra guard: very short movie titles that collide with Vietnamese common words (e.g. "mai")
    // require either "phim <title>" or exact title match
    if (movie && normalizeSimple(movie.title) === 'mai') {
      const hasExplicitMai = /\bphim mai\b/.test(q) || q === 'mai' || /\bket phim mai\b/.test(q);
      const hasNonTemporalMai = /\bmai\b/.test(textForMovieMatch);
      if (!hasExplicitMai && !hasNonTemporalMai) {
        movie = null;
        movieMatchScore = 0;
      }
    }

    // Extract explicit movieQuery when user writes "phim <tên phim không có trong DB>"
    let explicitMovieQuery = null;
    if (!movie) {
      const explicitMatch = text.match(/phim\s+([^,.;!?]+?)(?:\s+(?:tại|tai|ở|o|suất|suat|lúc|luc|ngày|ngay|hôm|hom|tối|toi|sáng|sang|chiều|chieu|thêm|them|kèm|kem|với|voi|ghế|ghe|cho)\b|$)/i);
      if (explicitMatch && explicitMatch[1]) {
        const candidate = explicitMatch[1].trim();
        const normCand = normalizeSimple(candidate);
        const isGeneric = /^(gi|nao|hay|moi|dang chieu|sap chieu|chua lanh|hanh dong|hai|kinh di|tinh cam|hoat hinh|vien tuong|do|nay|kia|khac|nhe|nha|a|cuoi tuan|hom nay|ngay mai|theo tam trang|nhanh)$/i.test(normCand);
        if (candidate.length >= 2 && !isGeneric) {
          explicitMovieQuery = candidate;
        }
      }
    }

    // Fuzzy match cinemas (search against name, area, city, district tokens from address)
    const cinemaMatches = fuzzyFind(
      text,
      cinemas,
      (c) => {
        const aliases = [c.name, c.area, c.city].filter(Boolean);
        if (c.name) {
          // Allow matching shortened cinema brands + district e.g. "cgv thu duc", "lotte go vap", "thu duc", "go vap"
          const norm = normalizeSimple(c.name);
          const cleaned = norm.replace(/\b(vincom|cinema|rap|cgv|lotte|galaxy|bhd)\b/g, ' ').replace(/\s+/g, ' ').trim();
          if (cleaned.length >= 3) aliases.push(cleaned);
        }
        return aliases.filter((a) => normalizeSimple(a) !== 'tp hcm' && normalizeSimple(a) !== 'hcm');
      },
      { limit: 3, minScore: 0.82 }
    );

    const cinema = cinemaMatches.length > 0 ? cinemaMatches[0].item : null;
    const cinemaMatchScore = cinemaMatches.length > 0 ? cinemaMatches[0].score : 0;

    // Also match voucher code mentioned in message
    const voucherMatch = (catalog.vouchers || []).find(
      (v) => v.code && containsPhrase(q, v.code.toLowerCase())
    );

    // Explicit age check (e.g. "be 8 tuoi")
    const childAgeMatch = q.match(/\b(?:be|em|con|chau)\s*(\d{1,2})\s*tuoi\b/);
    const childAge = childAgeMatch ? Number(childAgeMatch[1]) : null;

    // Language preference (dubbed / subtitled)
    let languagePref = null;
    if (/\b(long tieng|thuyet minh)\b/.test(q)) {
      languagePref = 'LONG_TIENG';
    } else if (/\bphu de\b/.test(q)) {
      languagePref = 'PHU_DE';
    }

    // Duration filter (e.g. "duoi 2 tieng", "duoi 100 phut", "phim ngan")
    let maxDuration = null;
    const underHours = q.match(/\bduoi\s*(\d)\s*(?:tieng|gio)\b/);
    const underMins = q.match(/\bduoi\s*(\d{2,3})\s*phut\b/);
    if (underMins) {
      maxDuration = Number(underMins[1]);
    } else if (underHours) {
      maxDuration = Number(underHours[1]) * 60;
    } else if (/\b(phim ngan|ngan gon|khong dai qua)\b/.test(q)) {
      maxDuration = 115;
    }

    // Match director, cast actors, or country against catalog movies
    const attributeMatchedMovies = [];
    for (const m of movies) {
      const candidates = [
        ...(m.director ? m.director.split(',') : []),
        ...(m.cast ? m.cast.split(',') : []),
        ...(m.country ? m.country.split(',') : []),
      ]
        .map((s) => normalizeSimple(s))
        .filter((s) => s.length >= 4);

      const hit = candidates.some((c) => containsPhrase(q, c));
      if (hit) {
        attributeMatchedMovies.push({ id: m.id, title: m.title });
      }
    }

    // Compared movies (when >= 2 distinct movies are mentioned in text)
    const comparedMovies = movieMatches
      .filter((m) => {
        if (normalizeSimple(m.item.title) === 'mai') {
          const hasExplicitMai = /\bphim mai\b/.test(q) || /\bmai\b/.test(textForMovieMatch);
          return hasExplicitMai;
        }
        return true;
      })
      .map((m) => ({ id: m.item.id, title: m.item.title, score: m.score }));

    return {
      date,
      timeRange,
      budget,
      seatLabels,
      ticketCount,
      combos,
      genres,
      mood,
      childAge,
      languagePref,
      maxDuration,
      attributeMatchedMovies,
      comparedMovies,
      movie: movie ? { id: movie.id, title: movie.title, score: movieMatchScore } : null,
      movieQuery: explicitMovieQuery,
      movieMatches: movieMatches.map((m) => ({ id: m.item.id, title: m.item.title, score: m.score })),
      cinema: cinema ? { id: cinema.id, name: cinema.name, score: cinemaMatchScore } : null,
      cinemaMatches: cinemaMatches.map((c) => ({ id: c.item.id, name: c.item.name, score: c.score })),
      voucherCode: voucherMatch ? voucherMatch.code : null,
      rawText: text,
    };
  }
}
