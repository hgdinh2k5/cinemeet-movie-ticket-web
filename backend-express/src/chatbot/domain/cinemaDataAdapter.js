import mongoose from 'mongoose';
import Movie from '../../models/Movie.js';
import Cinema from '../../models/Cinema.js';
import Room from '../../models/Room.js';
import Showtime from '../../models/Showtime.js';
import Seat from '../../models/Seat.js';
import SeatHold from '../../models/SeatHold.js';
import Ticket from '../../models/Ticket.js';
import Combo from '../../models/Combo.js';
import Voucher from '../../models/Voucher.js';
import { getMyBookings } from '../../services/bookingUser.service.js';
import {
  CinemaStatus,
  MovieStatus,
  SeatStatus,
  ShowtimeStatus,
  TicketStatus,
  VoucherStatus,
} from '../../constants/enums.js';
import { getVietnamParts } from '../core/context/runtimeContext.js';
import { fuzzyFind } from '../core/nlu/fuzzyMatcher.js';
import { normalizeSimple } from '../core/nlu/textNormalizer.js';

const mapMovie = (m) => ({
  id: String(m._id || m.id),
  title: m.title || '',
  englishTitle: m.englishTitle || null,
  description: m.description || '',
  duration: m.duration || 0,
  ageRating: m.ageRating || 'P',
  averageRating: m.averageRating ?? 0,
  status: m.status,
  director: m.director || null,
  cast: m.cast || null,
  country: m.country || null,
  language: m.language || null,
  trailerUrl: m.trailers || m.trailerUrl || null,
  posterUrl: m.images || m.posterUrl || null,
  releaseDate: m.releaseDate
    ? new Date(m.releaseDate).toISOString().split('T')[0]
    : null,
  createdAt: m.createdAt || null,
  genres: Array.isArray(m.genres)
    ? m.genres.map((g) => (typeof g === 'string' ? g : g?.name)).filter(Boolean)
    : [],
});

const mapCinema = (c) => ({
  id: String(c._id || c.id),
  name: c.name || '',
  area: c.area || c.city || 'TP.HCM',
  city: c.city || c.area || 'TP.HCM',
  address: c.address || '',
  phoneNumber: c.phoneNumber || null,
  status: c.status,
});

const mapCombo = (c) => ({
  id: String(c._id || c.id),
  name: c.name || '',
  description: c.description || '',
  price: Number(c.price) || 0,
  imageUrl: c.imageUrl || null,
  isActive: c.isActive !== false && c.available !== false,
});

const mapVoucher = (v) => ({
  id: String(v._id || v.id),
  name: v.name || v.code || '',
  code: v.code || '',
  description: v.description || '',
  voucherType: v.voucherType || v.discountType || null,
  discountPercent: v.discountPercent ?? v.discountValue ?? null,
  buyQuantity: v.buyQuantity ?? null,
  freeQuantity: v.freeQuantity ?? null,
  minTickets: v.minTickets ?? null,
  maxDiscountAmount: v.maxDiscountAmount ?? null,
  minimumOrderAmount: Number(v.minimumOrderAmount ?? v.minOrderValue ?? 0),
  usageLimit: Number(v.usageLimit ?? 0),
  usedCount: Number(v.usedCount ?? 0),
  status: v.status,
  startTime: v.startTime || v.startDate || null,
  endTime: v.endTime || v.endDate || null,
});

