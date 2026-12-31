import { MovieStatus } from '../../constants/enums.js';
import { formatDateDisplay } from '../core/nlu/dateResolver.js';
import { fuzzyFind } from '../core/nlu/fuzzyMatcher.js';
import { containsPhrase, normalizeSimple } from '../core/nlu/textNormalizer.js';
import { pickOrValidateSeats } from './seatAutoPicker.js';

const pad2 = (n) => String(n).padStart(2, '0');

const timeToMinutes = (hhmm) => {
  if (!hhmm || !/^\d{1,2}:\d{2}$/.test(hhmm)) return null;
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

const buildShowtimeQuickReplies = (showtimes, { includeCinema = false, max = 4 } = {}) => {
  const slice = showtimes.slice(0, max);
  const keyCounts = new Map();
  for (const st of slice) {
    const key = `${st.date}|${st.time}|${includeCinema ? st.cinemaId : ''}`;
    keyCounts.set(key, (keyCounts.get(key) || 0) + 1);
  }
  const seen = new Set();
  const replies = [];
  for (const st of slice) {
    const key = `${st.date}|${st.time}|${includeCinema ? st.cinemaId : ''}`;
    const hasDup = (keyCounts.get(key) || 0) > 1;
    const base = `Đặt suất ${st.time} ngày ${st.displayDate}${includeCinema ? ` tại ${st.cinemaName}` : ''}`;
    const label = hasDup && st.roomName ? `${base} (${st.roomName})` : base;
    if (!seen.has(label)) {
      seen.add(label);
      replies.push(label);
    }
  }
  return replies;
};

export const resolveBookingParameters = async ({
  adapter,
  ctx,
  params = {},
  catalog = null,
}) => {
  const loadedCatalog = catalog || (await adapter.getCatalog(ctx));
  const movies = loadedCatalog.movies || [];
  const cinemas = loadedCatalog.cinemas || [];
  const activeCombos = loadedCatalog.combos || [];
  const bookableMovies = movies.filter(
    (m) => m.status === MovieStatus.NOW_SHOWING && m.hasUpcomingShowtimes === true
  );
  const comingSoonMovies = movies
    .filter((m) => m.status === MovieStatus.COMING_SOON)
    .sort((a, b) => {
      const ta = a.releaseDate ? new Date(a.releaseDate).getTime() : Number.MAX_SAFE_INTEGER;
      const tb = b.releaseDate ? new Date(b.releaseDate).getTime() : Number.MAX_SAFE_INTEGER;
      return ta - tb;
    });
  const nonBookingQuickReplies =
    comingSoonMovies.length > 0
      ? ['Phim sắp chiếu có gì?', 'Combo bắp nước có gì?']
      : ['Combo bắp nước có gì?', 'Có những rạp nào đang mở?'];

  // 1. Resolve Movie A
  let selectedMovie = null;
  if (params.movieId) {
    selectedMovie = movies.find((m) => m.id === String(params.movieId)) || null;
  }
  if (!selectedMovie && params.movieQuery) {
    const matches = fuzzyFind(
      params.movieQuery,
      movies,
      (m) => {
        const aliases = [m.title, m.englishTitle].filter(Boolean);
        if (m.title?.includes(':')) aliases.push(m.title.split(':')[0].trim());
        return aliases;
      },
      { limit: 3, minScore: 0.65 }
    );
    if (matches.length === 0) {
      if (bookableMovies.length === 0) {
        return {
          status: 'MOVIE_NOT_FOUND',
          message: `Xin lỗi bạn, hiện CINEMAX chưa có phim "${params.movieQuery}" và toàn bộ các phim khác cũng tạm thời chưa có suất chiếu sắp tới nào đang mở bán. Rạp đang cập nhật lịch chiếu mới — hẹn bạn quay lại vào ngày khác để chọn phim và đặt vé nhé!`,
          quickReplies: nonBookingQuickReplies,
        };
      }
      return {
        status: 'MOVIE_NOT_FOUND',
        message: `Hiện CINEMAX chưa có phim "${params.movieQuery}" đang chiếu. Bạn muốn chọn phim nào dưới đây ạ?`,
        quickReplies: bookableMovies
          .slice(0, 4)
          .map((m) => `Đặt vé phim ${m.title}`),
      };
    }
    if (matches.length >= 2 && matches[0].score < 0.9 && matches[0].score - matches[1].score < 0.08) {
      return {
        status: 'AMBIGUOUS_MOVIE',
        message: 'Có vài bộ phim tên khá giống nhau, bạn muốn đặt vé bộ phim nào dưới đây ạ?',
        quickReplies: matches.map((m) => `Đặt vé phim ${m.item.title}`),
      };
    }
    selectedMovie = matches[0].item;
  }

  if (!selectedMovie) {
    if (bookableMovies.length === 0) {
      return {
        status: 'NO_BOOKABLE_MOVIES',
        message:
          'Xin lỗi bạn rất nhiều, hiện tại toàn bộ các phim tại CINEMAX tạm thời đều chưa có suất chiếu sắp tới nào đang mở bán. Rạp đang cập nhật lịch chiếu mới — hẹn bạn quay lại vào ngày mai hoặc dịp gần nhất để chọn phim và đặt vé nhé!',
        quickReplies: nonBookingQuickReplies,
      };
    }
    return {
      status: 'MISSING_MOVIE',
      message: 'Bạn muốn đặt vé xem phim nào ạ?',
      quickReplies: bookableMovies.slice(0, 4).map((m) => `Đặt vé phim ${m.title}`),
    };
  }

  if (selectedMovie.status !== MovieStatus.NOW_SHOWING) {
    if (bookableMovies.length === 0) {
      return {
        status: 'MOVIE_NOT_NOW_SHOWING',
        movie: selectedMovie,
        message:
          selectedMovie.status === MovieStatus.COMING_SOON
            ? `Xin lỗi bạn, phim ${selectedMovie.title} hiện đang ở trạng thái Sắp chiếu${selectedMovie.releaseDate ? ` (khởi chiếu ${formatDateDisplay(selectedMovie.releaseDate)})` : ''} nên chưa mở bán suất chiếu, và hiện các phim khác tại CINEMAX cũng tạm thời chưa có suất chiếu sắp tới nào. Hẹn bạn quay lại${selectedMovie.releaseDate ? ` vào ngày ${formatDateDisplay(selectedMovie.releaseDate)}` : ' vào ngày khác'} để xem phim ${selectedMovie.title} nhé!`
            : `Xin lỗi bạn, phim ${selectedMovie.title} hiện đã ngừng chiếu, và hiện các phim khác tại CINEMAX cũng tạm thời chưa có suất chiếu sắp tới nào đang mở bán. Hẹn bạn quay lại vào ngày khác khi rạp cập nhật lịch chiếu mới nhé!`,
        quickReplies: nonBookingQuickReplies,
      };
    }
    return {
      status: 'MOVIE_NOT_NOW_SHOWING',
      movie: selectedMovie,
      message:
        selectedMovie.status === MovieStatus.COMING_SOON
          ? `Phim ${selectedMovie.title} hiện đang ở trạng thái Sắp chiếu${selectedMovie.releaseDate ? ` (khởi chiếu ${formatDateDisplay(selectedMovie.releaseDate)})` : ''} nên chưa mở bán suất chiếu. Bạn muốn xem phim đang chiếu nào khác không?`
          : `Phim ${selectedMovie.title} hiện đã ngừng chiếu. Bạn muốn chọn phim đang chiếu nào khác ạ?`,
      quickReplies: bookableMovies.slice(0, 3).map((m) => `Đặt vé phim ${m.title}`),
    };
  }

  // 2. Fetch all upcoming showtimes for this movie
  const allMovieShowtimes = await adapter.list(
    'Showtime',
    { movieId: selectedMovie.id },
    null,
    30,
    ctx
  );

  if (allMovieShowtimes.length === 0) {
    const otherBookable = bookableMovies.filter((m) => m.id !== selectedMovie.id);
    if (otherBookable.length > 0) {
      return {
        status: 'NO_SHOWTIMES',
        movie: selectedMovie,
        message: `Xin lỗi bạn, hiện phim ${selectedMovie.title} tạm thời chưa có suất chiếu sắp tới nào đang mở bán. Hẹn bạn quay lại vào ngày khác khi rạp mở thêm suất để xem phim ${selectedMovie.title}, hoặc bạn có thể tham khảo các phim khác hiện đang có lịch chiếu bên dưới nhé:`,
        quickReplies: otherBookable.slice(0, 3).map((m) => `Đặt vé phim ${m.title}`),
      };
    }
    const soonHint = comingSoonMovies[0]?.releaseDate
      ? ` Sắp tới rạp có phim mới khởi chiếu từ ngày ${formatDateDisplay(comingSoonMovies[0].releaseDate)} — bạn có thể xem trước danh sách phim sắp chiếu nhé.`
      : '';
    return {
      status: 'NO_SHOWTIMES',
      movie: selectedMovie,
      message: `Xin lỗi bạn rất nhiều, hiện tại phim ${selectedMovie.title} cũng như toàn bộ các phim khác tại CINEMAX tạm thời đều chưa có suất chiếu sắp tới nào đang mở bán. Rạp đang cập nhật lịch chiếu mới — hẹn bạn quay lại vào ngày khác để xem phim ${selectedMovie.title} nhé!${soonHint}`,
      quickReplies: nonBookingQuickReplies,
    };
  }

  // 3. Resolve Cinema B
  let selectedCinema = null;
  if (params.cinemaId) {
    selectedCinema = cinemas.find((c) => c.id === String(params.cinemaId)) || null;
  }
  if (!selectedCinema && params.cinemaQuery) {
    const matches = fuzzyFind(
      params.cinemaQuery,
      cinemas,
      (c) => [c.name, c.area, c.city, c.address].filter(Boolean),
      { limit: 3, minScore: 0.65 }
    );
    if (matches.length === 0) {
      const availableCinemaNames = [...new Set(allMovieShowtimes.map((s) => s.cinemaName))];
      return {
        status: 'CINEMA_NOT_FOUND',
        movie: selectedMovie,
        message: `Mình chưa tìm thấy rạp "${params.cinemaQuery}". Phim ${selectedMovie.title} hiện có suất tại các rạp sau, bạn chọn giúp mình nhé:`,
        quickReplies: availableCinemaNames.slice(0, 4).map((name) => `Đặt vé phim ${selectedMovie.title} tại ${name}`),
      };
    }
    if (matches.length >= 2 && matches[0].score < 0.9 && matches[0].score - matches[1].score < 0.08) {
      return {
        status: 'AMBIGUOUS_CINEMA',
        movie: selectedMovie,
        message: 'Bạn muốn đặt tại rạp nào dưới đây ạ?',
        quickReplies: matches.map((m) => `Đặt vé phim ${selectedMovie.title} tại ${m.item.name}`),
      };
    }
    selectedCinema = matches[0].item;
  }

  if (!selectedCinema) {
    const cinemaMap = new Map();
    for (const st of allMovieShowtimes) {
      if (!cinemaMap.has(st.cinemaId)) cinemaMap.set(st.cinemaId, st.cinemaName);
    }
    const cinemaNames = [...cinemaMap.values()];
    if (cinemaNames.length === 1) {
      selectedCinema = cinemas.find((c) => c.id === [...cinemaMap.keys()][0]) || {
        id: [...cinemaMap.keys()][0],
        name: cinemaNames[0],
      };
    } else {
      return {
        status: 'MISSING_CINEMA',
        movie: selectedMovie,
        message: `Bạn muốn xem phim ${selectedMovie.title} tại rạp nào ạ?`,
        quickReplies: cinemaNames.slice(0, 4).map((name) => `Tại ${name}`),
      };
    }
  }

  // Filter showtimes by selected movie + cinema
  const cinemaShowtimes = allMovieShowtimes.filter((st) => st.cinemaId === selectedCinema.id);
  if (cinemaShowtimes.length === 0) {
    const otherCinemas = [...new Set(allMovieShowtimes.map((s) => s.cinemaName))];
    return {
      status: 'NO_SHOWTIME_AT_CINEMA',
      movie: selectedMovie,
      cinema: selectedCinema,
      message: `Hiện phim ${selectedMovie.title} chưa có suất chiếu sắp tới tại ${selectedCinema.name}. Bạn muốn đổi sang rạp ${otherCinemas.join(', ')} không?`,
      quickReplies: buildShowtimeQuickReplies(allMovieShowtimes, { includeCinema: true, max: 3 }),
    };
  }

  // 4. Filter by Date & Time slot C
  let dateFiltered = cinemaShowtimes;
  if (params.date) {
    const exactDate = cinemaShowtimes.filter((st) => st.date === params.date);
    if (exactDate.length === 0) {
      return {
        status: 'NO_SHOWTIME_ON_DATE',
        movie: selectedMovie,
        cinema: selectedCinema,
        message: `Ngày ${formatDateDisplay(params.date)} hiện chưa có suất chiếu phim ${selectedMovie.title} tại ${selectedCinema.name}. Bạn chọn giúp mình một suất gần nhất bên dưới nhé:`,
        quickReplies: buildShowtimeQuickReplies(cinemaShowtimes, { includeCinema: true, max: 4 }),
      };
    }
    dateFiltered = exactDate;
  }

  let selectedShowtime = null;
  const exactTime = params.timeRange?.exactTime || params.time || null;
  const isAmbiguousHour = Boolean(params.timeRange?.isAmbiguousHour && params.timeRange?.rawHour);

  if (exactTime) {
    const candidateTimes = [exactTime];
    if (isAmbiguousHour) {
      const altHour = (params.timeRange.rawHour.hour + 12) % 24;
      candidateTimes.push(`${pad2(altHour)}:${pad2(params.timeRange.rawHour.minute)}`);
    }

    const exactMatches = dateFiltered.filter((st) => {
      const stMin = timeToMinutes(st.time);
      return candidateTimes.some((ct) => {
        const ctMin = timeToMinutes(ct);
        return ctMin !== null && stMin !== null && stMin === ctMin;
      });
    });

    let matching = exactMatches.length > 0
      ? exactMatches
      : dateFiltered.filter((st) => {
          const stMin = timeToMinutes(st.time);
          return candidateTimes.some((ct) => {
            const ctMin = timeToMinutes(ct);
            return ctMin !== null && stMin !== null && Math.abs(stMin - ctMin) <= 15;
          });
        });

    if (matching.length > 1 && params.rawText) {
      const normRaw = normalizeSimple(params.rawText);
      const roomMatched = matching.filter((st) => st.roomName && containsPhrase(normRaw, st.roomName));
      if (roomMatched.length > 0) {
        matching = roomMatched;
      }
    }

    if (matching.length === 1) {
      selectedShowtime = matching[0];
    } else if (matching.length > 1) {
      const distinctTimeKeys = [...new Set(matching.map((st) => `${st.date}|${st.time}`))];
      if (distinctTimeKeys.length > 1) {
        const timeLabels = [...new Set(matching.map((st) => st.time))].join(', ');
        return {
          status: 'AMBIGUOUS_SHOWTIME',
          movie: selectedMovie,
          cinema: selectedCinema,
          message: isAmbiguousHour
            ? `Phim ${selectedMovie.title} tại ${selectedCinema.name} có cả suất ${timeLabels} (định dạng 24h), bạn muốn chốt suất nào ạ?`
            : `Phim ${selectedMovie.title} tại ${selectedCinema.name} có các suất gần giờ bạn chọn (${timeLabels}), bạn chốt suất nào ạ?`,
          quickReplies: buildShowtimeQuickReplies(matching),
        };
      }
      const distinctRooms = [...new Set(matching.map((st) => st.roomName).filter(Boolean))];
      if (distinctRooms.length > 1) {
        return {
          status: 'AMBIGUOUS_SHOWTIME',
          movie: selectedMovie,
          cinema: selectedCinema,
          message: `Suất ${matching[0].time} ngày ${matching[0].displayDate} phim ${selectedMovie.title} tại ${selectedCinema.name} có nhiều phòng chiếu (${distinctRooms.slice(0, 4).join(', ')}). Bạn muốn chọn phòng nào ạ?`,
          quickReplies: buildShowtimeQuickReplies(matching),
        };
      }
      selectedShowtime = [...matching].sort(
        (a, b) => (Number(b.availableSeats) || 0) - (Number(a.availableSeats) || 0)
      )[0];
    } else {
      return {
        status: 'SHOWTIME_NOT_FOUND',
        movie: selectedMovie,
        cinema: selectedCinema,
        message: `Chưa có suất chiếu lúc ${exactTime} cho phim ${selectedMovie.title} tại ${selectedCinema.name}. Các suất đang mở gần nhất gồm:`,
        quickReplies: buildShowtimeQuickReplies(dateFiltered),
      };
    }
  } else if (params.timeRange?.fromTime || params.timeRange?.toTime) {
    const from = params.timeRange.fromTime || '00:00';
    const to = params.timeRange.toTime || '23:59';
    const ranged = dateFiltered.filter((st) => st.time >= from && st.time <= to);
    if (ranged.length === 1) {
      selectedShowtime = ranged[0];
    } else if (ranged.length > 1) {
      return {
        status: 'MISSING_SHOWTIME',
        movie: selectedMovie,
        cinema: selectedCinema,
        message: `Trong khung giờ bạn chọn có ${ranged.length} suất chiếu phim ${selectedMovie.title} tại ${selectedCinema.name}. Bạn chọn suất nào ạ?`,
        quickReplies: buildShowtimeQuickReplies(ranged),
      };
    } else {
      return {
        status: 'SHOWTIME_NOT_FOUND',
        movie: selectedMovie,
        cinema: selectedCinema,
        message: `Không có suất chiếu trong khung giờ bạn muốn cho phim ${selectedMovie.title} tại ${selectedCinema.name}. Bạn chọn suất khác nhé:`,
        quickReplies: buildShowtimeQuickReplies(dateFiltered),
      };
    }
  } else {
    if (dateFiltered.length === 1) {
      selectedShowtime = dateFiltered[0];
    } else {
      return {
        status: 'MISSING_SHOWTIME',
        movie: selectedMovie,
        cinema: selectedCinema,
        message: `Bạn muốn xem phim ${selectedMovie.title} tại ${selectedCinema.name} vào suất chiếu nào ạ?`,
        quickReplies: buildShowtimeQuickReplies(dateFiltered),
      };
    }
  }

  // 5. Check Ticket Count / Explicit Seats
  const seatLabels = Array.isArray(params.seatLabels) ? params.seatLabels : [];
  const ticketCount = seatLabels.length > 0 ? seatLabels.length : Number(params.ticketCount) || 0;

  if (!ticketCount || ticketCount < 1) {
    return {
      status: 'MISSING_TICKET_COUNT',
      movie: selectedMovie,
      cinema: selectedCinema,
      showtime: selectedShowtime,
      message: `Bạn muốn đặt mấy vé cho phim ${selectedMovie.title} suất ${selectedShowtime.time} ngày ${selectedShowtime.displayDate} tại ${selectedCinema.name} ạ?`,
      quickReplies: ['1 vé', '2 vé', '3 vé', '4 vé'],
    };
  }
  if (ticketCount > 10) {
    return {
      status: 'INVALID_TICKET_COUNT',
      movie: selectedMovie,
      cinema: selectedCinema,
      showtime: selectedShowtime,
      message: 'Mỗi lần đặt trực tuyến hỗ trợ tối đa 10 vé thôi ạ. Bạn muốn chọn mấy vé (từ 1 đến 10 vé) để mình chuẩn bị phiếu giúp bạn nhé?',
      quickReplies: ['2 vé', '4 vé', '6 vé', '10 vé'],
    };
  }

  // 6. Validate Combos D (optional)
  const resolvedCombos = [];
  for (const item of params.combos || []) {
    if (!item) continue;
    let combo = null;
    if (item.comboId) {
      combo = activeCombos.find((c) => c.id === String(item.comboId)) || null;
    }
    if (!combo && (item.name || item.comboQuery)) {
      const found = fuzzyFind(
        item.name || item.comboQuery,
        activeCombos,
        (c) => [c.name, c.description],
        { limit: 1, minScore: 0.6 }
      );
      if (found.length > 0) combo = found[0].item;
    }
    if (!combo) continue;

    const rawQty = Number(item.rawRequestedQuantity ?? item.quantity) || 1;
    if (rawQty > 10) {
      return {
        status: 'INVALID_COMBO_QTY',
        movie: selectedMovie,
        cinema: selectedCinema,
        showtime: selectedShowtime,
        message: `Số lượng combo "${combo.name}" tối đa là 10 phần mỗi đơn. Bạn muốn chỉnh lại bao nhiêu phần ạ?`,
        quickReplies: ['1 combo', '2 combo', 'Bỏ combo'],
      };
    }
    resolvedCombos.push({
      comboId: combo.id,
      name: combo.name,
      imageUrl: combo.imageUrl || null,
      unitPrice: combo.price,
      quantity: Math.max(1, Math.min(10, Math.round(rawQty))),
    });
  }

  // 7. Fetch live seat inventory for the chosen showtime
  const inventory = await adapter.getShowtimeSeatInventory(selectedShowtime.id, ctx);
  if (!inventory) {
    return {
      status: 'SHOWTIME_NOT_FOUND',
      message: 'Không tìm thấy sơ đồ ghế cho suất chiếu này. Bạn vui lòng chọn suất khác nhé.',
    };
  }

  const seatInventoryPayload = {
    seats: inventory.seats,
    bookedSeatIds: inventory.bookedSeatIds,
    heldSeatIds: inventory.heldSeatIds,
    totalSeats: inventory.totalSeats,
    availableCount: inventory.availableCount,
  };

  // Optional voucher preview
  let appliedVoucher = null;
  if (params.voucherCode) {
    appliedVoucher =
      (loadedCatalog.vouchers || []).find(
        (v) => v.code?.toUpperCase() === String(params.voucherCode).toUpperCase()
      ) || null;
  }

  // Case 1: User gave ticketCount WITHOUT explicit seat labels -> open interactive seat map
  if (seatLabels.length === 0) {
    if (inventory.availableCount < ticketCount) {
      return {
        status: 'NOT_ENOUGH_SEATS',
        movie: selectedMovie,
        cinema: selectedCinema,
        showtime: selectedShowtime,
        message: `Suất ${selectedShowtime.time} ngày ${selectedShowtime.displayDate} chỉ còn ${inventory.availableCount} ghế trống, chưa đủ ${ticketCount} vé. Bạn muốn chọn suất khác không?`,
        quickReplies: buildShowtimeQuickReplies(
          cinemaShowtimes.filter((st) => st.id !== selectedShowtime.id),
          { max: 3 }
        ),
      };
    }

    return {
      status: 'READY',
      movie: selectedMovie,
      cinema: selectedCinema,
      showtime: inventory.showtime,
      seats: [],
      requestedTicketCount: ticketCount,
      requiresSeatSelection: true,
      isAutoSelectedSeats: false,
      isSplitRows: false,
      seatInventory: seatInventoryPayload,
      combos: resolvedCombos,
      voucher: appliedVoucher,
      asOf: inventory.asOf,
    };
  }

  // Case 2: User specified explicit seat labels -> validate against live inventory
  const seatResult = pickOrValidateSeats({
    inventorySeats: inventory.seats,
    requestedSeatLabels: seatLabels,
    ticketCount,
  });

  if (!seatResult.ok) {
    if (seatResult.reason === 'SEAT_CONFLICT') {
      const suggLabels = seatResult.suggestedSeats.map((s) => s.label).join(', ');
      return {
        status: 'SEAT_CONFLICT',
        movie: selectedMovie,
        cinema: selectedCinema,
        showtime: selectedShowtime,
        message: `Ghế ${seatResult.unavailable.join(', ')} đã có người đặt hoặc đang được giữ.${suggLabels ? ` Bạn có muốn chuyển sang ghế trống gần nhất là ${suggLabels} không?` : ' Bạn vui lòng chọn ghế khác nhé!'}`,
        quickReplies: suggLabels
          ? [`Đặt ghế ${suggLabels}`, 'Chọn giúp mình ghế đẹp còn trống']
          : ['Chọn giúp mình ghế đẹp còn trống'],
      };
    }
    if (seatResult.reason === 'SEAT_NOT_FOUND') {
      const suggLabels = seatResult.suggestedSeats.map((s) => s.label).join(', ');
      return {
        status: 'SEAT_NOT_FOUND',
        movie: selectedMovie,
        cinema: selectedCinema,
        showtime: selectedShowtime,
        message: `Mình không tìm thấy mã ghế ${seatResult.notFound.join(', ')} trong phòng ${selectedShowtime.roomName}.${suggLabels ? ` Mình gợi ý ghế ${suggLabels} còn trống, bạn chốt nhé?` : ''}`,
        quickReplies: suggLabels ? [`Đặt ghế ${suggLabels}`] : ['Chọn giúp mình ghế đẹp còn trống'],
      };
    }
    return {
      status: 'NOT_ENOUGH_SEATS',
      movie: selectedMovie,
      cinema: selectedCinema,
      showtime: selectedShowtime,
      message: `Suất ${selectedShowtime.time} ngày ${selectedShowtime.displayDate} chỉ còn ${seatResult.availableCount} ghế trống, chưa đủ ${seatResult.requestedCount} vé. Bạn muốn chọn suất khác không?`,
      quickReplies: cinemaShowtimes
        .filter((st) => st.id !== selectedShowtime.id)
        .slice(0, 3)
        .map((st) => `Đặt suất ${st.time} ngày ${st.displayDate}`),
    };
  }

  return {
    status: 'READY',
    movie: selectedMovie,
    cinema: selectedCinema,
    showtime: inventory.showtime,
    seats: seatResult.seats,
    requestedTicketCount: seatResult.seats.length,
    requiresSeatSelection: false,
    isAutoSelectedSeats: seatResult.isAutoSelectedSeats,
    isSplitRows: Boolean(seatResult.isSplitRows),
    seatInventory: seatInventoryPayload,
    combos: resolvedCombos,
    voucher: appliedVoucher,
    asOf: inventory.asOf,
  };
};
