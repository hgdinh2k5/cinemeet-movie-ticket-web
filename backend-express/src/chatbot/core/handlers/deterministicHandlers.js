import { MovieStatus } from '../../../constants/enums.js';
import { recommendMoviesByMoodAndFilters, toMovieCard } from '../../domain/cinemaRecommendRules.js';
import { calculateCinemaQuote } from '../../domain/cinemaQuoteCalculator.js';
import { formatDateDisplay } from '../nlu/dateResolver.js';
import { formatVnd, normalizeSimple } from '../nlu/textNormalizer.js';

const sortComingSoon = (movies = []) =>
  [...movies].sort((a, b) => {
    const ta = a.releaseDate ? new Date(a.releaseDate).getTime() : Number.MAX_SAFE_INTEGER;
    const tb = b.releaseDate ? new Date(b.releaseDate).getTime() : Number.MAX_SAFE_INTEGER;
    return ta - tb;
  });

const formatComingSoonEnticingAnswer = (soonMovies, { introPrefix, closingNote } = {}) => {
  const bullets = soonMovies.map((m) => {
    const genres = m.genres?.join(', ') || 'Tổng hợp';
    const rel = m.releaseDate
      ? ` — khởi chiếu ${formatDateDisplay(m.releaseDate)}`
      : ' — ngày khởi chiếu đang cập nhật';
    return `• ${m.title} (${genres}, ${m.duration} phút, nhãn ${m.ageRating || 'P'})${rel}`;
  });
  const intro =
    introPrefix ||
    `Sắp tới màn ảnh CINEMAX sắp chào đón ${soonMovies.length} siêu phẩm cực kỳ đáng chờ đợi:`;
  const closing =
    closingNote ||
    'Bạn nhớ lưu lịch ngày khởi chiếu và quay lại CINEMAX mua vé sớm ngay khi phim ra mắt để săn chỗ ngồi đẹp nhất nhé! Bạn muốn xem trước nội dung chi tiết bộ phim nào không?';
  return {
    answer: `${intro}\n${bullets.join('\n')}\n${closing}`,
    bullets,
  };
};

const buildNoShowtimesApologyReply = ({
  catalog,
  targetMovie = null,
  limit = 5,
  isChildContext = false,
  knowledgeId = 'MOVIES_NOW',
}) => {
  let soonMovies = sortComingSoon(
    (catalog?.movies || []).filter((m) => m.status === MovieStatus.COMING_SOON)
  );
  if (isChildContext) {
    soonMovies = soonMovies.filter((m) => ['P', 'K'].includes((m.ageRating || '').toUpperCase()));
  }
  const topSoon = soonMovies.slice(0, limit);

  if (targetMovie?.title) {
    const soonHint =
      topSoon.length > 0
        ? ' Trong lúc chờ đợi, bạn có thể tham khảo trước các phim sắp khởi chiếu nhé!'
        : '';
    return {
      answer: `Xin lỗi bạn rất nhiều, hiện tại phim ${targetMovie.title} cũng như toàn bộ các phim khác tại CINEMAX tạm thời đều chưa có suất chiếu sắp tới nào đang mở bán. Rạp đang cập nhật lịch chiếu mới — hẹn bạn quay lại vào ngày khác để xem phim ${targetMovie.title} nhé!${soonHint}`,
      cards: [],
      actions: [{ type: 'OPEN_MOVIES_LIST', label: 'Xem trang phim', params: {} }],
      quickReplies:
        topSoon.length > 0
          ? ['Phim sắp chiếu có gì?', 'Combo bắp nước có gì?']
          : ['Combo bắp nước có gì?', 'Có những rạp nào đang mở?', 'Tính năng CineMeet là gì?'],
      sources: [{ knowledgeId, label: 'Showtime DB' }],
      precomputedLines: [],
      allowedTimes: [],
      allowedAmounts: [],
      returnDirectly: true,
    };
  }

  if (topSoon.length > 0) {
    const guardNote = isChildContext
      ? ' Lưu ý: Phim nhãn K cần có cha mẹ hoặc người giám hộ đi cùng các bé dưới 13 tuổi nhé.'
      : '';
    const { answer, bullets } = formatComingSoonEnticingAnswer(topSoon, {
      introPrefix:
        'Xin lỗi bạn, hiện tại toàn bộ các phim tại CINEMAX tạm thời đều chưa có suất chiếu sắp tới nào đang mở bán. Trong lúc chờ lịch chiếu mới, mình gợi ý trước những bộ phim sắp ra rạp rất đáng mong chờ để bạn hẹn lịch nhé:',
      closingNote: `Rất mong bạn thông cảm! Bạn nhớ lưu lại ngày khởi chiếu và hẹn quay lại CINEMAX vào đúng dịp phim ra mắt (hoặc ngày khác khi rạp mở lịch chiếu mới) để xem phim và chọn ghế đẹp nhé!${guardNote}`,
    });
    return {
      answer,
      cards: topSoon.map((m) => toMovieCard(m, 'Phim sắp khởi chiếu đáng mong chờ tại CINEMAX')),
      actions: [{ type: 'OPEN_MOVIES_LIST', label: 'Xem danh sách phim sắp chiếu', params: {} }],
      quickReplies: topSoon.slice(0, 3).map((m) => `Thông tin phim ${m.title}`),
      sources: [{ knowledgeId: 'MOVIES_COMING', label: 'Danh mục Movie DB' }],
      precomputedLines: bullets,
      shownMovieIds: topSoon.map((m) => m.id),
      suggestedMovie: topSoon[0],
      allowedTimes: [],
      allowedAmounts: [],
      returnDirectly: true,
    };
  }

  return {
    answer:
      'Xin lỗi bạn rất nhiều, hiện tại toàn bộ các phim tại CINEMAX tạm thời đều chưa có suất chiếu sắp tới nào đang mở bán. Rạp đang cập nhật lịch chiếu mới — hẹn bạn quay lại vào ngày mai hoặc dịp gần nhất để chọn phim và đặt vé nhé!',
    cards: [],
    actions: [{ type: 'OPEN_MOVIES_LIST', label: 'Xem trang phim', params: {} }],
    quickReplies: ['Combo bắp nước có gì?', 'Có những rạp nào đang mở?', 'Tính năng CineMeet là gì?'],
    sources: [{ knowledgeId, label: 'Danh mục Movie DB' }],
    precomputedLines: [],
    allowedTimes: [],
    allowedAmounts: [],
    returnDirectly: true,
  };
};

