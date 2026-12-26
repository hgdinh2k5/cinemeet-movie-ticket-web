import { MovieStatus } from '../../../constants/enums.js';
import { recommendMoviesByMoodAndFilters, toMovieCard } from '../../domain/cinemaRecommendRules.js';
import { calculateCinemaQuote } from '../../domain/cinemaQuoteCalculator.js';
import { formatDateDisplay } from '../nlu/dateResolver.js';
import { formatVnd, normalizeSimple } from '../nlu/textNormalizer.js';

export const listHandler = async ({ topic, catalog, slots, adapter, ctx }) => {
  if (topic === 'MOVIES_NOW' || topic === 'MOVIES_COMING') {
    const targetStatus = topic === 'MOVIES_COMING' ? MovieStatus.COMING_SOON : MovieStatus.NOW_SHOWING;
    const all = (catalog.movies || []).filter((m) => m.status === targetStatus);
    let filtered = all;

    if (slots?.genres?.length > 0 && targetStatus === MovieStatus.NOW_SHOWING) {
      const rec = recommendMoviesByMoodAndFilters(catalog.movies || [], slots);
      const movies = rec.candidates.map((c) => c.movie);
      const label = targetStatus === MovieStatus.COMING_SOON ? 'sắp chiếu' : 'đang chiếu';
      if (movies.length === 0) {
        const fallbackNow = all.slice(0, 3);
        const fbBullets = fallbackNow.map(
          (m) => `• ${m.title} — ${m.genres?.join(', ') || 'Tổng hợp'}, ${m.duration} phút (${m.ageRating || 'P'})`
        );
        return {
          answer:
            fallbackNow.length > 0
              ? `Hiện tại rạp chưa có phim ${label} thuộc thể loại này. Mình gợi ý vài bộ phim đang được yêu thích tại CINEMAX để bạn tham khảo thử nhé:\n${fbBullets.join('\n')}\nBạn muốn xem nội dung chi tiết hoặc lịch chiếu phim nào?`
              : `Hiện tại rạp chưa có phim ${label} thuộc thể loại này. Bạn muốn xem thử phim sắp ra rạp không?`,
          cards: fallbackNow.map((m) => toMovieCard(m)),
          actions: [{ type: 'OPEN_MOVIES_LIST', label: 'Xem tất cả phim', params: {} }],
          quickReplies: ['Phim nào đang chiếu?', 'Phim sắp chiếu'],
          sources: [{ knowledgeId: topic, label: 'Danh mục Movie DB' }],
          precomputedLines: fbBullets,
        };
      }
      const bullets = movies.map(
        (m) => `• ${m.title} — ${m.genres?.join(', ') || 'Tổng hợp'}, ${m.duration} phút (${m.ageRating || 'P'})`
      );
      const warn = rec.warnings.length > 0 ? `\n${rec.warnings[0]}` : '';
      return {
        answer: `Các phim ${label} phù hợp bạn đang tìm:\n${bullets.join('\n')}${warn}\nBạn muốn xem lịch chiếu phim nào?`,
        cards: rec.candidates.map((c) => toMovieCard(c.movie, c.reason)),
        actions: [{ type: 'OPEN_MOVIES_LIST', label: 'Xem tất cả phim', params: {} }],
        quickReplies: movies.slice(0, 3).map((m) => `Đặt vé phim ${m.title}`),
        sources: [{ knowledgeId: topic, label: 'Danh mục Movie DB' }],
        precomputedLines: bullets,
      };
    }

    const label = targetStatus === MovieStatus.COMING_SOON ? 'sắp chiếu' : 'đang chiếu';
    if (filtered.length === 0) {
      if (targetStatus === MovieStatus.NOW_SHOWING) {
        const soonMovies = (catalog.movies || [])
          .filter((m) => m.status === MovieStatus.COMING_SOON)
          .sort((a, b) => {
            const ta = a.releaseDate ? new Date(a.releaseDate).getTime() : Number.MAX_SAFE_INTEGER;
            const tb = b.releaseDate ? new Date(b.releaseDate).getTime() : Number.MAX_SAFE_INTEGER;
            return ta - tb;
          })
          .slice(0, 5);

        if (soonMovies.length > 0) {
          const bullets = soonMovies.map((m) => {
            const genres = m.genres?.join(', ') || 'Tổng hợp';
            const rel = m.releaseDate ? ` — dự kiến khởi chiếu ${formatDateDisplay(m.releaseDate)}` : '';
            return `• ${m.title} (${genres}, ${m.duration} phút, nhãn ${m.ageRating || 'P'})${rel}`;
          });
          return {
            answer: `Hiện tại CINEMAX chưa mở suất cho phim đang chiếu mới, nhưng có ${soonMovies.length} bộ phim sắp ra rạp rất đáng chờ đợi:\n${bullets.join('\n')}\nBạn muốn xem nội dung chi tiết hoặc lưu trước bộ phim nào vào danh sách yêu thích nhé?`,
            cards: soonMovies.map((m) => toMovieCard(m, 'Phim sắp khởi chiếu đáng mong chờ tại CINEMAX')),
            actions: [{ type: 'OPEN_MOVIES_LIST', label: 'Xem danh sách phim sắp chiếu', params: {} }],
            quickReplies: soonMovies.slice(0, 3).map((m) => `Thông tin phim ${m.title}`),
            sources: [{ knowledgeId: 'MOVIES_COMING', label: 'Danh mục Movie DB' }],
            precomputedLines: bullets,
          };
        }
      }
      return {
        answer: `Hiện tại hệ thống chưa cập nhật phim ${label} nào.`,
        cards: [],
        actions: [{ type: 'OPEN_MOVIES_LIST', label: 'Xem trang phim', params: {} }],
        quickReplies: ['Combo bắp nước có gì?', 'Hôm nay mình hơi buồn, gợi ý phim nhé'],
        sources: [{ knowledgeId: topic, label: 'Danh mục Movie DB' }],
      };
    }

    const sortedFiltered = [...filtered].sort((a, b) => {
      if (targetStatus === MovieStatus.COMING_SOON) {
        const ta = a.releaseDate ? new Date(a.releaseDate).getTime() : Number.MAX_SAFE_INTEGER;
        const tb = b.releaseDate ? new Date(b.releaseDate).getTime() : Number.MAX_SAFE_INTEGER;
        return ta - tb;
      }
      const relDiff = new Date(b.releaseDate || 0).getTime() - new Date(a.releaseDate || 0).getTime();
      if (relDiff !== 0) return relDiff;
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
    });

    const top = sortedFiltered.slice(0, 5);
    const remaining = sortedFiltered.slice(5);
    const bullets = top.map((m) =>
      targetStatus === MovieStatus.COMING_SOON
        ? `• ${m.title} — dự kiến khởi chiếu ${m.releaseDate ? formatDateDisplay(m.releaseDate) : 'đang cập nhật'} (${m.ageRating || 'P'})`
        : `• ${m.title} — ${m.genres?.join(', ') || 'Tổng hợp'}, ${m.duration} phút (${m.ageRating || 'P'})`
    );

    if (remaining.length > 0) {
      const answer =
        targetStatus === MovieStatus.COMING_SOON
          ? `Hiện tại có ${top.length} bộ phim sắp khởi chiếu gần nhất tại CINEMAX nên mình giới thiệu trước cho bạn nhé:\n${bullets.join('\n')}\nNgoài ra vẫn còn ${remaining.length} bộ phim sắp ra mắt khác nữa, bạn muốn mình liệt kê tiếp cho bạn xem không?`
          : `Hiện tại đang có ${top.length} bộ phim mới nhất tại CINEMAX nên mình đề xuất trước cho bạn nhé:\n${bullets.join('\n')}\nNgoài ra rạp vẫn còn ${remaining.length} bộ phim đang chiếu khác nữa. Nếu bạn muốn mình liệt kê tiếp cho bạn xem hoặc muốn gợi ý theo thể loại, tâm trạng yêu thích thì cứ bảo mình nhé!`;

      return {
        answer,
        cards: top.map((m) => toMovieCard(m)),
        actions: [{ type: 'OPEN_MOVIES_LIST', label: 'Xem tất cả phim', params: {} }],
        quickReplies: [
          `Xem hết ${remaining.length} phim còn lại`,
          ...(targetStatus === MovieStatus.NOW_SHOWING
            ? top.slice(0, 2).map((m) => `Đặt vé phim ${m.title}`)
            : ['Phim nào đang chiếu?']),
        ],
        sources: [{ knowledgeId: topic, label: 'Danh mục Movie DB' }],
        precomputedLines: bullets,
        remainingMovieIds: remaining.map((m) => m.id),
        remainingStatus: targetStatus,
        hasRemainingMoviesToOffer: true,
      };
    }

    return {
      answer: `Hiện tại CINEMAX đang có ${top.length} bộ phim ${label} để bạn lựa chọn:\n${bullets.join('\n')}\nBạn đang chú ý tới bộ phim nào hoặc muốn mình tư vấn theo gu riêng không?`,
      cards: top.map((m) => toMovieCard(m)),
      actions: [{ type: 'OPEN_MOVIES_LIST', label: 'Xem tất cả phim', params: {} }],
      quickReplies:
        targetStatus === MovieStatus.NOW_SHOWING
          ? top.slice(0, 3).map((m) => `Đặt vé phim ${m.title}`)
          : ['Phim nào đang chiếu?', 'Combo bắp nước có gì?'],
      sources: [{ knowledgeId: topic, label: 'Danh mục Movie DB' }],
      precomputedLines: bullets,
      remainingMovieIds: [],
      remainingStatus: targetStatus,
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
      const top = matched.slice(0, 5);
      const bullets = top.map((m) => {
        const statusTag = m.status === MovieStatus.COMING_SOON ? 'Sắp chiếu' : 'Đang chiếu';
        const extras = [
          m.director ? `Đạo diễn: ${m.director}` : null,
          m.cast ? `Diễn viên: ${m.cast}` : null,
          m.language ? m.language : null,
        ]
          .filter(Boolean)
          .join(' • ');
        return `• ${m.title} (${statusTag}) — ${m.genres?.join(', ') || 'Tổng hợp'}, ${m.duration} phút, nhãn ${m.ageRating || 'P'}${extras ? ` • ${extras}` : ''}`;
      });
      return {
        answer: `Mình gợi ý cho bạn ${matched.length === 1 ? 'bộ phim' : `${matched.length} bộ phim`} phù hợp với yêu cầu của bạn nhé:\n${bullets.join('\n')}\nBạn muốn xem chi tiết thêm hay đặt vé bộ nào?`,
        cards: top.map((m) => toMovieCard(m)),
        actions: [{ type: 'OPEN_MOVIES_LIST', label: 'Xem tất cả phim', params: {} }],
        quickReplies: top
          .filter((m) => m.status === MovieStatus.NOW_SHOWING)
          .slice(0, 3)
          .map((m) => `Đặt vé phim ${m.title}`),
        sources: [{ knowledgeId: 'MOVIE_DETAIL', label: 'Chi tiết Movie DB' }],
        precomputedLines: bullets,
        suggestedMovie: top[0],
      };
    }
  }

  if (!slots?.movie) return null;
  const movie = allMovies.find((m) => m.id === slots.movie.id);
  if (!movie) return null;

  const statusText =
    movie.status === MovieStatus.NOW_SHOWING
      ? 'Đang chiếu'
      : movie.status === MovieStatus.COMING_SOON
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
  const answer = `${movie.title} (${statusText}) — Thể loại: ${movie.genres?.join(', ') || 'Tổng hợp'}, thời lượng ${movie.duration} phút, nhãn tuổi ${movie.ageRating || 'P'}.${metaExtras.length ? `\n${metaExtras.join(' • ')}.` : ''}\n${summaryText}\nBạn muốn xem lịch chiếu hay đặt vé phim này không?`;

  return {
    answer,
    cards: [toMovieCard(movie)],
    actions: [
      { type: 'OPEN_MOVIE', label: 'Xem chi tiết phim', params: { entity: 'Movie', id: movie.id } },
      ...(movie.status === MovieStatus.NOW_SHOWING
        ? [{ type: 'OPEN_BOOKING', label: 'Đặt vé ngay', params: { movieId: movie.id } }]
        : []),
    ],
    quickReplies:
      movie.status === MovieStatus.NOW_SHOWING
        ? [`Đặt 2 vé phim ${movie.title}`, `Lịch chiếu phim ${movie.title} ngày mai`, 'Còn phim nào khác không?']
        : ['Phim nào đang chiếu?'],
    sources: [{ knowledgeId: 'MOVIE_DETAIL', label: 'Chi tiết Movie DB' }],
    precomputedLines: [answer],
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
    const nowShowing = allMovies.filter((m) => m.status === MovieStatus.NOW_SHOWING);
    for (const m of nowShowing.slice(0, 2)) chosenIds.add(m.id);
  }

  const compared = [...chosenIds]
    .map((id) => allMovies.find((m) => m.id === id))
    .filter(Boolean)
    .slice(0, 3);

  if (compared.length < 2) return null;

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
    quickReplies: compared.map((m) => `Đặt vé phim ${m.title}`),
    sources: [{ knowledgeId: 'MOVIE_DETAIL', label: 'So sánh Movie DB' }],
    precomputedLines: bullets,
  };
};

