import { MovieStatus } from '../../constants/enums.js';
import { normalizeSimple } from '../core/nlu/textNormalizer.js';

const MOOD_REASONS = {
  buon_chua_lanh: 'Nhịp phim giàu cảm xúc, gần gũi, rất hợp để thư giãn và xoa dịu tâm trạng.',
  stress_muon_cuoi: 'Không khí giải trí tươi vui, sảng khoái, giúp xả căng thẳng rất tốt.',
  hen_ho: 'Màu sắc cuốn hút, giàu cảm xúc, rất hợp cho buổi đi xem cùng người thương.',
  kich_tinh: 'Tiết tấu dồn dập, kịch tính và mãn nhãn trên màn ảnh rộng.',
  gia_dinh_tre_em: 'Nội dung dễ thương, vui nhộn, phù hợp cho gia đình và các bé nhỏ.',
};

export const toMovieCard = (movie, reason = null) => ({
  entity: 'Movie',
  id: movie.id,
  title: movie.title,
  subtitle: [movie.genres?.join(', '), movie.duration ? `${movie.duration} phút` : null]
    .filter(Boolean)
    .join(' • '),
  imageUrl: movie.posterUrl || null,
  ageRating: movie.ageRating || 'P',
  status: movie.status,
  hasUpcomingShowtimes:
    movie.status === MovieStatus.NOW_SHOWING && movie.hasUpcomingShowtimes !== false,
  reason,
  fields: {
    'Thể loại': movie.genres?.join(', ') || 'Đang cập nhật',
    'Thời lượng': movie.duration ? `${movie.duration} phút` : '—',
    'Độ tuổi': movie.ageRating || 'P',
  },
  action: {
    type: 'OPEN_MOVIE',
    label: 'Xem chi tiết',
    params: { entity: 'Movie', id: movie.id },
  },
});

export const recommendMoviesByMoodAndFilters = (movies = [], slots = {}) => {
  const excludeIds = new Set((slots.excludeMovieIds || []).map(String));
  let nowShowing = movies.filter(
    (m) => m.status === MovieStatus.NOW_SHOWING && m.hasUpcomingShowtimes !== false
  );
  if (excludeIds.size > 0) {
    nowShowing = nowShowing.filter((m) => !excludeIds.has(String(m.id)));
  }
  if (nowShowing.length === 0) return { candidates: [], appliedLabel: null, warnings: [] };

  const warnings = [];
  let pool = [...nowShowing];
  let appliedLabel = null;

  // Child / family age safety filter
  const isChildContext =
    (typeof slots.childAge === 'number' && slots.childAge < 13) ||
    slots.mood?.key === 'gia_dinh_tre_em';

  if (isChildContext) {
    pool = pool.filter((m) => ['P', 'K'].includes((m.ageRating || '').toUpperCase()));
    appliedLabel = 'Phim phù hợp gia đình & trẻ em dưới 13 tuổi (P/K)';
    warnings.push('Lưu ý: Phim nhãn K yêu cầu khán giả dưới 13 tuổi đi cùng cha mẹ hoặc người giám hộ.');
  }

  // Language filter (dubbed / subtitled)
  if (slots.languagePref === 'LONG_TIENG') {
    const dubbed = pool.filter((m) => /long tieng|thuyet minh/i.test(normalizeSimple(m.language || '')));
    if (dubbed.length > 0) {
      pool = dubbed;
      appliedLabel = 'Phim có lồng tiếng / thuyết minh tiếng Việt';
    }
  } else if (slots.languagePref === 'PHU_DE') {
    const subbed = pool.filter((m) => /phu de/i.test(normalizeSimple(m.language || '')));
    if (subbed.length > 0) {
      pool = subbed;
      appliedLabel = 'Phim có phụ đề';
    }
  }

  // Duration filter
  if (typeof slots.maxDuration === 'number' && slots.maxDuration > 0) {
    const shorter = pool.filter((m) => (Number(m.duration) || 0) > 0 && Number(m.duration) <= slots.maxDuration);
    if (shorter.length > 0) {
      pool = shorter;
      appliedLabel = `Phim có thời lượng gọn gàng (dưới ${slots.maxDuration} phút)`;
    }
  }

  // Target genres from explicit genres or mood mapping
  const targetGenres = new Set();
  for (const g of slots.genres || []) targetGenres.add(normalizeSimple(g));
  if (slots.mood?.targetGenres) {
    for (const g of slots.mood.targetGenres) targetGenres.add(normalizeSimple(g));
    if (!appliedLabel) appliedLabel = slots.mood.label;
  }

  const scored = pool.map((movie, rankIndex) => {
    const movieGenres = (movie.genres || []).map((g) => normalizeSimple(g));
    const matchedGenres = [];

    for (const g of targetGenres) {
      if (movieGenres.includes(g)) {
        matchedGenres.push(g);
      }
    }

    let reason = `Phim nổi bật đang chiếu tại rạp (${movie.genres?.join(', ') || 'Tổng hợp'}, ${movie.duration} phút).`;
    if (matchedGenres.length > 0 && slots.mood && MOOD_REASONS[slots.mood.key]) {
      reason = MOOD_REASONS[slots.mood.key];
    } else if (matchedGenres.length > 0) {
      reason = `Bộ phim nổi bật thuộc dòng ${movie.genres.join(', ')} đang chiếu tại rạp.`;
    }

    return {
      movie,
      rankIndex,
      score: Number(movie.averageRating) || 0,
      matchCount: matchedGenres.length,
      reason,
    };
  });

  scored.sort((a, b) => {
    if (b.matchCount !== a.matchCount) return b.matchCount - a.matchCount;
    if (a.rankIndex !== b.rankIndex) return a.rankIndex - b.rankIndex;
    return b.score - a.score;
  });

  const strictMatches = targetGenres.size > 0 ? scored.filter((s) => s.matchCount > 0) : scored;
  const finalSelection = strictMatches.length > 0 ? strictMatches : scored;

  if (targetGenres.size > 0 && strictMatches.length === 0 && !isChildContext) {
    warnings.push('Hiện rạp chưa có phim đúng thể loại này, mình gợi ý thêm vài phim đang được yêu thích để bạn tham khảo nhé.');
  }

  return {
    candidates: finalSelection.slice(0, 3),
    exactMatchCount: strictMatches.length,
    appliedLabel,
    warnings,
  };
};