export const listHandler = async ({ topic, catalog, slots, adapter, ctx }) => {
  if (topic === 'MOVIES_NOW' || topic === 'MOVIES_COMING') {
    const targetStatus = topic === 'MOVIES_COMING' ? MovieStatus.COMING_SOON : MovieStatus.NOW_SHOWING;
    const rankedNowResult =
      targetStatus === MovieStatus.NOW_SHOWING
        ? await adapter.getRankedNowShowingMovies(ctx)
        : null;
    const all =
      targetStatus === MovieStatus.NOW_SHOWING
        ? rankedNowResult?.movies || []
        : sortComingSoon((catalog.movies || []).filter((m) => m.status === MovieStatus.COMING_SOON));

    if (all.length === 0) {
      if (targetStatus === MovieStatus.NOW_SHOWING) {
        return buildNoShowtimesApologyReply({
          catalog,
          limit: 5,
          knowledgeId: 'MOVIES_NOW',
        });
      }
      return {
        answer: 'Hiện tại hệ thống chưa cập nhật phim sắp chiếu nào.',
        cards: [],
        actions: [{ type: 'OPEN_MOVIES_LIST', label: 'Xem trang phim', params: {} }],
        quickReplies: ['Combo bắp nước có gì?', 'Hôm nay mình hơi buồn, gợi ý phim nhé'],
        sources: [{ knowledgeId: topic, label: 'Danh mục Movie DB' }],
      };
    }

    if (slots?.genres?.length > 0 && targetStatus === MovieStatus.NOW_SHOWING) {
      const rec = recommendMoviesByMoodAndFilters(all, slots);
      const movies = rec.candidates.map((c) => c.movie);
      if (movies.length === 0) {
        const fallbackNow = all.slice(0, 3);
        const fbBullets = fallbackNow.map(
          (m) => `• ${m.title} — ${m.genres?.join(', ') || 'Tổng hợp'}, ${m.duration} phút (${m.ageRating || 'P'})`
        );
        return {
          answer:
            fallbackNow.length > 0
              ? `Hiện tại rạp chưa có phim đang chiếu thuộc thể loại này. Mình gợi ý vài bộ phim đang được yêu thích tại CINEMAX để bạn tham khảo thử nhé:\n${fbBullets.join('\n')}\nBạn muốn xem nội dung chi tiết hoặc lịch chiếu phim nào?`
              : `Hiện tại rạp chưa có phim đang chiếu thuộc thể loại này. Bạn muốn xem thử phim sắp ra rạp không?`,
          cards: fallbackNow.map((m) => toMovieCard(m)),
          actions: [{ type: 'OPEN_MOVIES_LIST', label: 'Xem tất cả phim', params: {} }],
          quickReplies: ['Phim nào đang chiếu?', 'Phim sắp chiếu'],
          sources: [{ knowledgeId: topic, label: 'Danh mục Movie DB' }],
          precomputedLines: fbBullets,
          shownMovieIds: fallbackNow.map((m) => m.id),
        };
      }
      const bullets = movies.map(
        (m) => `• ${m.title} — ${m.genres?.join(', ') || 'Tổng hợp'}, ${m.duration} phút (${m.ageRating || 'P'})`
      );
      const warn = rec.warnings.length > 0 ? `\n${rec.warnings[0]}` : '';
      return {
        answer: `Các phim đang chiếu phù hợp bạn đang tìm:\n${bullets.join('\n')}${warn}\nBạn muốn xem lịch chiếu phim nào?`,
        cards: rec.candidates.map((c) => toMovieCard(c.movie, c.reason)),
        actions: [{ type: 'OPEN_MOVIES_LIST', label: 'Xem tất cả phim', params: {} }],
        quickReplies: movies.slice(0, 3).map((m) => `Đặt vé phim ${m.title}`),
        sources: [{ knowledgeId: topic, label: 'Danh mục Movie DB' }],
        precomputedLines: bullets,
        shownMovieIds: movies.map((m) => m.id),
      };
    }

    const top = all.slice(0, 5);
    const remaining = all.slice(5);

    if (targetStatus === MovieStatus.COMING_SOON) {
      const { answer, bullets } = formatComingSoonEnticingAnswer(top, {
        introPrefix:
          remaining.length > 0
            ? `Hiện có ${top.length} bộ phim sắp khởi chiếu gần nhất tại CINEMAX đáng mong chờ nhất:`
            : `Dưới đây là ${top.length} bộ phim sắp khởi chiếu tại CINEMAX rất đáng mong chờ:`,
        closingNote:
          remaining.length > 0
            ? `Ngoài ra vẫn còn ${remaining.length} bộ phim sắp ra mắt hấp dẫn khác nữa. Bạn nhớ đánh dấu lịch và quay lại CINEMAX mua vé sớm vào ngày phim khởi chiếu nhé — hoặc bảo mình liệt kê tiếp ${remaining.length} phim còn lại nhé!`
            : 'Bạn nhớ đánh dấu lịch và quay lại CINEMAX đặt vé sớm vào đúng ngày phim khởi chiếu để giữ chỗ ngồi đẹp nhất nhé! Trong lúc chờ đợi, bạn có muốn xem các phim đang chiếu hôm nay không?',
      });
      return {
        answer,
        cards: top.map((m) => toMovieCard(m, 'Phim sắp khởi chiếu đáng mong chờ tại CINEMAX')),
        actions: [{ type: 'OPEN_MOVIES_LIST', label: 'Xem tất cả phim', params: {} }],
        quickReplies: [
          ...(remaining.length > 0 ? [`Xem hết ${remaining.length} phim còn lại`] : []),
          'Phim nào đang chiếu?',
        ],
        sources: [{ knowledgeId: topic, label: 'Danh mục Movie DB' }],
        precomputedLines: bullets,
        shownMovieIds: top.map((m) => m.id),
        remainingMovieIds: remaining.map((m) => m.id),
        remainingStatus: targetStatus,
        hasRemainingMoviesToOffer: remaining.length > 0,
      };
    }

    const bullets = top.map(
      (m) => `• ${m.title} — ${m.genres?.join(', ') || 'Tổng hợp'}, ${m.duration} phút (${m.ageRating || 'P'})`
    );

    if (remaining.length > 0) {
      const answer = `Hiện tại đang có ${top.length} bộ phim mới nhất tại CINEMAX nên mình đề xuất trước cho bạn nhé:\n${bullets.join('\n')}\nNgoài ra rạp vẫn còn ${remaining.length} bộ phim đang chiếu khác nữa. Nếu bạn muốn mình liệt kê hết ${remaining.length} phim còn lại hoặc gợi ý theo thể loại, tâm trạng yêu thích thì cứ bảo mình nhé!`;

      return {
        answer,
        cards: top.map((m) => toMovieCard(m)),
        actions: [{ type: 'OPEN_MOVIES_LIST', label: 'Xem tất cả phim', params: {} }],
        quickReplies: [
          `Xem hết ${remaining.length} phim còn lại`,
          ...top.slice(0, 2).map((m) => `Đặt vé phim ${m.title}`),
        ],
        sources: [{ knowledgeId: topic, label: 'Danh mục Movie DB' }],
        precomputedLines: bullets,
        shownMovieIds: top.map((m) => m.id),
        remainingMovieIds: remaining.map((m) => m.id),
        remainingStatus: MovieStatus.NOW_SHOWING,
        hasRemainingMoviesToOffer: true,
      };
    }

    return {
      answer: `Hiện tại CINEMAX đang có ${top.length} bộ phim đang chiếu để bạn lựa chọn:\n${bullets.join('\n')}\nBạn đang chú ý tới bộ phim nào hoặc muốn mình tư vấn theo gu riêng không?`,
      cards: top.map((m) => toMovieCard(m)),
      actions: [{ type: 'OPEN_MOVIES_LIST', label: 'Xem tất cả phim', params: {} }],
      quickReplies: top.slice(0, 3).map((m) => `Đặt vé phim ${m.title}`),
      sources: [{ knowledgeId: topic, label: 'Danh mục Movie DB' }],
      precomputedLines: bullets,
      shownMovieIds: top.map((m) => m.id),
      remainingMovieIds: [],
      remainingStatus: MovieStatus.NOW_SHOWING,
      hasRemainingMoviesToOffer: false,
    };
  }

  if (topic === 'COMBOS') {
    const combos = catalog.combos || [];
    if (combos.length === 0) {
      return {
        answer: 'Hiện chưa có combo bắp nước nào đang mở bán.',
        cards: [],
        actions: [],
        quickReplies: ['Phim nào đang chiếu?'],
        sources: [{ knowledgeId: 'COMBOS', label: 'Danh mục Combo DB' }],
      };
    }
    const bullets = combos.slice(0, 5).map(
      (c) => `• ${c.name} — ${formatVnd(c.price)}${c.description ? ` (${c.description})` : ''}`
    );
    return {
      answer: `Các combo bắp nước đang mở bán tại CINEMAX:\n${bullets.join('\n')}\nKhi đặt vé qua mình, bạn chỉ cần nhắn kèm tên combo muốn mua nhé!`,
      cards: [],
      actions: [{ type: 'OPEN_BOOKING', label: 'Đi tới đặt vé', params: {} }],
      quickReplies: ['Đặt 2 vé xem phim tối nay', 'Phim nào đang chiếu?'],
      sources: [{ knowledgeId: 'COMBOS', label: 'Danh mục Combo DB' }],
      allowedAmounts: combos.map((c) => c.price),
    };
  }

  if (topic === 'PROMOTIONS') {
    const vouchers = catalog.vouchers || [];
    if (vouchers.length === 0) {
      return {
        answer: 'Hiện tại chưa có mã khuyến mãi nào đang kích hoạt. Bạn có thể kiểm tra lại ở bước xác nhận đơn trước khi thanh toán VNPay nhé.',
        cards: [],
        actions: [{ type: 'OPEN_BOOKING', label: 'Đặt vé ngay', params: {} }],
        quickReplies: ['Phim nào đang chiếu?', 'Combo bắp nước có gì?'],
        sources: [{ knowledgeId: 'PROMOTIONS', label: 'Danh mục Voucher DB' }],
      };
    }
    const bullets = vouchers.slice(0, 5).map(
      (v) => `• Mã ${v.code}: ${v.description || v.name}`
    );
    return {
      answer: `Các mã ưu đãi (voucher) đang có hiệu lực tại CINEMAX:\n${bullets.join('\n')}\nBạn có thể nhập hoặc bấm áp dụng trực tiếp trên Form xác nhận trước khi thanh toán VNPay nhé!`,
      cards: [],
      actions: [{ type: 'OPEN_BOOKING', label: 'Xem & đặt vé', params: {} }],
      quickReplies: ['Đặt vé nhanh qua trợ lý', 'Combo bắp nước có gì?'],
      sources: [{ knowledgeId: 'PROMOTIONS', label: 'Danh mục Voucher DB' }],
    };
  }

  if (topic === 'CINEMAS') {
    const cinemas = catalog.cinemas || (await adapter.list('Cinema', {}, null, 30, ctx));
    if (cinemas.length === 0) {
      return {
        answer: 'Hiện chưa có rạp chiếu nào đang mở hoạt động.',
        cards: [],
        actions: [],
        quickReplies: ['Phim nào đang chiếu?'],
        sources: [{ knowledgeId: 'CINEMAS', label: 'Danh mục Cinema DB' }],
      };
    }
    const bullets = cinemas.slice(0, 5).map(
      (c) => `• ${c.name}${c.address ? ` — ${c.address}` : ''}`
    );
    return {
      answer: `Hệ thống rạp CINEMAX hiện đang hoạt động:\n${bullets.join('\n')}\nBạn muốn xem lịch chiếu tại rạp nào ạ?`,
      cards: [],
      actions: [{ type: 'OPEN_BOOKING', label: 'Chọn rạp & đặt vé', params: {} }],
      quickReplies: cinemas.slice(0, 3).map((c) => `Lịch chiếu hôm nay tại ${c.name}`),
      sources: [{ knowledgeId: 'CINEMAS', label: 'Danh mục Cinema DB' }],
    };
  }

  return null;
};