const mapShowtime = (st) => {
  const vnStart = getVietnamParts(new Date(st.startTime));
  const vnEnd = st.endTime ? getVietnamParts(new Date(st.endTime)) : null;
  return {
    id: String(st._id || st.id),
    movieId: String(st.movie?._id || st.movie?.id || st.movie || ''),
    movieTitle: st.movie?.title || st.movieTitle || '',
    moviePosterUrl: st.movie?.images || st.movie?.posterUrl || st.moviePosterUrl || null,
    movieDuration: st.movie?.duration ?? st.movieDuration ?? 0,
    movieAgeRating: st.movie?.ageRating || st.movieAgeRating || 'P',
    cinemaId: String(st.cinema?._id || st.cinema?.id || st.cinema || ''),
    cinemaName: st.cinema?.name || st.cinemaName || '',
    cinemaAddress: st.cinema?.address || st.cinemaAddress || '',
    roomId: String(st.room?._id || st.room?.id || st.room || ''),
    roomName: st.room?.name || st.roomName || '',
    roomType: st.room?.roomType || st.roomType || 'STANDARD_2D',
    startTime: new Date(st.startTime).toISOString(),
    endTime: st.endTime ? new Date(st.endTime).toISOString() : null,
    date: vnStart.dateStr,
    displayDate: vnStart.displayDate,
    time: vnStart.timeStr,
    endTimeStr: vnEnd ? vnEnd.timeStr : null,
    basePrice: Number(st.basePrice) || 0,
    status: st.status,
  };
};

export class CinemaDataAdapter {
  /**
   * Optional mockStore allows 100% deterministic offline unit/golden testing.
   * All methods are strictly READ-ONLY.
   */
  constructor(mockStore = null) {
    this.mockStore = mockStore;
  }

  async getUpcomingShowtimeSummaryByMovie(ctx = { now: new Date() }, movieObjectIds = null) {
    const now = ctx?.now ? new Date(ctx.now) : new Date();
    const summary = new Map();

    if (this.mockStore) {
      for (const st of this.mockStore.showtimes || []) {
        if (st.status !== ShowtimeStatus.AVAILABLE) continue;
        const stTs = new Date(st.startTime).getTime();
        if (!Number.isFinite(stTs) || stTs <= now.getTime()) continue;
        const movieId = String(st.movieId || st.movie);
        if (Array.isArray(movieObjectIds) && movieObjectIds.length > 0) {
          const allowed = new Set(movieObjectIds.map(String));
          if (!allowed.has(movieId)) continue;
        }
        const cur = summary.get(movieId);
        if (!cur) {
          summary.set(movieId, {
            upcomingShowtimeCount: 1,
            earliestShowtimeTs: stTs,
            latestShowtimeTs: stTs,
          });
        } else {
          cur.upcomingShowtimeCount += 1;
          if (stTs < cur.earliestShowtimeTs) cur.earliestShowtimeTs = stTs;
          if (stTs > cur.latestShowtimeTs) cur.latestShowtimeTs = stTs;
        }
      }
      return summary;
    }

    const match = { status: ShowtimeStatus.AVAILABLE, startTime: { $gt: now } };
    if (Array.isArray(movieObjectIds) && movieObjectIds.length > 0) {
      match.movie = { $in: movieObjectIds };
    }
    const rows = await Showtime.aggregate([
      { $match: match },
      {
        $group: {
          _id: '$movie',
          upcomingShowtimeCount: { $sum: 1 },
          earliestShowtime: { $min: '$startTime' },
          latestShowtime: { $max: '$startTime' },
        },
      },
    ]);
    for (const row of rows) {
      if (!row?._id) continue;
      summary.set(row._id.toString(), {
        upcomingShowtimeCount: Number(row.upcomingShowtimeCount) || 0,
        earliestShowtimeTs: row.earliestShowtime ? new Date(row.earliestShowtime).getTime() : null,
        latestShowtimeTs: row.latestShowtime ? new Date(row.latestShowtime).getTime() : 0,
      });
    }
    return summary;
  }

  async getCatalog(ctx) {
    const [movies, cinemas, combos, vouchers, showtimeSummaryByMovie] = await Promise.all([
      this.list('Movie', {}, null, 60, ctx),
      this.list('Cinema', {}, null, 30, ctx),
      this.list('Combo', {}, null, 20, ctx),
      this.list('Voucher', {}, null, 15, ctx),
      this.getUpcomingShowtimeSummaryByMovie(ctx),
    ]);
    const enrichedMovies = movies.map((m) => {
      const st = showtimeSummaryByMovie.get(m.id);
      const upcomingShowtimeCount = st?.upcomingShowtimeCount || 0;
      return {
        ...m,
        upcomingShowtimeCount,
        hasUpcomingShowtimes: m.status === MovieStatus.NOW_SHOWING && upcomingShowtimeCount > 0,
        earliestShowtimeTs: st?.earliestShowtimeTs || null,
        latestShowtimeTs: st?.latestShowtimeTs || 0,
      };
    });
    return { movies: enrichedMovies, cinemas, combos, vouchers };
  }