export const moreMoviesHandler = ({ catalog, slots, previousSlots }) => {
  const allMovies = catalog.movies || [];
  const nowShowing = allMovies.filter((m) => m.status === MovieStatus.NOW_SHOWING);
  const comingSoon = allMovies.filter((m) => m.status === MovieStatus.COMING_SOON);
  const excludeIds = new Set(
    (slots?.excludeMovieIds || previousSlots?.shownMovieIds || []).map(String)
  );
  const prevGenres =
    slots?.genres?.length > 0
      ? slots.genres
      : slots?.previousGenres || previousSlots?.lastGenres || [];

  const unseenNow = nowShowing.filter((m) => !excludeIds.has(String(m.id)));

  // Step A: Try unseen NOW_SHOWING movies matching previous genre/mood
  if (prevGenres.length > 0 && unseenNow.length > 0) {
    const targetSet = new Set(prevGenres.map((g) => normalizeSimple(g)));
    const sameGenreUnseen = unseenNow.filter((m) =>
      (m.genres || []).some((g) => targetSet.has(normalizeSimple(g)))
    );
    if (sameGenreUnseen.length > 0) {
      const top = sameGenreUnseen.slice(0, 4);
      const bullets = top.map(
        (m) => `• ${m.title} — ${m.genres?.join(', ') || 'Tổng hợp'}, ${m.duration} phút (nhãn ${m.ageRating || 'P'})`
      );
      return {
        answer: `Ngoài các phim vừa rồi, ở thể loại ${prevGenres.join(', ')} CINEMAX vẫn còn:\n${bullets.join('\n')}\nBạn thấy ưng bộ nào hơn không?`,
        cards: top.map((m) => toMovieCard(m, `Gợi ý thêm thuộc thể loại ${prevGenres.join(', ')}`)),
        actions: [{ type: 'OPEN_MOVIES_LIST', label: 'Xem tất cả phim', params: {} }],
        quickReplies: [...top.slice(0, 2).map((m) => `Đặt vé phim ${m.title}`), 'Còn phim nào khác không?'],
        sources: [{ knowledgeId: 'MOVIES_MORE', label: 'Danh mục Movie DB' }],
        precomputedLines: bullets,
        suggestedMovie: top[0],
        resetShown: false,
      };
    }

    // Step B: All movies in the previous genre were already shown -> offer other genres warmly
    const topOther = unseenNow.slice(0, 4);
    const bullets = topOther.map(
      (m) => `• ${m.title} — ${m.genres?.join(', ') || 'Tổng hợp'}, ${m.duration} phút (nhãn ${m.ageRating || 'P'})`
    );
    return {
      answer: `Ở thể loại ${prevGenres.join(', ')} hiện rạp chỉ đang chiếu những phim mình vừa gợi ý ở trên thôi. Nếu muốn đổi gió sang màu sắc khác, bạn có thể tham khảo thêm các phim đang chiếu này nhé:\n${bullets.join('\n')}\nBạn thích thử hướng nào để mình kể thêm về phim đó?`,
      cards: topOther.map((m) => toMovieCard(m, `Đổi gió với thể loại ${m.genres?.join(', ') || 'khác'}`)),
      actions: [{ type: 'OPEN_MOVIES_LIST', label: 'Xem tất cả phim', params: {} }],
      quickReplies: [...topOther.slice(0, 2).map((m) => `Đặt vé phim ${m.title}`), 'Phim sắp chiếu có gì?'],
      sources: [{ knowledgeId: 'MOVIES_MORE', label: 'Danh mục Movie DB' }],
      precomputedLines: bullets,
      suggestedMovie: topOther[0],
      resetShown: false,
    };
  }

  // Step A/B without genre context: show unseen NOW_SHOWING movies
  if (unseenNow.length > 0) {
    const top = unseenNow.slice(0, 4);
    const bullets = top.map(
      (m) => `• ${m.title} — ${m.genres?.join(', ') || 'Tổng hợp'}, ${m.duration} phút (nhãn ${m.ageRating || 'P'})`
    );
    return {
      answer: `Ngoài các phim mình vừa nhắc tới, CINEMAX còn đang chiếu những lựa chọn khá thú vị này:\n${bullets.join('\n')}\nBạn muốn nghe tóm tắt hoặc xem lịch chiếu bộ nào nhé?`,
      cards: top.map((m) => toMovieCard(m, 'Lựa chọn khác đang chiếu tại CINEMAX')),
      actions: [{ type: 'OPEN_MOVIES_LIST', label: 'Xem tất cả phim', params: {} }],
      quickReplies: [...top.slice(0, 2).map((m) => `Đặt vé phim ${m.title}`), 'Phim sắp chiếu có gì?'],
      sources: [{ knowledgeId: 'MOVIES_MORE', label: 'Danh mục Movie DB' }],
      precomputedLines: bullets,
      suggestedMovie: top[0],
      resetShown: false,
    };
  }

  // Step C: User has already seen ALL NOW_SHOWING movies -> offer COMING_SOON movies
  if (comingSoon.length > 0) {
    const topSoon = comingSoon.slice(0, 4);
    const bullets = topSoon.map(
      (m) =>
        `• ${m.title} — dự kiến khởi chiếu ${m.releaseDate ? formatDateDisplay(m.releaseDate) : 'đang cập nhật'} (${m.ageRating || 'P'})`
    );
    return {
      answer: `Đó là tất cả ${nowShowing.length} bộ phim đang chiếu tại CINEMAX hiện tại rồi ạ! Nếu muốn tham khảo trước cho những buổi đi xem sắp tới, bạn có thể ngó qua loạt phim sắp ra rạp:\n${bullets.join('\n')}\nHoặc bạn có muốn mình xem lại lịch chiếu của một phim đang chiếu ở trên không?`,
      cards: topSoon.map((m) => toMovieCard(m, 'Phim sắp ra rạp tại CINEMAX')),
      actions: [{ type: 'OPEN_MOVIES_LIST', label: 'Xem tất cả phim', params: {} }],
      quickReplies: ['Phim nào hot nhất hiện nay?', 'Combo bắp nước có gì?'],
      sources: [{ knowledgeId: 'MOVIES_MORE', label: 'Danh mục Movie DB' }],
      precomputedLines: bullets,
      resetShown: true,
    };
  }

  return {
    answer: `Hiện CINEMAX đang chiếu trọn bộ ${nowShowing.length} phim mình đã gửi ở trên rồi ạ. Bạn muốn xem suất chiếu hoặc đặt vé phim nào để mình hỗ trợ luôn nhé?`,
    cards: nowShowing.slice(0, 3).map((m) => toMovieCard(m)),
    actions: [{ type: 'OPEN_MOVIES_LIST', label: 'Xem tất cả phim', params: {} }],
    quickReplies: nowShowing.slice(0, 3).map((m) => `Đặt vé phim ${m.title}`),
    sources: [{ knowledgeId: 'MOVIES_MORE', label: 'Danh mục Movie DB' }],
    resetShown: true,
  };
};