export const detailHandler = ({ slots, catalog }) => {
  const allMovies = catalog.movies || [];

  // Attribute search: director, cast, country, language preference, or short duration
  if (
    !slots?.movie &&
    (slots?.attributeMatchedMovies?.length > 0 || slots?.languagePref || slots?.maxDuration)
  ) {
    let matched = [];
    if (slots.attributeMatchedMovies?.length > 0) {
      const idSet = new Set(slots.attributeMatchedMovies.map((x) => x.id));
      matched = allMovies.filter((m) => idSet.has(m.id));
    } else {
      matched = allMovies.filter((m) => m.status !== MovieStatus.ENDED);
      if (slots.languagePref === 'LONG_TIENG') {
        matched = matched.filter((m) => /long tieng|thuyet minh/i.test(normalizeSimple(m.language || '')));
      } else if (slots.languagePref === 'PHU_DE') {
        matched = matched.filter((m) => /phu de/i.test(normalizeSimple(m.language || '')));
      }
      if (slots.maxDuration) {
        matched = matched.filter((m) => (Number(m.duration) || 0) > 0 && Number(m.duration) <= slots.maxDuration);
      }
    }

    if (matched.length > 0) {
      const hasAnyBookable = allMovies.some(
        (m) => m.status === MovieStatus.NOW_SHOWING && m.hasUpcomingShowtimes === true
      );
      const nowMatched = matched.filter(
        (m) => m.status === MovieStatus.NOW_SHOWING && m.hasUpcomingShowtimes === true
      );
      const displayMatched = nowMatched.length > 0 ? nowMatched : matched;
      const allAreComingSoon = displayMatched.every((m) => m.status === MovieStatus.COMING_SOON);
      const top = displayMatched.slice(0, 5);
      const bookableTop = top.filter(
        (m) => m.status === MovieStatus.NOW_SHOWING && m.hasUpcomingShowtimes === true
      );
      const bullets = top.map((m) => {
        const statusTag = m.status === MovieStatus.COMING_SOON
          ? `Sắp chiếu${m.releaseDate ? ` ${formatDateDisplay(m.releaseDate)}` : ''}`
          : m.hasUpcomingShowtimes === true
            ? 'Đang chiếu'
            : 'Chưa có suất chiếu sắp tới';
        const extras = [
          m.director ? `Đạo diễn: ${m.director}` : null,
          m.cast ? `Diễn viên: ${m.cast}` : null,
          m.language ? m.language : null,
        ]
          .filter(Boolean)
          .join(' • ');
        return `• ${m.title} (${statusTag}) — ${m.genres?.join(', ') || 'Tổng hợp'}, ${m.duration} phút, nhãn ${m.ageRating || 'P'}${extras ? ` • ${extras}` : ''}`;
      });
      const closing = allAreComingSoon
        ? 'Các bộ phim này sắp khởi chiếu — bạn nhớ quay lại CINEMAX mua vé sớm vào ngày phim ra mắt để chọn được chỗ ngồi đẹp nhất nhé! Trong lúc chờ, bạn có muốn xem các phim đang chiếu hôm nay không?'
        : bookableTop.length > 0
          ? 'Bạn muốn xem chi tiết thêm hay đặt vé bộ nào?'
          : 'Xin lỗi bạn, hiện các bộ phim này tạm thời chưa có suất chiếu sắp tới nào đang mở bán. Hẹn bạn quay lại vào ngày khác (hoặc ngày khởi chiếu) để xem phim nhé!';
      const fallbackQuickReplies = hasAnyBookable
        ? ['Phim nào đang chiếu?']
        : ['Phim sắp chiếu có gì?', 'Combo bắp nước có gì?'];
      return {
        answer: `Mình gợi ý cho bạn ${displayMatched.length === 1 ? 'bộ phim' : `${displayMatched.length} bộ phim`} phù hợp với yêu cầu của bạn nhé:\n${bullets.join('\n')}\n${closing}`,
        cards: top.map((m) => toMovieCard(m)),
        actions: [{ type: 'OPEN_MOVIES_LIST', label: 'Xem tất cả phim', params: {} }],
        quickReplies:
          bookableTop.length > 0
            ? bookableTop.slice(0, 3).map((m) => `Đặt vé phim ${m.title}`)
            : fallbackQuickReplies,
        sources: [{ knowledgeId: 'MOVIE_DETAIL', label: 'Chi tiết Movie DB' }],
        precomputedLines: bullets,
        shownMovieIds: top.map((m) => m.id),
        suggestedMovie: top[0],
      };
    }
  }

  if (!slots?.movie) return null;
  const movie = allMovies.find((m) => m.id === slots.movie.id);
  if (!movie) return null;

  const isComingSoon = movie.status === MovieStatus.COMING_SOON;
  const isNowBookable =
    movie.status === MovieStatus.NOW_SHOWING && movie.hasUpcomingShowtimes !== false;
  const hasAnyBookable = allMovies.some(
    (m) => m.status === MovieStatus.NOW_SHOWING && m.hasUpcomingShowtimes === true
  );
  const statusText = isNowBookable
    ? 'Đang chiếu'
    : movie.status === MovieStatus.NOW_SHOWING
      ? 'Tạm chưa có suất chiếu sắp tới'
      : isComingSoon
        ? `Sắp chiếu (${movie.releaseDate ? formatDateDisplay(movie.releaseDate) : 'chưa rõ ngày'})`
        : 'Ngừng chiếu';

  const metaExtras = [
    movie.director ? `Đạo diễn: ${movie.director}` : null,
    movie.cast ? `Diễn viên: ${movie.cast}` : null,
    movie.country ? `Quốc gia: ${movie.country}` : null,
    movie.language ? `Ngôn ngữ: ${movie.language}` : null,
  ].filter(Boolean);

  const summaryText = movie.description
    ? `Tóm tắt: ${movie.description}`
    : 'Nội dung phim hiện đang được rạp cập nhật thêm.';
  const closingPrompt = isComingSoon
    ? `Bộ phim này hứa hẹn sẽ rất bùng nổ khi ra rạp${movie.releaseDate ? ` vào ngày ${formatDateDisplay(movie.releaseDate)}` : ''}! Bạn nhớ lưu lịch và quay lại CINEMAX mua vé sớm ngay ngày khởi chiếu để chọn ghế đẹp nhé. Trong lúc chờ đợi, bạn có muốn xem các phim đang chiếu hôm nay không?`
    : movie.status === MovieStatus.NOW_SHOWING && !isNowBookable
      ? hasAnyBookable
        ? 'Xin lỗi bạn, hiện tại phim này tạm thời chưa có suất chiếu sắp tới nào đang mở bán. Hẹn bạn quay lại vào ngày khác để xem phim này, hoặc bạn có muốn xem các phim khác đang có lịch chiếu không?'
        : 'Xin lỗi bạn, hiện tại phim này cũng như các phim khác tại CINEMAX tạm thời chưa có suất chiếu sắp tới nào đang mở bán. Hẹn bạn quay lại vào ngày khác khi rạp mở lịch chiếu mới để xem phim này nhé!'
      : isNowBookable
        ? 'Bạn muốn xem lịch chiếu hay đặt vé phim này không?'
        : 'Bộ phim này hiện đã ngừng chiếu tại rạp.';
  const answer = `${movie.title} (${statusText}) — Thể loại: ${movie.genres?.join(', ') || 'Tổng hợp'}, thời lượng ${movie.duration} phút, nhãn tuổi ${movie.ageRating || 'P'}.${metaExtras.length ? `\n${metaExtras.join(' • ')}.` : ''}\n${summaryText}\n${closingPrompt}`;

  return {
    answer,
    cards: [toMovieCard(movie)],
    actions: [
      { type: 'OPEN_MOVIE', label: 'Xem chi tiết phim', params: { entity: 'Movie', id: movie.id } },
      ...(isNowBookable
        ? [{ type: 'OPEN_BOOKING', label: 'Đặt vé ngay', params: { movieId: movie.id } }]
        : []),
    ],
    quickReplies: isNowBookable
      ? [`Đặt 2 vé phim ${movie.title}`, `Lịch chiếu phim ${movie.title} ngày mai`, 'Còn phim nào khác không?']
      : hasAnyBookable
        ? ['Phim nào đang chiếu?', 'Phim nào hot nhất hiện nay?']
        : ['Phim sắp chiếu có gì?', 'Combo bắp nước có gì?'],
    sources: [{ knowledgeId: 'MOVIE_DETAIL', label: 'Chi tiết Movie DB' }],
    precomputedLines: [answer],
    shownMovieIds: [movie.id],
  };
};