  async list(entity, filters = {}, sort = null, limit = 20, ctx = { now: new Date() }) {
    const now = ctx?.now ? new Date(ctx.now) : new Date();
    const safeLimit = Math.max(1, Math.min(Number(limit) || 20, 60));

    if (this.mockStore) {
      return this.#listFromMock(entity, filters, safeLimit, now);
    }

    switch (entity) {
      case 'Movie': {
        const query = {
          status: filters.status
            ? filters.status
            : { $in: [MovieStatus.NOW_SHOWING, MovieStatus.COMING_SOON] },
        };
        const docs = await Movie.find(query)
          .populate('genres')
          .sort(sort || { releaseDate: -1 })
          .limit(safeLimit)
          .lean();
        let rows = docs.map(mapMovie);
        if (filters.genre) {
          const target = normalizeSimple(filters.genre);
          rows = rows.filter((m) => m.genres.some((g) => normalizeSimple(g) === target));
        }
        return rows;
      }

      case 'Cinema': {
        const docs = await Cinema.find({ status: CinemaStatus.ACTIVE }).limit(safeLimit).lean();
        return docs.map(mapCinema);
      }

      case 'Combo': {
        const docs = await Combo.find({ isActive: { $ne: false } }).limit(safeLimit).lean();
        return docs.map(mapCombo).filter((c) => c.isActive);
      }

      case 'Voucher': {
        const docs = await Voucher.find({
          status: VoucherStatus.ACTIVE,
        })
          .limit(safeLimit * 2)
          .lean();
        return docs
          .map(mapVoucher)
          .filter((v) => {
            if (v.startTime && new Date(v.startTime) > now) return false;
            if (v.endTime && new Date(v.endTime) < now) return false;
            if (v.usageLimit > 0 && v.usedCount >= v.usageLimit) return false;
            return true;
          })
          .slice(0, safeLimit);
      }

      case 'Showtime': {
        const query = {
          status: ShowtimeStatus.AVAILABLE,
          startTime: { $gt: now },
        };

        if (filters.movieId && mongoose.Types.ObjectId.isValid(filters.movieId)) {
          query.movie = new mongoose.Types.ObjectId(filters.movieId);
        }
        if (filters.cinemaId && mongoose.Types.ObjectId.isValid(filters.cinemaId)) {
          query.cinema = new mongoose.Types.ObjectId(filters.cinemaId);
        }
        if (filters.date && /^\d{4}-\d{2}-\d{2}$/.test(filters.date)) {
          const dayStart = new Date(`${filters.date}T00:00:00+07:00`);
          const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
          query.startTime = {
            $gt: now > dayStart ? now : dayStart,
            $lt: dayEnd,
          };
        }

        const docs = await Showtime.find(query)
          .populate('movie')
          .populate('cinema')
          .populate('room')
          .sort({ startTime: 1 })
          .limit(100)
          .lean();

        let rows = docs.map(mapShowtime);
        if (filters.fromTime) {
          rows = rows.filter((st) => st.time >= filters.fromTime);
        }
        if (filters.toTime) {
          rows = rows.filter((st) => st.time <= filters.toTime);
        }
        if (filters.movieQuery && !filters.movieId) {
          const matches = fuzzyFind(
            filters.movieQuery,
            rows,
            (r) => [r.movieTitle],
            { limit: 50, minScore: 0.7 }
          );
          const idSet = new Set(matches.map((m) => m.item.id));
          rows = rows.filter((r) => idSet.has(r.id));
        }
        if (filters.cinemaQuery && !filters.cinemaId) {
          const matches = fuzzyFind(
            filters.cinemaQuery,
            rows,
            (r) => [r.cinemaName, r.cinemaAddress],
            { limit: 50, minScore: 0.65 }
          );
          const idSet = new Set(matches.map((m) => m.item.id));
          rows = rows.filter((r) => idSet.has(r.id));
        }

        // Attach live available seat count for returned slice
        const limited = rows.slice(0, safeLimit);
        const enriched = await Promise.all(
          limited.map(async (st) => {
            const avail = await this.checkAvailability(st.id, ctx);
            return {
              ...st,
              availableSeats: avail?.availableCount ?? 0,
              totalSeats: avail?.totalSeats ?? 0,
            };
          })
        );
        return enriched;
      }

      default:
        return [];
    }
  }