export const listRemainingMoviesHandler = ({ catalog, previousSlots }) => {
  const allMovies = catalog.movies || [];
  const targetStatus = previousSlots?.remainingStatus || MovieStatus.NOW_SHOWING;
  const remainingIds = new Set((previousSlots?.remainingMovieIds || []).map(String));
  const shownIds = new Set((previousSlots?.shownMovieIds || []).map(String));

  let remainingMovies = [];
  if (remainingIds.size > 0) {
    remainingMovies = allMovies.filter((m) => remainingIds.has(String(m.id)));
  } else {
    remainingMovies = allMovies
      .filter((m) => m.status === targetStatus)
      .filter((m) => !shownIds.has(String(m.id)));
  }

  if (remainingMovies.length === 0) {
    return moreMoviesHandler({ catalog, slots: {}, previousSlots });
  }

  const bullets = remainingMovies.map((m) =>
    targetStatus === MovieStatus.COMING_SOON
      ? `• ${m.title} — dự kiến khởi chiếu ${m.releaseDate ? formatDateDisplay(m.releaseDate) : 'đang cập nhật'} (${m.ageRating || 'P'})`
      : `• ${m.title} — ${m.genres?.join(', ') || 'Tổng hợp'}, ${m.duration} phút (${m.ageRating || 'P'})`
  );

  const statusLabel = targetStatus === MovieStatus.COMING_SOON ? 'sắp chiếu' : 'đang chiếu';
  return {
    answer: `Mình gửi tiếp toàn bộ ${remainingMovies.length} bộ phim ${statusLabel} còn lại để bạn thoải mái lựa chọn nhé:\n${bullets.join('\n')}\nBạn ưng ý bộ phim nào hoặc muốn mình tư vấn kỹ hơn về nội dung, suất chiếu của phim nào không?`,
    cards: remainingMovies.slice(0, 6).map((m) => toMovieCard(m)),
    actions: [{ type: 'OPEN_MOVIES_LIST', label: 'Xem tất cả phim', params: {} }],
    quickReplies:
      targetStatus === MovieStatus.NOW_SHOWING
        ? remainingMovies.slice(0, 3).map((m) => `Đặt vé phim ${m.title}`)
        : ['Phim nào đang chiếu?'],
    sources: [{ knowledgeId: 'MOVIES_LIST_REMAINING', label: 'Danh mục Movie DB' }],
    precomputedLines: bullets,
    clearRemainingOffer: true,
    returnDirectly: true,
  };
};