export const compareHandler = ({ catalog, slots, previousSlots }) => {
  const allMovies = catalog.movies || [];
  const chosenIds = new Set();
  for (const m of slots?.comparedMovies || []) chosenIds.add(m.id);
  if (slots?.movie?.id) chosenIds.add(slots.movie.id);
  if (chosenIds.size < 2 && previousSlots?.movie?.id) {
    chosenIds.add(previousSlots.movie.id);
  }
  if (chosenIds.size < 2) {
    const nowShowing = allMovies.filter(
      (m) => m.status === MovieStatus.NOW_SHOWING && m.hasUpcomingShowtimes === true
    );
    for (const m of nowShowing.slice(0, 2)) chosenIds.add(m.id);
  }

  const compared = [...chosenIds]
    .map((id) => allMovies.find((m) => m.id === id))
    .filter(Boolean)
    .slice(0, 3);

  if (compared.length < 2) return null;

  const bookableCompared = compared.filter(
    (m) => m.status === MovieStatus.NOW_SHOWING && m.hasUpcomingShowtimes === true
  );
  const hasAnyBookable = allMovies.some(
    (m) => m.status === MovieStatus.NOW_SHOWING && m.hasUpcomingShowtimes === true
  );

  const bullets = compared.map((m) => {
    const lang = m.language ? `, ${m.language}` : '';
    const dir = m.director ? `, đạo diễn ${m.director}` : '';
    return `• ${m.title}: thể loại ${m.genres?.join(', ') || 'Tổng hợp'}, ${m.duration} phút, nhãn ${m.ageRating || 'P'}${lang}${dir}`;
  });

  const shortest = [...compared].sort((a, b) => (a.duration || 999) - (b.duration || 999))[0];
  const answer = `Mình so sánh nhanh các phim bạn quan tâm nhé:\n${bullets.join('\n')}\nNếu thích nhịp xem gọn hơn thì ${shortest.title} (${shortest.duration} phút) sẽ dễ theo dõi hơn. Bạn nghiêng về phim nào để mình tra suất chiếu nhé?`;

  return {
    answer,
    cards: compared.map((m) => toMovieCard(m)),
    actions: [{ type: 'OPEN_MOVIES_LIST', label: 'Xem tất cả phim', params: {} }],
    quickReplies:
      bookableCompared.length > 0
        ? bookableCompared.map((m) => `Đặt vé phim ${m.title}`)
        : hasAnyBookable
          ? ['Phim nào đang chiếu?']
          : ['Phim sắp chiếu có gì?', 'Combo bắp nước có gì?'],
    sources: [{ knowledgeId: 'MOVIE_DETAIL', label: 'So sánh Movie DB' }],
    precomputedLines: bullets,
  };
};