  async get(entity, id, ctx = { now: new Date() }) {
    if (!id) return null;
    if (this.mockStore) {
      const all = await this.list(entity, {}, null, 60, ctx);
      return all.find((x) => x.id === String(id)) || null;
    }

    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    if (entity === 'Movie') {
      const doc = await Movie.findById(id).populate('genres').lean();
      return doc ? mapMovie(doc) : null;
    }
    if (entity === 'Cinema') {
      const doc = await Cinema.findById(id).lean();
      return doc ? mapCinema(doc) : null;
    }
    if (entity === 'Combo') {
      const doc = await Combo.findById(id).lean();
      return doc ? mapCombo(doc) : null;
    }
    if (entity === 'Showtime') {
      const doc = await Showtime.findById(id)
        .populate('movie')
        .populate('cinema')
        .populate('room')
        .lean();
      return doc ? mapShowtime(doc) : null;
    }
    return null;
  }

  async resolveName(entity, text, limit = 3, ctx = { now: new Date() }) {
    const items = await this.list(entity, {}, null, 60, ctx);
    return fuzzyFind(
      text,
      items,
      (item) => {
        if (entity === 'Movie') {
          const aliases = [item.title, item.englishTitle].filter(Boolean);
          if (item.title?.includes(':')) aliases.push(item.title.split(':')[0].trim());
          return aliases;
        }
        if (entity === 'Cinema') {
          return [item.name, item.area, item.city, item.address].filter(Boolean);
        }
        return [item.name || item.title].filter(Boolean);
      },
      { limit, minScore: 0.6 }
    ).map((m) => ({ id: m.item.id, name: m.item.title || m.item.name, score: m.score, item: m.item }));
  }