export const recommendHandler = ({ catalog, slots }) => {
  const rec = recommendMoviesByMoodAndFilters(catalog.movies || [], slots);
  if (rec.candidates.length === 0) {
    const isChildContext =
      (typeof slots.childAge === 'number' && slots.childAge < 13) ||
      slots.mood?.key === 'gia_dinh_tre_em';

    let soonCandidates = (catalog.movies || []).filter((m) => m.status === MovieStatus.COMING_SOON);
    if (isChildContext) {
      soonCandidates = soonCandidates.filter((m) => ['P', 'K'].includes((m.ageRating || '').toUpperCase()));
    }
    soonCandidates.sort((a, b) => {
      const ta = a.releaseDate ? new Date(a.releaseDate).getTime() : Number.MAX_SAFE_INTEGER;
      const tb = b.releaseDate ? new Date(b.releaseDate).getTime() : Number.MAX_SAFE_INTEGER;
      return ta - tb;
    });
    const topSoon = soonCandidates.slice(0, 3);

    if (topSoon.length > 0) {
      const soonBullets = topSoon.map((m) => {
        const rel = m.releaseDate ? `, khởi chiếu ${formatDateDisplay(m.releaseDate)}` : '';
        return `• ${m.title} — ${m.genres?.join(', ') || 'Tổng hợp'}, ${m.duration} phút (${m.ageRating || 'P'})${rel}`;
      });
      const guardNote = isChildContext
        ? '\nLưu ý: Phim nhãn K cần có cha mẹ hoặc người giám hộ đi cùng các bé dưới 13 tuổi nhé.'
        : '';
      return {
        answer: `Hiện tại rạp chưa có phim đang chiếu nào thật sự phù hợp với lựa chọn này, nhưng sắp tới có mấy bộ phim rất đáng chờ đợi nè:\n${soonBullets.join('\n')}${guardNote}\nBạn muốn xem trước nội dung chi tiết hoặc tham khảo các phim đang chiếu khác không?`,
        cards: topSoon.map((m) => toMovieCard(m, 'Phim sắp khởi chiếu phù hợp để đón xem')),
        actions: [{ type: 'OPEN_MOVIES_LIST', label: 'Xem danh sách phim', params: {} }],
        quickReplies: [...topSoon.slice(0, 2).map((m) => `Thông tin phim ${m.title}`), 'Phim nào đang chiếu?'],
        sources: [{ knowledgeId: 'MOOD_RECOMMEND', label: 'cinemaRecommendRules.js' }],
        precomputedLines: soonBullets,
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
    suggestedMovie: firstMovie,
  };
};

export const availabilityHandler = async ({ adapter, ctx, slots }) => {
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
      return {
        answer: 'Hiện chưa tìm thấy suất chiếu sắp tới nào phù hợp yêu cầu của bạn. Bạn muốn xem phim đang chiếu khác không?',
        cards: [],
        actions: [{ type: 'OPEN_BOOKING', label: 'Mở trang Đặt vé', params: {} }],
        quickReplies: ['Phim nào đang chiếu?', 'Hôm nay mình hơi buồn, gợi ý phim nhé'],
        sources: [{ knowledgeId: 'SHOWTIMES', label: 'Showtime DB' }],
        allowedTimes: [],
        allowedAmounts: [],
      };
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
    const otherNow = (catalog.movies || [])
      .filter((m) => m.status === MovieStatus.NOW_SHOWING && m.id !== slots.movie?.id)
      .slice(0, 3);
    return {
      answer: 'Bộ phim này hiện chưa có suất chiếu sắp tới nên mình chưa tính được chi phí vé cụ thể cho bạn. Bạn có muốn tham khảo giá và lịch chiếu của các phim khác đang mở bán không?',
      cards: [],
      actions: [{ type: 'OPEN_BOOKING', label: 'Xem lịch & giá vé', params: {} }],
      quickReplies:
        otherNow.length > 0
          ? otherNow.map((m) => `Giá vé phim ${m.title}`)
          : ['Phim nào đang chiếu?'],
      sources: [{ knowledgeId: 'TICKET_PRICE', label: 'cinemaQuoteCalculator.js' }],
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
  const result = await adapter.getTopHotMovies(limit, ctx);
  const movies = result?.movies || [];

  if (movies.length === 0) {
    const comingSoonRaw = Array.isArray(catalog?.movies)
      ? catalog.movies.filter((m) => m.status === MovieStatus.COMING_SOON)
      : await adapter.list('Movie', { status: MovieStatus.COMING_SOON }, null, 20, ctx);

    const topSoon = [...comingSoonRaw]
      .sort((a, b) => {
        const ta = a.releaseDate ? new Date(a.releaseDate).getTime() : Number.MAX_SAFE_INTEGER;
        const tb = b.releaseDate ? new Date(b.releaseDate).getTime() : Number.MAX_SAFE_INTEGER;
        return ta - tb;
      })
      .slice(0, limit);

    if (topSoon.length > 0) {
      const bullets = topSoon.map((m, idx) => {
        const genres = m.genres?.join(', ') || 'Tổng hợp';
        const rel = m.releaseDate ? ` — khởi chiếu ${formatDateDisplay(m.releaseDate)}` : '';
        return `• Top ${idx + 1}: ${m.title} — ${genres}, ${m.duration} phút (${m.ageRating || 'P'})${rel}`;
      });
      return {
        answer: `Hiện rạp chưa mở chiếu phim nào, nhưng mình gợi ý ngay Top ${topSoon.length} bộ phim sắp ra rạp đáng mong chờ nhất tại CINEMAX:\n${bullets.join('\n')}\nBạn muốn xem trước nội dung chi tiết hoặc lưu bộ phim nào vào danh sách yêu thích để đón ngày công chiếu nhé?`,
        cards: topSoon.map((m) => toMovieCard(m, 'Phim sắp khởi chiếu đáng mong chờ tại CINEMAX')),
        actions: [{ type: 'OPEN_MOVIES_LIST', label: 'Xem danh sách phim sắp chiếu', params: {} }],
        quickReplies: topSoon.slice(0, 3).map((m) => `Thông tin phim ${m.title}`),
        sources: [{ knowledgeId: 'MOVIES_COMING', label: 'Danh mục phim sắp chiếu CINEMAX' }],
        precomputedLines: bullets,
        suggestedMovie: topSoon[0],
      };
    }

    return {
      answer: 'Hiện tại CINEMAX đang cập nhật lịch phim mới. Trong lúc chờ, bạn muốn mình giới thiệu combo bắp nước hoặc tính năng CineMeet tìm bạn xem phim không?',
      cards: [],
      actions: [{ type: 'OPEN_MOVIES_LIST', label: 'Xem trang phim', params: {} }],
      quickReplies: ['Combo bắp nước có gì?', 'Tính năng CineMeet là gì?'],
      sources: [{ knowledgeId: 'MOVIES_HOT', label: 'Danh mục phim nổi bật CINEMAX' }],
    };
  }

  const bullets = movies.map((m, idx) => {
    const genres = m.genres?.join(', ') || 'Tổng hợp';
    return `• Top ${idx + 1}: ${m.title} — ${genres}, ${m.duration} phút (${m.ageRating || 'P'})`;
  });

  return {
    answer: `Dưới đây là Top ${movies.length} bộ phim đang hot và nổi bật nhất tại CINEMAX hiện nay:\n${bullets.join('\n')}\nBạn đang ấn tượng với bộ phim nào nhất để mình kể thêm nội dung hoặc tra suất chiếu giúp bạn nhé?`,
    cards: movies.slice(0, 5).map((m, idx) => toMovieCard(m, `Top #${idx + 1} phim nổi bật tại CINEMAX`)),
    actions: [{ type: 'OPEN_MOVIES_LIST', label: 'Xem tất cả phim', params: {} }],
    quickReplies: movies.slice(0, 3).map((m) => `Đặt vé phim ${m.title}`),
    sources: [{ knowledgeId: 'MOVIES_HOT', label: 'Danh mục phim nổi bật CINEMAX' }],
    precomputedLines: bullets,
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