export const moreMoviesHandler = async ({ adapter, ctx, catalog, slots, previousSlots }) => {
  const allMovies = catalog.movies || [];
  const rankedNowResult = adapter
    ? await adapter.getRankedNowShowingMovies(ctx)
    : {
        movies: allMovies.filter(
          (m) => m.status === MovieStatus.NOW_SHOWING && m.hasUpcomingShowtimes === true
        ),
      };
  const nowShowing = rankedNowResult.movies || [];
  if (nowShowing.length === 0) {
    return buildNoShowtimesApologyReply({
      catalog,
      limit: 5,
      knowledgeId: 'MOVIES_MORE',
    });
  }
  const comingSoon = sortComingSoon(allMovies.filter((m) => m.status === MovieStatus.COMING_SOON));
  const excludeIds = new Set([
    ...(slots?.excludeMovieIds || []).map(String),
    ...(previousSlots?.shownMovieIds || []).map(String),
  ]);
  const prevGenres =
    slots?.genres?.length > 0
      ? slots.genres
      : slots?.previousGenres || previousSlots?.lastGenres || [];

  const unseenNow = nowShowing.filter((m) => !excludeIds.has(String(m.id)));

  // Step 2: List ALL remaining unseen NOW_SHOWING movies (zero duplicates!)
  if (unseenNow.length > 0) {
    if (prevGenres.length > 0) {
      const targetSet = new Set(prevGenres.map((g) => normalizeSimple(g)));
      const sameGenreUnseen = unseenNow.filter((m) =>
        (m.genres || []).some((g) => targetSet.has(normalizeSimple(g)))
      );
      if (sameGenreUnseen.length > 0) {
        const bullets = sameGenreUnseen.map(
          (m) => `• ${m.title} — ${m.genres?.join(', ') || 'Tổng hợp'}, ${m.duration} phút (nhãn ${m.ageRating || 'P'})`
        );
        return {
          answer: `Ngoài các phim vừa rồi, ở thể loại ${prevGenres.join(', ')} CINEMAX vẫn còn ${sameGenreUnseen.length} phim đang chiếu:\n${bullets.join('\n')}\nBạn thấy ưng bộ nào hơn không?`,
          cards: sameGenreUnseen.slice(0, 6).map((m) => toMovieCard(m, `Gợi ý thêm thuộc thể loại ${prevGenres.join(', ')}`)),
          actions: [{ type: 'OPEN_MOVIES_LIST', label: 'Xem tất cả phim', params: {} }],
          quickReplies: [...sameGenreUnseen.slice(0, 2).map((m) => `Đặt vé phim ${m.title}`), 'Còn phim nào nữa không?'],
          sources: [{ knowledgeId: 'MOVIES_MORE', label: 'Danh mục Movie DB' }],
          precomputedLines: bullets,
          shownMovieIds: sameGenreUnseen.map((m) => m.id),
          suggestedMovie: sameGenreUnseen[0],
          clearRemainingOffer: true,
          resetShown: false,
          returnDirectly: true,
        };
      }

      const bullets = unseenNow.map(
        (m) => `• ${m.title} — ${m.genres?.join(', ') || 'Tổng hợp'}, ${m.duration} phút (nhãn ${m.ageRating || 'P'})`
      );
      return {
        answer: `Ở thể loại ${prevGenres.join(', ')} hiện rạp chỉ đang chiếu những phim mình vừa gợi ý ở trên thôi. Ngoài ra, toàn bộ ${unseenNow.length} bộ phim đang chiếu khác tại CINEMAX còn có:\n${bullets.join('\n')}\nBạn thích thử bộ nào để mình tư vấn kỹ hơn hoặc xem lịch chiếu nhé?`,
        cards: unseenNow.slice(0, 6).map((m) => toMovieCard(m, `Đổi gió với thể loại ${m.genres?.join(', ') || 'khác'}`)),
        actions: [{ type: 'OPEN_MOVIES_LIST', label: 'Xem tất cả phim', params: {} }],
        quickReplies: [...unseenNow.slice(0, 2).map((m) => `Đặt vé phim ${m.title}`), 'Còn phim nào nữa không?'],
        sources: [{ knowledgeId: 'MOVIES_MORE', label: 'Danh mục Movie DB' }],
        precomputedLines: bullets,
        shownMovieIds: unseenNow.map((m) => m.id),
        suggestedMovie: unseenNow[0],
        clearRemainingOffer: true,
        resetShown: false,
        returnDirectly: true,
      };
    }

    const bullets = unseenNow.map(
      (m) => `• ${m.title} — ${m.genres?.join(', ') || 'Tổng hợp'}, ${m.duration} phút (nhãn ${m.ageRating || 'P'})`
    );
    return {
      answer: `Ngoài các phim mình vừa kể trên, mình gửi tiếp toàn bộ ${unseenNow.length} bộ phim đang chiếu còn lại tại CINEMAX để bạn thoải mái lựa chọn nhé:\n${bullets.join('\n')}\nBạn muốn nghe tóm tắt, xem lịch chiếu hay đặt vé bộ nào?`,
      cards: unseenNow.slice(0, 6).map((m) => toMovieCard(m, 'Phim đang chiếu tại CINEMAX')),
      actions: [{ type: 'OPEN_MOVIES_LIST', label: 'Xem tất cả phim', params: {} }],
      quickReplies: [...unseenNow.slice(0, 2).map((m) => `Đặt vé phim ${m.title}`), 'Còn phim nào nữa không?'],
      sources: [{ knowledgeId: 'MOVIES_MORE', label: 'Danh mục Movie DB' }],
      precomputedLines: bullets,
      shownMovieIds: unseenNow.map((m) => m.id),
      suggestedMovie: unseenNow[0],
      clearRemainingOffer: true,
      resetShown: false,
      returnDirectly: true,
    };
  }

  // Step 3: ALL NOW_SHOWING movies have already been shown -> entice with COMING_SOON movies
  if (comingSoon.length > 0) {
    const { answer, bullets } = formatComingSoonEnticingAnswer(comingSoon, {
      introPrefix: `Trên đây là trọn bộ ${nowShowing.length} phim đang chiếu tại CINEMAX rồi ạ! Nếu bạn muốn đón đầu lịch chiếu sắp tới, đừng bỏ lỡ ${comingSoon.length} bộ phim sắp ra mắt cực kỳ hấp dẫn này nhé:`,
      closingNote:
        'Những siêu phẩm này sắp cập bến màn ảnh rộng — bạn nhớ đánh dấu lịch và quay lại CINEMAX mua vé sớm ngay vào ngày phim khởi chiếu để giữ chỗ ngồi đẹp nhất nhé! Hoặc bạn muốn quay lại xem lịch chiếu của bộ phim đang chiếu nào ở trên không?',
    });
    return {
      answer,
      cards: comingSoon.slice(0, 6).map((m) => toMovieCard(m, 'Siêu phẩm sắp khởi chiếu tại CINEMAX')),
      actions: [{ type: 'OPEN_MOVIES_LIST', label: 'Xem tất cả phim', params: {} }],
      quickReplies: ['Phim nào hot nhất hiện nay?', 'Combo bắp nước có gì?'],
      sources: [{ knowledgeId: 'MOVIES_MORE', label: 'Danh mục Movie DB' }],
      precomputedLines: bullets,
      shownMovieIds: [...excludeIds, ...comingSoon.map((m) => m.id)],
      clearRemainingOffer: true,
      resetShown: false,
      returnDirectly: true,
    };
  }

  return {
    answer: `Hiện CINEMAX đang chiếu trọn bộ ${nowShowing.length} phim mình đã gửi ở trên rồi ạ. Bạn muốn xem suất chiếu hoặc đặt vé phim nào để mình hỗ trợ luôn nhé?`,
    cards: nowShowing.slice(0, 3).map((m) => toMovieCard(m)),
    actions: [{ type: 'OPEN_MOVIES_LIST', label: 'Xem tất cả phim', params: {} }],
    quickReplies: nowShowing.slice(0, 3).map((m) => `Đặt vé phim ${m.title}`),
    sources: [{ knowledgeId: 'MOVIES_MORE', label: 'Danh mục Movie DB' }],
    clearRemainingOffer: true,
    resetShown: false,
    returnDirectly: true,
  };
};

