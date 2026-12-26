import { handlePrepareBookingDraft } from '../../domain/prepareBookingHandler.js';
import { getVietnamParts } from '../context/runtimeContext.js';
import { resolveDate } from '../nlu/dateResolver.js';

const clampDateRange = (dateStr, now) => {
  if (!dateStr) return null;
  const resolved = /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? dateStr : resolveDate(dateStr, now);
  if (!resolved) return null;
  const today = getVietnamParts(now).dateStr;
  const targetMs = new Date(`${resolved}T00:00:00+07:00`).getTime();
  const todayMs = new Date(`${today}T00:00:00+07:00`).getTime();
  const diffDays = (targetMs - todayMs) / (24 * 60 * 60 * 1000);
  if (Number.isNaN(diffDays) || diffDays < 0 || diffDays > 30) {
    return null;
  }
  return resolved;
};

export class ToolExecutor {
  constructor(entityRegistry, adapter) {
    this.registry = entityRegistry;
    this.adapter = adapter;
  }

  async execute(name, rawArgs = {}, ctx, catalog = null) {
    const def = this.registry.getToolDefinition(name);
    if (!def) {
      return { error: 'unknown_tool', message: `Công cụ không tồn tại: ${name}` };
    }

    // Track duplicate tool calls to prevent infinite loops
    const signature = `${name}:${JSON.stringify(rawArgs || {})}`;
    if (ctx.toolCallLog?.includes(signature)) {
      return { error: 'duplicate_call', message: 'Không gọi lặp lại cùng một công cụ với tham số y hệt.' };
    }
    ctx.toolCallLog = ctx.toolCallLog || [];
    ctx.toolCallLog.push(signature);

    const args = rawArgs && typeof rawArgs === 'object' ? rawArgs : {};

    if (name === 'search_showtimes') {
      const filters = {
        movieQuery: typeof args.movieQuery === 'string' ? args.movieQuery.trim().slice(0, 120) : undefined,
        cinemaQuery: typeof args.cinemaQuery === 'string' ? args.cinemaQuery.trim().slice(0, 120) : undefined,
        fromTime: /^\d{2}:\d{2}$/.test(args.fromTime || '') ? args.fromTime : undefined,
        toTime: /^\d{2}:\d{2}$/.test(args.toTime || '') ? args.toTime : undefined,
      };
      if (args.date) {
        const clamped = clampDateRange(String(args.date), ctx.now);
        if (!clamped) {
          return {
            error: 'invalid_date_range',
            message: 'Ngày tra cứu phải nằm trong vòng 30 ngày tính từ hôm nay.',
            rows: [],
          };
        }
        filters.date = clamped;
      }

      const maxResults = Math.min(Number(def.tool.max_results) || 10, 10);
      const rows = await this.adapter.list('Showtime', filters, null, maxResults, ctx);
      return {
        asOf: ctx.vn.displayDateTime,
        count: rows.length,
        rows: rows.map((st) => ({
          id: st.id,
          movieTitle: st.movieTitle,
          cinemaName: st.cinemaName,
          roomName: st.roomName,
          date: st.displayDate,
          time: st.time,
          basePrice: st.basePrice,
          availableSeats: st.availableSeats,
        })),
      };
    }

    if (name === 'prepare_booking_draft') {
      const comboItems = Array.isArray(args.comboItems)
        ? args.comboItems
            .slice(0, 5)
            .map((raw) => {
              if (typeof raw === 'string') {
                const match = raw.match(/^\s*(\d+)\s*x?\s+(.+)$/i);
                return match
                  ? { comboQuery: match[2].trim(), quantity: Number(match[1]) }
                  : { comboQuery: raw.trim(), quantity: 1 };
              }
              return raw;
            })
        : [];

      const slots = {
        movieQuery: typeof args.movieQuery === 'string' ? args.movieQuery.trim().slice(0, 120) : null,
        cinemaQuery: typeof args.cinemaQuery === 'string' ? args.cinemaQuery.trim().slice(0, 120) : null,
        date: args.date ? clampDateRange(String(args.date), ctx.now) : null,
        time: typeof args.time === 'string' ? args.time.trim().slice(0, 10) : null,
        ticketCount: Number.isFinite(Number(args.ticketCount)) ? Math.round(Number(args.ticketCount)) : null,
        seatLabels: Array.isArray(args.seatLabels)
          ? args.seatLabels.map((s) => String(s).trim().toUpperCase()).slice(0, 10)
          : [],
        combos: comboItems,
      };

      const result = await handlePrepareBookingDraft({
        adapter: this.adapter,
        ctx,
        slots,
        catalog,
      });

      return {
        ready: result.ready,
        message: result.answer,
        draftSummary: result.bookingDraft
          ? {
              draftId: result.bookingDraft.draftId,
              movieTitle: result.bookingDraft.movie.title,
              cinemaName: result.bookingDraft.cinema.name,
              roomName: result.bookingDraft.room.name,
              date: result.bookingDraft.showtime.displayDate,
              time: result.bookingDraft.showtime.time,
              seats: result.bookingDraft.seats.map((s) => s.label),
              combos: result.bookingDraft.combos.map((c) => `${c.quantity} x ${c.name}`),
              estimatedTotal: result.bookingDraft.pricing.estimatedTotal,
            }
          : null,
        quickReplies: result.quickReplies || [],
      };
    }

    return { error: 'unsupported_tool' };
  }
}