  async getShowtimeSeatInventory(showtimeId, ctx = { now: new Date() }) {
    const now = ctx?.now ? new Date(ctx.now) : new Date();

    if (this.mockStore) {
      const st = (this.mockStore.showtimes || []).find((s) => String(s.id) === String(showtimeId));
      if (!st) return null;
      const roomSeats = (this.mockStore.seats || []).filter(
        (s) => String(s.roomId || s.room) === String(st.roomId || st.room)
      );
      const bookedIds = new Set(
        (this.mockStore.tickets || [])
          .filter(
            (t) =>
              String(t.showtimeId || t.showtime) === String(showtimeId) &&
              [TicketStatus.CONFIRMED, TicketStatus.ISSUED, TicketStatus.USED].includes(t.status)
          )
          .map((t) => String(t.seatId || t.seat))
      );
      const heldIds = new Set(
        (this.mockStore.seatHolds || [])
          .filter(
            (h) =>
              String(h.showtimeId || h.showtime) === String(showtimeId) &&
              new Date(h.expiresAt) > now
          )
          .map((h) => String(h.seatId || h.seat))
      );
      const seats = roomSeats.map((s) => {
        const sid = String(s.id || s._id);
        const unavailable =
          s.status === SeatStatus.UNAVAILABLE || bookedIds.has(sid) || heldIds.has(sid);
        return {
          id: sid,
          rowLabel: s.rowLabel,
          columnNumber: Number(s.columnNumber),
          label: `${s.rowLabel}${s.columnNumber}`,
          seatType: s.seatType || 'STANDARD',
          status: s.status || 'AVAILABLE',
          isAvailable: !unavailable,
          isBooked: bookedIds.has(sid),
          isHeld: heldIds.has(sid),
        };
      });
      return {
        showtime: mapShowtime(this.#hydrateMockShowtime(st)),
        seats,
        totalSeats: seats.filter((s) => s.status !== SeatStatus.UNAVAILABLE).length,
        availableCount: seats.filter((s) => s.isAvailable).length,
        bookedSeatIds: [...bookedIds],
        heldSeatIds: [...heldIds],
        asOf: now.toISOString(),
      };
    }

    if (!mongoose.Types.ObjectId.isValid(showtimeId)) return null;
    const showtime = await Showtime.findById(showtimeId)
      .populate('movie')
      .populate('cinema')
      .populate('room')
      .lean();
    if (!showtime) return null;

    const roomId = showtime.room?._id || showtime.room;
    const [roomSeats, seatHolds, bookedTickets] = await Promise.all([
      Seat.find({ room: roomId }).lean(),
      SeatHold.find({ showtime: showtime._id, expiresAt: { $gt: now } }).lean(),
      Ticket.find({
        showtime: showtime._id,
        status: { $in: [TicketStatus.CONFIRMED, TicketStatus.ISSUED, TicketStatus.USED] },
      }).lean(),
    ]);

    const bookedIds = new Set(bookedTickets.map((t) => String(t.seat)).filter(Boolean));
    const heldIds = new Set(seatHolds.map((h) => String(h.seat)).filter(Boolean));

    const seats = roomSeats.map((s) => {
      const sid = s._id.toString();
      const unavailable =
        s.status === SeatStatus.UNAVAILABLE || bookedIds.has(sid) || heldIds.has(sid);
      return {
        id: sid,
        rowLabel: s.rowLabel,
        columnNumber: Number(s.columnNumber),
        label: `${s.rowLabel}${s.columnNumber}`,
        seatType: s.seatType || 'STANDARD',
        status: s.status || SeatStatus.AVAILABLE,
        isAvailable: !unavailable,
        isBooked: bookedIds.has(sid),
        isHeld: heldIds.has(sid),
      };
    });

    return {
      showtime: mapShowtime(showtime),
      seats,
      totalSeats: seats.filter((s) => s.status !== SeatStatus.UNAVAILABLE).length,
      availableCount: seats.filter((s) => s.isAvailable).length,
      bookedSeatIds: [...bookedIds],
      heldSeatIds: [...heldIds],
      asOf: now.toISOString(),
    };
  }

  async checkAvailability(showtimeId, ctx = { now: new Date() }) {
    const inventory = await this.getShowtimeSeatInventory(showtimeId, ctx);
    if (!inventory) return null;
    return {
      showtimeId: inventory.showtime.id,
      totalSeats: inventory.totalSeats,
      availableCount: inventory.availableCount,
      asOf: inventory.asOf,
    };
  }

  async userSnapshot(ctx) {
    if (ctx?.role !== 'CUSTOMER' || !ctx?.accountId) return null;
    if (this.mockStore) {
      const bookings = (this.mockStore.bookings || [])
        .filter((b) => String(b.customerId) === String(ctx.accountId))
        .slice(0, 5);
      return {
        fullName: ctx.fullName || 'Khách hàng',
        bookings,
      };
    }

    const bookings = await getMyBookings(ctx.accountId);
    return {
      fullName: ctx.fullName || 'Khách hàng',
      bookings: bookings.slice(0, 5),
    };
  }

  /**
   * Read-only unified ranking of ALL NOW_SHOWING movies:
   * 1. Confirmed ticket sales revenue descending (excluding PENDING/CANCELLED & combos)
   * 2. Confirmed ticket count descending
   * 3. Effective release date descending (or latest upcoming showtime date if no releaseDate),
   *    e.g., 21/12/2026 prioritized before 20/12/2026
   * 4. Latest upcoming showtime timestamp descending
   * 5. createdAt descending
   * 6. averageRating descending
   */
  async getRankedNowShowingMovies(ctx = { now: new Date() }, { onlyWithShowtimes = true } = {}) {
    const now = ctx?.now ? new Date(ctx.now) : new Date();
    const confirmedStatuses = [TicketStatus.CONFIRMED, TicketStatus.ISSUED, TicketStatus.USED];

    let nowShowingMovies = [];
    const statsByMovieId = new Map();
    let showtimeSummaryByMovie = new Map();

    if (this.mockStore) {
      nowShowingMovies = (this.mockStore.movies || [])
        .filter((m) => m.status === MovieStatus.NOW_SHOWING)
        .map(mapMovie);
      if (nowShowingMovies.length === 0) {
        return {
          movies: [],
          hasSalesData: false,
          soldMoviesCount: 0,
          totalNowShowingWithoutShowtimes: 0,
        };
      }

      const nowIds = new Set(nowShowingMovies.map((m) => m.id));
      const showtimeMap = new Map(
        (this.mockStore.showtimes || []).map((st) => [String(st.id || st._id), st])
      );
      const bookingMap = new Map(
        (this.mockStore.bookings || []).map((b) => [String(b.id || b._id || b.bookingId), b])
      );

      showtimeSummaryByMovie = await this.getUpcomingShowtimeSummaryByMovie(
        { ...ctx, now },
        [...nowIds]
      );

      // Group confirmed tickets by movie + booking so discountAmount is subtracted once per booking
      const groups = new Map();
      for (const t of this.mockStore.tickets || []) {
        if (!confirmedStatuses.includes(t.status)) continue;
        const st = showtimeMap.get(String(t.showtimeId || t.showtime));
        if (!st) continue;
        const movieId = String(st.movieId || st.movie);
        if (!nowIds.has(movieId)) continue;

        const bookingKey = t.bookingId || t.booking ? String(t.bookingId || t.booking) : `single-${t.id || t.seatId || Math.random()}`;
        const gKey = `${movieId}::${bookingKey}`;
        if (!groups.has(gKey)) {
          const bk = bookingMap.get(bookingKey);
          groups.set(gKey, {
            movieId,
            ticketCount: 0,
            basePrice: Number(st.basePrice) || 0,
            discountAmount: Number(bk?.discountAmount) || 0,
          });
        }
        groups.get(gKey).ticketCount += 1;
      }

      for (const g of groups.values()) {
        const netRevenue = Math.max(0, g.ticketCount * g.basePrice - g.discountAmount);
        const cur = statsByMovieId.get(g.movieId) || { ticketRevenue: 0, ticketsSold: 0 };
        cur.ticketRevenue += netRevenue;
        cur.ticketsSold += g.ticketCount;
        statsByMovieId.set(g.movieId, cur);
      }
    } else {
      const movieDocs = await Movie.find({ status: MovieStatus.NOW_SHOWING })
        .populate('genres')
        .lean();
      nowShowingMovies = movieDocs.map(mapMovie);
      if (nowShowingMovies.length === 0) {
        return {
          movies: [],
          hasSalesData: false,
          soldMoviesCount: 0,
          totalNowShowingWithoutShowtimes: 0,
        };
      }

      const movieObjectIds = movieDocs.map((m) => m._id);
      const [aggRows, stSummary] = await Promise.all([
        Ticket.aggregate([
          { $match: { status: { $in: confirmedStatuses } } },
          { $lookup: { from: 'showtimes', localField: 'showtime', foreignField: '_id', as: 'st' } },
          { $unwind: '$st' },
          { $match: { 'st.movie': { $in: movieObjectIds } } },
          { $lookup: { from: 'bookings', localField: 'booking', foreignField: '_id', as: 'b' } },
          { $unwind: { path: '$b', preserveNullAndEmptyArrays: true } },
          {
            $group: {
              _id: { movie: '$st.movie', booking: '$booking' },
              ticketCount: { $sum: 1 },
              basePrice: { $first: '$st.basePrice' },
              discountAmount: { $first: '$b.discountAmount' },
            },
          },
          {
            $project: {
              ticketCount: 1,
              netTicketRevenue: {
                $max: [
                  0,
                  {
                    $subtract: [
                      { $multiply: ['$ticketCount', { $ifNull: ['$basePrice', 0] }] },
                      { $ifNull: ['$discountAmount', 0] },
                    ],
                  },
                ],
              },
            },
          },
          {
            $group: {
              _id: '$_id.movie',
              ticketRevenue: { $sum: '$netTicketRevenue' },
              ticketsSold: { $sum: '$ticketCount' },
            },
          },
        ]),
        this.getUpcomingShowtimeSummaryByMovie({ ...ctx, now }, movieObjectIds),
      ]);

      for (const row of aggRows) {
        statsByMovieId.set(row._id.toString(), {
          ticketRevenue: Number(row.ticketRevenue) || 0,
          ticketsSold: Number(row.ticketsSold) || 0,
        });
      }
      showtimeSummaryByMovie = stSummary;
    }

    const getEffectiveDateTs = (m) => {
      if (m.releaseDate) {
        const ts = new Date(m.releaseDate).getTime();
        if (Number.isFinite(ts)) return ts;
      }
      return m.latestShowtimeTs || 0;
    };

    const compareRanked = (a, b) => {
      if (b.ticketRevenue !== a.ticketRevenue) return b.ticketRevenue - a.ticketRevenue;
      if (b.ticketsSold !== a.ticketsSold) return b.ticketsSold - a.ticketsSold;
      const dateDiff = getEffectiveDateTs(b) - getEffectiveDateTs(a);
      if (dateDiff !== 0) return dateDiff;
      const stDiff = (b.latestShowtimeTs || 0) - (a.latestShowtimeTs || 0);
      if (stDiff !== 0) return stDiff;
      const createdDiff = new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
      if (createdDiff !== 0) return createdDiff;
      return (Number(b.averageRating) || 0) - (Number(a.averageRating) || 0);
    };

    const enriched = nowShowingMovies.map((m) => {
      const stat = statsByMovieId.get(m.id) || { ticketRevenue: 0, ticketsSold: 0 };
      const st = showtimeSummaryByMovie.get(m.id);
      const upcomingShowtimeCount = st?.upcomingShowtimeCount || 0;
      return {
        ...m,
        ticketRevenue: stat.ticketRevenue,
        ticketsSold: stat.ticketsSold,
        upcomingShowtimeCount,
        hasUpcomingShowtimes: upcomingShowtimeCount > 0,
        earliestShowtimeTs: st?.earliestShowtimeTs || null,
        latestShowtimeTs: st?.latestShowtimeTs || 0,
        hasSales: stat.ticketRevenue > 0 || stat.ticketsSold > 0,
      };
    });

    const totalNowShowingWithoutShowtimes = enriched.filter(
      (m) => m.upcomingShowtimeCount === 0
    ).length;
    const eligible = onlyWithShowtimes
      ? enriched.filter((m) => m.upcomingShowtimeCount > 0)
      : enriched;

    const ranked = eligible.sort(compareRanked).map((m, idx) => ({ ...m, rank: idx + 1 }));
    const soldMoviesCount = ranked.filter((m) => m.hasSales).length;

    return {
      movies: ranked,
      hasSalesData: soldMoviesCount > 0,
      soldMoviesCount,
      totalNowShowingWithoutShowtimes,
    };
  }

  /**
   * Read-only ranking of Top N NOW_SHOWING movies by net confirmed ticket revenue
   * (excluding combo concessions and excluding PENDING/CANCELLED bookings).
   * Falls back to newest released/scheduled NOW_SHOWING movies when no tickets have been sold yet.
   */
  async getTopHotMovies(limit = 5, ctx = { now: new Date() }) {
    const safeLimit = Math.max(1, Math.min(Number(limit) || 5, 10));
    const { movies, hasSalesData, soldMoviesCount } = await this.getRankedNowShowingMovies(ctx);
    if (movies.length === 0) {
      return { rankingMode: 'EMPTY', hasSalesData: false, soldMoviesCount: 0, movies: [] };
    }
    return {
      rankingMode: hasSalesData ? 'TOP_REVENUE' : 'NEWEST_RELEASED',
      hasSalesData,
      soldMoviesCount,
      movies: movies.slice(0, safeLimit),
    };
  }

  #hydrateMockShowtime(st) {
    const movie = (this.mockStore.movies || []).find((m) => String(m.id) === String(st.movieId || st.movie));
    const cinema = (this.mockStore.cinemas || []).find((c) => String(c.id) === String(st.cinemaId || st.cinema));
    const room = (this.mockStore.rooms || []).find((r) => String(r.id) === String(st.roomId || st.room));
    return {
      ...st,
      movie: movie || st.movie,
      cinema: cinema || st.cinema,
      room: room || st.room,
    };
  }