export const listRemainingMoviesHandler = async ({ adapter, ctx, catalog, slots, previousSlots }) => {
  const allMovies = catalog.movies || [];
  const targetStatus = previousSlots?.remainingStatus || MovieStatus.NOW_SHOWING;
  const excludeIds = new Set([
    ...(slots?.excludeMovieIds || []).map(String),
    ...(previousSlots?.shownMovieIds || []).map(String),
  ]);

  let remainingMovies = [];
  if (targetStatus === MovieStatus.NOW_SHOWING) {
    const rankedNow = adapter
      ? (await adapter.getRankedNowShowingMovies(ctx)).movies
      : allMovies.filter(
          (m) => m.status === MovieStatus.NOW_SHOWING && m.hasUpcomingShowtimes === true
        );
    const remainingIds = new Set((previousSlots?.remainingMovieIds || []).map(String));
    if (remainingIds.size > 0) {
      remainingMovies = rankedNow.filter(
        (m) => remainingIds.has(String(m.id)) && !excludeIds.has(String(m.id))
      );
    }
    if (remainingMovies.length === 0) {
      remainingMovies = rankedNow.filter((m) => !excludeIds.has(String(m.id)));
    }
  } else {
    const soonMovies = sortComingSoon(allMovies.filter((m) => m.status === MovieStatus.COMING_SOON));
    const remainingIds = new Set((previousSlots?.remainingMovieIds || []).map(String));
    remainingMovies =
      remainingIds.size > 0
        ? soonMovies.filter((m) => remainingIds.has(String(m.id)) && !excludeIds.has(String(m.id)))
        : soonMovies.filter((m) => !excludeIds.has(String(m.id)));
  }

  if (remainingMovies.length === 0) {
    return moreMoviesHandler({ adapter, ctx, catalog, slots, previousSlots });
  }

  if (targetStatus === MovieStatus.COMING_SOON) {
    const { answer, bullets } = formatComingSoonEnticingAnswer(remainingMovies, {
      introPrefix: `Mình gửi tiếp toàn bộ ${remainingMovies.length} bộ phim sắp chiếu còn lại tại CINEMAX nè:`,
      closingNote:
        'Bạn nhớ lưu lại ngày khởi chiếu và quay lại CINEMAX mua vé sớm khi phim ra mắt để săn ghế đẹp nhất nhé! Bạn muốn tìm hiểu kỹ hơn về bộ phim nào?',
    });
    return {
      answer,
      cards: remainingMovies.slice(0, 6).map((m) => toMovieCard(m, 'Phim sắp khởi chiếu đáng mong chờ tại CINEMAX')),
      actions: [{ type: 'OPEN_MOVIES_LIST', label: 'Xem tất cả phim', params: {} }],
      quickReplies: ['Phim nào đang chiếu?'],
      sources: [{ knowledgeId: 'MOVIES_LIST_REMAINING', label: 'Danh mục Movie DB' }],
      precomputedLines: bullets,
      shownMovieIds: remainingMovies.map((m) => m.id),
      clearRemainingOffer: true,
      returnDirectly: true,
    };
  }

  const bullets = remainingMovies.map(
    (m) => `• ${m.title} — ${m.genres?.join(', ') || 'Tổng hợp'}, ${m.duration} phút (${m.ageRating || 'P'})`
  );

  return {
    answer: `Mình gửi tiếp toàn bộ ${remainingMovies.length} bộ phim đang chiếu còn lại để bạn thoải mái lựa chọn nhé:\n${bullets.join('\n')}\nBạn ưng ý bộ phim nào hoặc muốn mình tư vấn kỹ hơn về nội dung, suất chiếu của phim nào không?`,
    cards: remainingMovies.slice(0, 6).map((m) => toMovieCard(m)),
    actions: [{ type: 'OPEN_MOVIES_LIST', label: 'Xem tất cả phim', params: {} }],
    quickReplies: [...remainingMovies.slice(0, 2).map((m) => `Đặt vé phim ${m.title}`), 'Còn phim nào nữa không?'],
    sources: [{ knowledgeId: 'MOVIES_LIST_REMAINING', label: 'Danh mục Movie DB' }],
    precomputedLines: bullets,
    shownMovieIds: remainingMovies.map((m) => m.id),
    clearRemainingOffer: true,
    returnDirectly: true,
  };
};

export const recommendHandler = async ({ adapter, ctx, catalog, slots }) => {
  const rankedNow = adapter
    ? (await adapter.getRankedNowShowingMovies(ctx)).movies
    : (catalog.movies || []).filter(
        (m) => m.status === MovieStatus.NOW_SHOWING && m.hasUpcomingShowtimes === true
      );
  const isChildContext =
    (typeof slots.childAge === 'number' && slots.childAge < 13) ||
    slots.mood?.key === 'gia_dinh_tre_em';

  if (rankedNow.length === 0) {
    return buildNoShowtimesApologyReply({
      catalog,
      limit: 3,
      isChildContext,
      knowledgeId: 'MOOD_RECOMMEND',
    });
  }

  const rec = recommendMoviesByMoodAndFilters(rankedNow, slots);
  if (rec.candidates.length === 0) {
    let soonCandidates = sortComingSoon(
      (catalog.movies || []).filter((m) => m.status === MovieStatus.COMING_SOON)
    );
    if (isChildContext) {
      soonCandidates = soonCandidates.filter((m) => ['P', 'K'].includes((m.ageRating || '').toUpperCase()));
    }
    const topSoon = soonCandidates.slice(0, 3);

    if (topSoon.length > 0) {
      const guardNote = isChildContext
        ? ' Lưu ý: Phim nhãn K cần có cha mẹ hoặc người giám hộ đi cùng các bé dưới 13 tuổi nhé.'
        : '';
      const { answer, bullets } = formatComingSoonEnticingAnswer(topSoon, {
        introPrefix:
          'Hiện tại rạp chưa có phim đang chiếu nào thật sự phù hợp với lựa chọn này, nhưng sắp tới có mấy bộ phim rất đáng chờ đợi nè:',
        closingNote: `Bạn nhớ đánh dấu lịch và quay lại CINEMAX mua vé sớm vào đúng ngày phim khởi chiếu nhé!${guardNote} Bạn muốn xem trước nội dung chi tiết bộ phim nào không?`,
      });
      return {
        answer,
        cards: topSoon.map((m) => toMovieCard(m, 'Phim sắp khởi chiếu phù hợp để đón xem')),
        actions: [{ type: 'OPEN_MOVIES_LIST', label: 'Xem danh sách phim', params: {} }],
        quickReplies: [...topSoon.slice(0, 2).map((m) => `Thông tin phim ${m.title}`), 'Phim nào đang chiếu?'],
        sources: [{ knowledgeId: 'MOOD_RECOMMEND', label: 'cinemaRecommendRules.js' }],
        precomputedLines: bullets,
        shownMovieIds: topSoon.map((m) => m.id),
      };
    }

    return {
      answer: 'Hiện tại rạp chưa có phim phù hợp với độ tuổi hoặc yêu cầu này. Mình gửi bạn xem thử các phim đang chiếu khác nhé!',
      cards: [],
      actions: [{ type: 'OPEN_MOVIES_LIST', label: 'Xem tất cả phim', params: {} }],
      quickReplies: ['Phim nào đang chiếu?', 'Phim sắp chiếu'],
      sources: [{ knowledgeId: 'MOOD_RECOMMEND', label: 'cinemaRecommendRules.js' }],
      precomputedLines: [],
    };
  }

  const MOOD_OPENINGS = {
    buon_chua_lanh: 'Hôm nay nghe có vẻ bạn hơi mệt lòng rồi. Mình gợi ý vài bộ phim nhẹ nhàng, giàu cảm xúc để bạn thư giãn nhé:',
    stress_muon_cuoi: 'Căng thẳng cả ngày thì giải trí một chút là hợp nhất! Bạn tham khảo thử mấy bộ phim này nhé:',
    hen_ho: 'Đi xem phim cùng người thương thì mấy lựa chọn này rất đáng cân nhắc nè:',
    kich_tinh: 'Nếu bạn đang thèm cảm giác gay cấn, mãn nhãn thì thử ngay các bộ phim này nhé:',
    gia_dinh_tre_em: 'Đi cùng gia đình và các bé nhỏ thì bạn có thể yên tâm chọn mấy bộ phim vui nhộn này nhé:',
  };

  const opening =
    (slots.mood && MOOD_OPENINGS[slots.mood.key]) ||
    'Dưới đây là vài bộ phim đang chiếu rất hợp với gu của bạn nè:';

  const bullets = rec.candidates.map(
    (c) => `• ${c.movie.title} (${c.movie.genres?.join(', ') || 'Tổng hợp'}, ${c.movie.duration} phút, nhãn ${c.movie.ageRating || 'P'}) — ${c.reason}`
  );
  const warnText = rec.warnings.length > 0 ? `\n${rec.warnings.join(' ')}` : '';
  const firstMovie = rec.candidates[0].movie;

  return {
    answer: `${opening}\n${bullets.join('\n')}${warnText}\nBạn muốn chốt phim nào để mình tra suất chiếu và đặt vé hộ nhé?`,
    cards: rec.candidates.map((c) => toMovieCard(c.movie, c.reason)),
    actions: [{ type: 'OPEN_MOVIES_LIST', label: 'Xem thêm phim', params: {} }],
    quickReplies: rec.candidates.map((c) => `Đặt vé phim ${c.movie.title}`),
    sources: [{ knowledgeId: 'MOOD_RECOMMEND', label: 'cinemaRecommendRules.js' }],
    precomputedLines: bullets,
    shownMovieIds: rec.candidates.map((c) => c.movie.id),
    suggestedMovie: firstMovie,
  };
};

