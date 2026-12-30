import { MovieStatus } from '../../../constants/enums.js';
import { formatVnd } from '../nlu/textNormalizer.js';

const formatValue = (val) => {
  if (Array.isArray(val)) return val.join(', ');
  if (val === null || val === undefined) return '';
  return String(val);
};

export class PromptBuilder {
  buildRuntimeBlock({
    ctx,
    route,
    slots,
    catalog = {},
    retrievalRows = [],
    precomputedLines = [],
    knowledgeSections = [],
    userSnapshot = null,
  }) {
    const lines = [
      '=== RUNTIME ===',
      `Thời điểm hiện tại: ${ctx.vn.displayDateTime} (${ctx.timezone}), ${ctx.vn.weekdayLabel}`,
      `Vai trò người hỏi: ${ctx.role}`,
      `Ý định đã nhận diện: ${route?.topic || 'GENERAL'} / ${route?.intent || 'CONSULT'}`,
    ];

    const slotSummary = [];
    if (slots?.movie?.title) slotSummary.push(`movie=${slots.movie.title}`);
    if (slots?.cinema?.name) slotSummary.push(`cinema=${slots.cinema.name}`);
    if (slots?.date) slotSummary.push(`date=${slots.date}`);
    if (slots?.timeRange?.exactTime) slotSummary.push(`time=${slots.timeRange.exactTime}`);
    else if (slots?.timeRange?.fromTime) slotSummary.push(`time_range=${slots.timeRange.fromTime}-${slots.timeRange.toTime || '23:59'}`);
    if (slots?.ticketCount) slotSummary.push(`quantity=${slots.ticketCount}`);
    if (slots?.seatLabels?.length) slotSummary.push(`seats=${slots.seatLabels.join(',')}`);
    if (slots?.mood?.label) slotSummary.push(`mood=${slots.mood.label}`);
    if (slots?.genres?.length) slotSummary.push(`genres=${slots.genres.join(',')}`);
    if (slots?.budget) slotSummary.push(`budget=${formatVnd(slots.budget)}`);
    if (slotSummary.length > 0) {
      lines.push(`Tham số đã hiểu: ${slotSummary.join('; ')}`);
    }

    const shownTitles = ctx?.clientContext?.lastSlots?.shownMovieTitles || [];
    if (Array.isArray(shownTitles) && shownTitles.length > 0) {
      lines.push(
        `Các phim vừa giới thiệu ở lượt trước (không lặp lại nếu khách hỏi "còn phim nào khác"): ${shownTitles.join(', ')}`
      );
    }

    // DANH MỤC (INJECT)
    const movies = catalog.movies || [];
    const bookableCount = movies.filter(
      (m) => m.status === MovieStatus.NOW_SHOWING && m.hasUpcomingShowtimes === true
    ).length;
    lines.push(`Tổng số phim đang có suất chiếu sắp tới mở bán: ${bookableCount}`);
    if (bookableCount === 0) {
      lines.push(
        'LƯU Ý BẮT BUỘC: Hiện tại toàn bộ phim tại rạp đều chưa có suất chiếu sắp tới nào đang mở bán. Tuyệt đối KHÔNG đề xuất phim nào để đặt vé ngay; hãy xin lỗi khách hàng chân thành và hẹn khách quay lại vào ngày khác (hoặc ngày khởi chiếu nếu có phim sắp chiếu).'
      );
    }

    if (movies.length > 0) {
      lines.push('');
      lines.push('--- DANH MỤC (INJECT) : Movie ---');
      const sortedMovies = [...movies].sort((a, b) => {
        const aBookable = a.status === MovieStatus.NOW_SHOWING && a.hasUpcomingShowtimes === true ? 1 : 0;
        const bBookable = b.status === MovieStatus.NOW_SHOWING && b.hasUpcomingShowtimes === true ? 1 : 0;
        return bBookable - aBookable;
      });
      for (const m of sortedMovies.slice(0, 60)) {
        const desc = (m.description || '').replace(/\s+/g, ' ').slice(0, 400);
        const showtimeFlag =
          m.status === MovieStatus.NOW_SHOWING
            ? m.hasUpcomingShowtimes === true
              ? `ĐANG CÓ ${m.upcomingShowtimeCount} SUẤT CHIẾU SẮP TỚI`
              : 'CHƯA CÓ SUẤT CHIẾU SẮP TỚI (KHÔNG ĐƯỢC ĐỀ XUẤT ĐẶT VÉ)'
            : 'COMING_SOON (chưa mở bán)';
        const extras = [
          m.director ? `Đạo diễn: ${m.director}` : null,
          m.cast ? `Diễn viên: ${m.cast}` : null,
          m.country ? `Quốc gia: ${m.country}` : null,
          m.language ? `Ngôn ngữ: ${m.language}` : null,
        ].filter(Boolean);
        lines.push(
          `${m.title}${m.englishTitle ? ` (${m.englishTitle})` : ''} | ${m.status} | ${showtimeFlag} | ${formatValue(m.genres) || 'Tổng hợp'} | ${m.duration} phút | ${m.ageRating} | Đánh giá ${m.averageRating ?? 0} | Khởi chiếu ${m.releaseDate || 'N/A'}${extras.length ? ` | ${extras.join(' | ')}` : ''} | ${desc}`
        );
      }
    }

    const cinemas = catalog.cinemas || [];
    if (cinemas.length > 0) {
      lines.push('');
      lines.push('--- DANH MỤC (INJECT) : Cinema ---');
      for (const c of cinemas.slice(0, 30)) {
        lines.push(`${c.name} | Khu vực: ${c.area} | Địa chỉ: ${c.address}`);
      }
    }

    const combos = catalog.combos || [];
    if (combos.length > 0) {
      lines.push('');
      lines.push('--- DANH MỤC (INJECT) : Combo ---');
      for (const c of combos.slice(0, 20)) {
        lines.push(`${c.name} | ${formatVnd(c.price)} | ${c.description || ''}`);
      }
    }

    const vouchers = catalog.vouchers || [];
    if (vouchers.length > 0) {
      lines.push('');
      lines.push('--- DANH MỤC (INJECT) : Voucher ---');
      for (const v of vouchers.slice(0, 15)) {
        lines.push(`${v.code} | ${v.name} | ${v.description || ''}`);
      }
    }

    if (retrievalRows.length > 0) {
      lines.push('');
      lines.push('--- KẾT QUẢ TRA CỨU (PRE_RETRIEVAL) ---');
      for (const row of retrievalRows) {
        lines.push(row);
      }
    }

    if (precomputedLines.length > 0) {
      lines.push('');
      lines.push('--- KẾT QUẢ ĐÃ TÍNH SẴN (KHÔNG ĐƯỢC TỰ TÍNH LẠI) ---');
      for (const line of precomputedLines) {
        lines.push(line);
      }
    }

    if (knowledgeSections.length > 0) {
      lines.push('');
      lines.push('--- TRI THỨC LIÊN QUAN ---');
      for (const sec of knowledgeSections) {
        lines.push(`[${sec.topic}; ${sec.source}] ${sec.content}`);
      }
    }

    if (ctx.role === 'CUSTOMER' && userSnapshot) {
      lines.push('');
      lines.push('--- NGƯỜI DÙNG ---');
      lines.push(`Khách hàng: ${userSnapshot.fullName || 'Khách hàng'}`);
      const bookings = userSnapshot.bookings || [];
      if (bookings.length === 0) {
        lines.push('Chưa có lịch sử đặt vé nào.');
      } else {
        for (const b of bookings) {
          lines.push(
            `${b.bookingId} | ${b.movieTitle} | ${b.cinemaName} | ${b.showDate} ${b.showtime} | Ghế: ${(b.seatLabels || []).join(', ')} | ${b.status} | ${formatVnd(b.totalAmount)}`
          );
        }
      }
    }

    return lines.join('\n');
  }
}
