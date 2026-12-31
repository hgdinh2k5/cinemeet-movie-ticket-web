import { v4 as uuidv4 } from 'uuid';
import { resolveBookingParameters } from './bookingSlotResolver.js';
import { calculateCinemaQuote } from './cinemaQuoteCalculator.js';
import { formatVnd } from '../core/nlu/textNormalizer.js';

/**
 * STRICTLY READ-ONLY handler: produces a verified BookingDraft for the
 * frontend confirmation modal. NEVER writes Booking / Ticket / Payment to MongoDB.
 */
export const handlePrepareBookingDraft = async ({ adapter, ctx, slots, catalog }) => {
  const params = {
    movieId: slots.movie?.id || null,
    movieQuery: slots.movieQuery || slots.movie?.title || null,
    cinemaId: slots.cinema?.id || null,
    cinemaQuery: slots.cinemaQuery || slots.cinema?.name || null,
    date: slots.date || null,
    timeRange: slots.timeRange || null,
    time: slots.time || null,
    ticketCount: slots.ticketCount || null,
    seatLabels: slots.seatLabels || [],
    combos: slots.combos || slots.comboItems || [],
    voucherCode: slots.voucherCode || null,
    rawText: slots.rawText || null,
  };

  const resolved = await resolveBookingParameters({ adapter, ctx, params, catalog });

  if (resolved.status !== 'READY') {
    const partialSlots = {
      lastTopic: 'BOOKING_ASSIST',
      movie: resolved.movie
        ? { id: resolved.movie.id, title: resolved.movie.title }
        : slots.movie || null,
      cinema: resolved.cinema
        ? { id: resolved.cinema.id, name: resolved.cinema.name }
        : slots.cinema || null,
      date: resolved.showtime?.date || slots.date || null,
      timeRange: resolved.showtime?.time
        ? { exactTime: resolved.showtime.time, fromTime: null, toTime: null, isAmbiguousHour: false }
        : slots.timeRange || null,
      ticketCount: slots.ticketCount || null,
      combos: slots.combos || [],
    };

    return {
      ready: false,
      answer: resolved.message,
      responseType: 'CLARIFY',
      actions: [],
      cards: [],
      quickReplies: resolved.quickReplies || [],
      sources: [{ knowledgeId: 'BOOKING_ASSIST', label: 'bookingSlotResolver.js' }],
      requiresHumanSupport: false,
      bookingDraft: null,
      activeSlots: partialSlots,
    };
  }

  const effectiveTicketCount = resolved.requiresSeatSelection
    ? resolved.requestedTicketCount
    : resolved.seats.length;

  const quote = calculateCinemaQuote({
    basePrice: resolved.showtime.basePrice,
    ticketCount: effectiveTicketCount,
    combos: resolved.combos,
    voucher: resolved.voucher,
  });

  const draftId = uuidv4();
  const bookingDraft = {
    draftId,
    generatedAt: resolved.asOf || new Date().toISOString(),
    movie: {
      id: resolved.movie.id,
      title: resolved.movie.title,
      posterUrl: resolved.movie.posterUrl || null,
      duration: resolved.movie.duration || 0,
      ageRating: resolved.movie.ageRating || 'P',
      genres: resolved.movie.genres || [],
    },
    cinema: {
      id: resolved.cinema.id,
      name: resolved.cinema.name,
      address: resolved.cinema.address || '',
      area: resolved.cinema.area || '',
    },
    room: {
      id: resolved.showtime.roomId,
      name: resolved.showtime.roomName,
      roomType: resolved.showtime.roomType || 'STANDARD_2D',
    },
    showtime: {
      id: resolved.showtime.id,
      startTime: resolved.showtime.startTime,
      endTime: resolved.showtime.endTime,
      date: resolved.showtime.date,
      displayDate: resolved.showtime.displayDate,
      time: resolved.showtime.time,
      endTimeStr: resolved.showtime.endTimeStr,
      basePrice: resolved.showtime.basePrice,
    },
    seats: resolved.seats,
    requestedTicketCount: effectiveTicketCount,
    requiresSeatSelection: Boolean(resolved.requiresSeatSelection),
    seatInventory: resolved.seatInventory || null,
    isAutoSelectedSeats: resolved.isAutoSelectedSeats,
    isSplitRows: resolved.isSplitRows,
    combos: quote.comboDetails,
    voucherCode: resolved.voucher?.code || null,
    pricing: {
      ticketSubtotal: quote.ticketSubtotal,
      comboSubtotal: quote.comboSubtotal,
      subtotal: quote.subtotal,
      discountAmount: quote.discountAmount,
      estimatedTotal: quote.estimatedTotal,
      lines: quote.lines,
      notes: quote.notes,
    },
    checkoutPayload: {
      showtimeId: resolved.showtime.id,
      seatIds: resolved.seats.map((s) => s.id),
      combos: quote.comboDetails.map((c) => ({ comboId: c.comboId, quantity: c.quantity })),
      voucherCode: resolved.voucher?.code || null,
    },
  };

  // Attach draft onto context so LLM toolExecutor can return it to ChatbotEngine
  ctx.pendingBookingDraft = bookingDraft;

  const comboSummary =
    quote.comboDetails.length > 0
      ? ` kèm ${quote.comboDetails.map((c) => `${c.quantity} x ${c.name}`).join(', ')}`
      : '';
  const authNote =
    ctx.role === 'GUEST'
      ? ' Nếu chưa có tài khoản, bạn có thể tự đăng ký hoặc đăng nhập ngay từ biểu mẫu để giữ nguyên đơn vé này nhé!'
      : '';

  let answer;
  let actionLabel;
  if (resolved.requiresSeatSelection) {
    answer = `Mình đã tiếp nhận yêu cầu đặt ${effectiveTicketCount} vé phim ${resolved.movie.title} tại ${resolved.cinema.name} (${resolved.showtime.roomName}), suất ${resolved.showtime.time} ngày ${resolved.showtime.displayDate}${comboSummary}. Phòng chiếu hiện còn ${resolved.seatInventory?.availableCount ?? 0} ghế trống — mình đã mở sơ đồ chỗ ngồi để bạn tự chọn ${effectiveTicketCount} ghế ưng ý (tạm tính ${formatVnd(quote.estimatedTotal)}), sau đó kiểm tra combo/voucher và bấm thanh toán qua VNPay nhé!${authNote}`;
    actionLabel = 'Mở sơ đồ ghế & xác nhận đặt vé';
  } else {
    const seatSummary = resolved.seats.map((s) => s.label).join(', ');
    answer = `Mình đã chuẩn bị xong phiếu đặt vé phim ${resolved.movie.title} tại ${resolved.cinema.name} (${resolved.showtime.roomName}), suất ${resolved.showtime.time} ngày ${resolved.showtime.displayDate}, ghế ${seatSummary}${comboSummary}. Tạm tính: ${formatVnd(quote.estimatedTotal)}. Bạn kiểm tra lại trên Form xác nhận và bấm thanh toán qua VNPay nhé!${authNote}`;
    actionLabel = 'Mở phiếu xác nhận đặt vé';
  }

  return {
    ready: true,
    answer,
    responseType: 'GROUNDED_ANSWER',
    actions: [
      {
        type: 'OPEN_BOOKING_CONFIRM_FORM',
        label: actionLabel,
        params: { draftId },
      },
    ],
    cards: [],
    quickReplies: ['Đổi sang combo khác', 'Hủy phiếu và tư vấn phim khác'],
    sources: [{ knowledgeId: 'BOOKING_ASSIST', label: 'prepareBookingHandler.js' }],
    requiresHumanSupport: false,
    bookingDraft,
    activeSlots: {
      lastTopic: 'BOOKING_ASSIST',
      movie: { id: resolved.movie.id, title: resolved.movie.title },
      cinema: { id: resolved.cinema.id, name: resolved.cinema.name },
      date: resolved.showtime.date,
      timeRange: { exactTime: resolved.showtime.time, fromTime: null, toTime: null, isAmbiguousHour: false },
      ticketCount: effectiveTicketCount,
      combos: quote.comboDetails.map((c) => ({ comboId: c.comboId, name: c.name, quantity: c.quantity })),
    },
  };
};