export const availabilityHandler = async ({ adapter, ctx, slots, catalog }) => {
  const filters = {};
  if (slots.movie?.id) filters.movieId = slots.movie.id;
  if (slots.cinema?.id) filters.cinemaId = slots.cinema.id;
  if (slots.date) filters.date = slots.date;
  if (slots.timeRange?.fromTime) filters.fromTime = slots.timeRange.fromTime;
  if (slots.timeRange?.toTime) filters.toTime = slots.timeRange.toTime;

  const showtimes = await adapter.list('Showtime', filters, null, 8, ctx);
  if (showtimes.length === 0) {
    // Try showing upcoming showtimes without date/time restriction
    const fallbackFilters = {};
    if (slots.movie?.id) fallbackFilters.movieId = slots.movie.id;
    const alt = await adapter.list('Showtime', fallbackFilters, null, 5, ctx);
    if (alt.length === 0) {
      const bookableMovies = (catalog?.movies || []).filter(
        (m) => m.status === MovieStatus.NOW_SHOWING && m.hasUpcomingShowtimes === true
      );
      if (slots.movie?.id) {
        const otherBookable = bookableMovies.filter((m) => m.id !== slots.movie.id);
        if (otherBookable.length > 0) {
          return {
            answer: `Xin lỗi bạn, hiện phim ${slots.movie.title} tạm thời chưa có suất chiếu sắp tới nào đang mở bán. Hẹn bạn quay lại vào ngày khác khi rạp mở thêm suất để xem phim ${slots.movie.title}, hoặc bạn có thể tham khảo các phim khác đang có lịch chiếu bên dưới nhé:`,
            cards: [],
            actions: [{ type: 'OPEN_BOOKING', label: 'Mở trang Đặt vé', params: {} }],
            quickReplies: otherBookable.slice(0, 3).map((m) => `Đặt vé phim ${m.title}`),
            sources: [{ knowledgeId: 'SHOWTIMES', label: 'Showtime DB' }],
            allowedTimes: [],
            allowedAmounts: [],
            returnDirectly: true,
          };
        }
        return buildNoShowtimesApologyReply({
          catalog,
          targetMovie: slots.movie,
          limit: 3,
          knowledgeId: 'SHOWTIMES',
        });
      }
      return buildNoShowtimesApologyReply({
        catalog,
        targetMovie: null,
        limit: 5,
        knowledgeId: 'SHOWTIMES',
      });
    }

    const bullets = alt.map(
      (st) => `• ${st.movieTitle} | ${st.cinemaName} | ${st.time} ngày ${st.displayDate} | ${formatVnd(st.basePrice)} — còn ${st.availableSeats} ghế`
    );
    return {
      answer: `Hiện chưa có suất chiếu đúng khung giờ bạn chọn. Mình gửi bạn vài suất sắp tới gần nhất đang còn ghế nhé:\n${bullets.join('\n')}\nSố ghế trống hiện tại có thể thay đổi khi có khách đặt mới. Bạn muốn chọn suất nào ạ?`,
      cards: [],
      actions: [{ type: 'OPEN_BOOKING', label: 'Xem lịch chiếu', params: {} }],
      quickReplies: alt.slice(0, 3).map((st) => `Đặt 2 vé ${st.movieTitle} suất ${st.time} ngày ${st.displayDate}`),
      sources: [{ knowledgeId: 'SHOWTIMES', label: 'Showtime DB' }],
      allowedTimes: alt.map((st) => st.time),
      allowedAmounts: alt.map((st) => st.basePrice),
    };
  }

  const bullets = showtimes.slice(0, 5).map(
    (st) => `• ${st.movieTitle} — ${st.cinemaName} (${st.roomName}) | ${st.time} ngày ${st.displayDate} | ${formatVnd(st.basePrice)} — còn ${st.availableSeats} ghế`
  );
  return {
    answer: `Các suất chiếu đang mở bán:\n${bullets.join('\n')}\nSố ghế trống hiện tại có thể thay đổi khi có khách đặt mới. Bạn muốn chốt suất nào để mình lập phiếu đặt vé nhé?`,
    cards: [],
    actions: [{ type: 'OPEN_BOOKING', label: 'Mở trang Đặt vé', params: slots.movie?.id ? { movieId: slots.movie.id } : {} }],
    quickReplies: showtimes.slice(0, 3).map((st) => `Đặt 2 vé ${st.movieTitle} suất ${st.time} ngày ${st.displayDate}`),
    sources: [{ knowledgeId: 'SHOWTIMES', label: 'Showtime DB' }],
    allowedTimes: showtimes.map((st) => st.time),
    allowedAmounts: showtimes.map((st) => st.basePrice),
    retrievalRows: bullets,
  };
};

export const quoteHandler = async ({ adapter, ctx, slots, catalog }) => {
  const filters = {};
  if (slots.movie?.id) filters.movieId = slots.movie.id;
  if (slots.cinema?.id) filters.cinemaId = slots.cinema.id;
  if (slots.date) filters.date = slots.date;
  const showtimes = await adapter.list('Showtime', filters, null, 5, ctx);

  if (showtimes.length === 0) {
    // If asking combo prices
    if (slots.combos?.length > 0 || !slots.movie) {
      return listHandler({ topic: 'COMBOS', catalog, slots, adapter, ctx });
    }
    const otherBookable = (catalog.movies || [])
      .filter(
        (m) =>
          m.status === MovieStatus.NOW_SHOWING &&
          m.hasUpcomingShowtimes === true &&
          m.id !== slots.movie?.id
      )
      .slice(0, 3);
    if (otherBookable.length === 0) {
      return buildNoShowtimesApologyReply({
        catalog,
        targetMovie: slots.movie,
        limit: 3,
        knowledgeId: 'TICKET_PRICE',
      });
    }
    return {
      answer: `Xin lỗi bạn, phim ${slots.movie.title} hiện chưa có suất chiếu sắp tới nên mình chưa tính được chi phí vé cụ thể cho bạn. Hẹn bạn quay lại vào ngày khác khi rạp mở suất cho phim này, hoặc bạn tham khảo giá và lịch chiếu của các phim khác đang mở bán bên dưới nhé:`,
      cards: [],
      actions: [{ type: 'OPEN_BOOKING', label: 'Xem lịch & giá vé', params: {} }],
      quickReplies: otherBookable.map((m) => `Giá vé phim ${m.title}`),
      sources: [{ knowledgeId: 'TICKET_PRICE', label: 'cinemaQuoteCalculator.js' }],
      returnDirectly: true,
    };
  }

  let chosen = showtimes[0];
  if (slots.timeRange?.exactTime) {
    const exact = showtimes.find((s) => s.time === slots.timeRange.exactTime);
    if (exact) chosen = exact;
  }

  const count = slots.ticketCount || 1;
  const comboDetails = (slots.combos || []).map((item) => {
    const comboDoc = (catalog.combos || []).find((c) => c.id === item.comboId);
    return {
      comboId: item.comboId,
      name: comboDoc?.name || item.name,
      unitPrice: comboDoc?.price || 0,
      quantity: item.quantity,
    };
  });
  const voucher = slots.voucherCode
    ? (catalog.vouchers || []).find((v) => v.code === slots.voucherCode)
    : null;

  const quote = calculateCinemaQuote({
    basePrice: chosen.basePrice,
    ticketCount: count,
    combos: comboDetails,
    voucher,
  });

  const answer = `Chi phí dự kiến cho buổi xem phim ${chosen.movieTitle} tại ${chosen.cinemaName} (suất ${chosen.time} ngày ${chosen.displayDate}) của bạn như sau:\n${quote.lines.map((l) => `• ${l}`).join('\n')}\nTổng cộng: ${formatVnd(quote.total)}.${quote.notes.length ? ` ${quote.notes.join(' ')}` : ''}\nBạn muốn mình lập phiếu xác nhận đặt vé luôn không?`;

  return {
    answer,
    cards: [],
    actions: [{ type: 'OPEN_BOOKING', label: 'Mở trang Đặt vé', params: { movieId: chosen.movieId } }],
    quickReplies: [`Đặt ${count} vé ${chosen.movieTitle} suất ${chosen.time} ngày ${chosen.displayDate}`],
    sources: [{ knowledgeId: 'TICKET_PRICE', label: 'cinemaQuoteCalculator.js' }],
    precomputedLines: [...quote.lines, `Tổng cộng: ${formatVnd(quote.total)}`],
    allowedTimes: [chosen.time],
    allowedAmounts: [chosen.basePrice, quote.ticketSubtotal, quote.comboSubtotal, quote.total],
  };
};