  #listFromMock(entity, filters, limit, now) {
    switch (entity) {
      case 'Movie': {
        let rows = (this.mockStore.movies || [])
          .filter((m) =>
            filters.status
              ? m.status === filters.status
              : [MovieStatus.NOW_SHOWING, MovieStatus.COMING_SOON].includes(m.status)
          )
          .map(mapMovie);
        if (filters.genre) {
          const target = normalizeSimple(filters.genre);
          rows = rows.filter((m) => m.genres.some((g) => normalizeSimple(g) === target));
        }
        return rows.slice(0, limit);
      }
      case 'Cinema':
        return (this.mockStore.cinemas || [])
          .filter((c) => c.status === CinemaStatus.ACTIVE)
          .map(mapCinema)
          .slice(0, limit);
      case 'Combo':
        return (this.mockStore.combos || [])
          .map(mapCombo)
          .filter((c) => c.isActive)
          .slice(0, limit);
      case 'Voucher':
        return (this.mockStore.vouchers || [])
          .map(mapVoucher)
          .filter((v) => v.status === VoucherStatus.ACTIVE)
          .filter((v) => !v.endTime || new Date(v.endTime) >= now)
          .filter((v) => v.usageLimit === 0 || v.usedCount < v.usageLimit)
          .slice(0, limit);
      case 'Showtime': {
        let rows = (this.mockStore.showtimes || [])
          .filter((st) => st.status === ShowtimeStatus.AVAILABLE && new Date(st.startTime) > now)
          .map((st) => mapShowtime(this.#hydrateMockShowtime(st)));
        if (filters.movieId) rows = rows.filter((st) => st.movieId === String(filters.movieId));
        if (filters.cinemaId) rows = rows.filter((st) => st.cinemaId === String(filters.cinemaId));
        if (filters.date) rows = rows.filter((st) => st.date === filters.date);
        if (filters.fromTime) rows = rows.filter((st) => st.time >= filters.fromTime);
        if (filters.toTime) rows = rows.filter((st) => st.time <= filters.toTime);
        if (filters.movieQuery && !filters.movieId) {
          const matches = fuzzyFind(filters.movieQuery, rows, (r) => [r.movieTitle], { limit: 50, minScore: 0.7 });
          const ids = new Set(matches.map((m) => m.item.id));
          rows = rows.filter((r) => ids.has(r.id));
        }
        if (filters.cinemaQuery && !filters.cinemaId) {
          const matches = fuzzyFind(filters.cinemaQuery, rows, (r) => [r.cinemaName, r.cinemaAddress], { limit: 50, minScore: 0.65 });
          const ids = new Set(matches.map((m) => m.item.id));
          rows = rows.filter((r) => ids.has(r.id));
        }
        rows.sort((a, b) => new Date(a.startTime) - new Date(b.startTime));
        return rows.slice(0, limit).map((st) => {
          const roomSeats = (this.mockStore.seats || []).filter((s) => String(s.roomId || s.room) === st.roomId);
          const booked = (this.mockStore.tickets || []).filter(
            (t) =>
              String(t.showtimeId || t.showtime) === st.id &&
              [TicketStatus.CONFIRMED, TicketStatus.ISSUED, TicketStatus.USED].includes(t.status)
          ).length;
          return {
            ...st,
            totalSeats: roomSeats.length,
            availableSeats: Math.max(0, roomSeats.length - booked),
          };
        });
      }
      default:
        return [];
    }
  }
}