export const personalHandler = async ({ adapter, ctx }) => {
  const snapshot = await adapter.userSnapshot(ctx);
  const bookings = snapshot?.bookings || [];
  if (bookings.length === 0) {
    return {
      answer: 'Hiện tài khoản của bạn chưa có vé nào đã đặt. Hôm nay bạn có muốn mình gợi ý một bộ phim hay để mở hàng vé đầu tiên tại CINEMAX không?',
      cards: [],
      actions: [{ type: 'OPEN_MOVIES_LIST', label: 'Xem phim đang chiếu', params: {} }],
      quickReplies: ['Phim nào đang chiếu?', 'Hôm nay mình hơi buồn, gợi ý phim nhé'],
      sources: [{ knowledgeId: 'MY_TICKETS', label: 'bookingUser.service.js' }],
    };
  }
  const STATUS_VI = {
    CONFIRMED: 'Đã xác nhận',
    PENDING: 'Chờ thanh toán',
    CANCELLED: 'Đã hủy',
    EXPIRED: 'Hết hạn',
  };
  const bullets = bookings.slice(0, 5).map(
    (b) => `• ${b.movieTitle} — ${b.cinemaName} | ${b.showDate} ${b.showtime} | Ghế: ${(b.seatLabels || []).join(', ') || '—'} | ${STATUS_VI[b.status] || b.status} | ${formatVnd(b.totalAmount)}`
  );
  return {
    answer: `Đây là ${Math.min(5, bookings.length)} đơn đặt vé gần nhất của bạn:\n${bullets.join('\n')}\nBạn có thể bấm nút bên dưới để xem đầy đủ chi tiết tại Vé của tôi.`,
    cards: [],
    actions: [{ type: 'MY_TICKETS', label: 'Mở Vé của tôi', params: {} }],
    quickReplies: ['Đặt vé phim khác', 'Phim nào đang chiếu?'],
    sources: [{ knowledgeId: 'MY_TICKETS', label: 'bookingUser.service.js' }],
  };
};

export const hotMoviesHandler = async ({ adapter, ctx, catalog, limit = 5 }) => {
  const rankedResult = await adapter.getRankedNowShowingMovies(ctx);
  const allRanked = rankedResult?.movies || [];
  const movies = allRanked.slice(0, limit);
  const remaining = allRanked.slice(limit);

  if (movies.length === 0) {
    return buildNoShowtimesApologyReply({
      catalog,
      limit,
      knowledgeId: 'MOVIES_HOT',
    });
  }

  const bullets = movies.map((m, idx) => {
    const genres = m.genres?.join(', ') || 'Tổng hợp';
    return `• Top ${idx + 1}: ${m.title} — ${genres}, ${m.duration} phút (${m.ageRating || 'P'})`;
  });

  const extraOffer =
    remaining.length > 0
      ? `\nNgoài ra rạp vẫn còn ${remaining.length} bộ phim đang chiếu khác nữa nếu bạn muốn khám phá thêm.`
      : '';

  return {
    answer: `Dưới đây là Top ${movies.length} bộ phim đang hot và nổi bật nhất tại CINEMAX hiện nay:\n${bullets.join('\n')}${extraOffer}\nBạn đang ấn tượng với bộ phim nào nhất để mình kể thêm nội dung hoặc tra suất chiếu giúp bạn nhé?`,
    cards: movies.slice(0, 5).map((m, idx) => toMovieCard(m, `Top #${idx + 1} phim nổi bật tại CINEMAX`)),
    actions: [{ type: 'OPEN_MOVIES_LIST', label: 'Xem tất cả phim', params: {} }],
    quickReplies: [
      ...movies.slice(0, 2).map((m) => `Đặt vé phim ${m.title}`),
      ...(remaining.length > 0 ? ['Còn phim nào khác không?'] : ['Phim sắp chiếu có gì?']),
    ],
    sources: [{ knowledgeId: 'MOVIES_HOT', label: 'Danh mục phim nổi bật CINEMAX' }],
    precomputedLines: bullets,
    shownMovieIds: movies.map((m) => m.id),
    remainingMovieIds: remaining.map((m) => m.id),
    remainingStatus: MovieStatus.NOW_SHOWING,
    hasRemainingMoviesToOffer: remaining.length > 0,
    suggestedMovie: movies[0],
  };
};

export const fallbackHandler = ({ retriever, knowledgeRepository, query, topic, role, deterministicReply }) => {
  // Prefer concrete DB-grounded deterministic reply (e.g. mood recommendation / showtimes) over generic FAQ
  if (deterministicReply?.answer) {
    return {
      ...deterministicReply,
      responseType: 'GROUNDED_ANSWER',
      requiresHumanSupport: false,
      bookingDraft: null,
    };
  }

  // Tier 2: Approved FAQ match
  const faqMatch = retriever.findBestFaq({ query, topic, role, minScore: 0.5 });
  if (faqMatch) {
    return {
      answer: faqMatch.entry.answer,
      responseType: 'FAQ_FALLBACK',
      actions: faqMatch.entry.action ? [{ ...faqMatch.entry.action, label: faqMatch.entry.title || 'Xem thêm' }] : [],
      cards: [],
      quickReplies: knowledgeRepository.getSuggestions(role).slice(0, 3),
      sources: [{ knowledgeId: faqMatch.entry.id, label: faqMatch.entry.source || 'FAQ' }],
      requiresHumanSupport: false,
      bookingDraft: null,
    };
  }

  // Tier 3: Safe refusal / human support fallback
  const noInfo = knowledgeRepository.getSystemEntry('NO_INFO');
  return {
    answer: noInfo.answer,
    responseType: 'FALLBACK',
    actions: [{ type: 'CONTACT_SUPPORT', label: 'Gửi yêu cầu hỗ trợ', params: {} }],
    cards: [],
    quickReplies: knowledgeRepository.getSuggestions(role).slice(0, 3),
    sources: [{ knowledgeId: noInfo.id, label: noInfo.source || 'System fallback' }],
    requiresHumanSupport: true,
    bookingDraft: null,
  };
};
