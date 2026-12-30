import Booking from '../models/Booking.js';
import Ticket from '../models/Ticket.js';
import Showtime from '../models/Showtime.js';
import { BookingStatus, ShowtimeStatus, TicketStatus } from '../constants/enums.js';
import { formatVietnamDate, formatVietnamTime } from '../utils/dateFilter.util.js';

const ACTIVE_TICKET_STATUSES = [
  TicketStatus.PENDING,
  TicketStatus.CONFIRMED,
  TicketStatus.ISSUED,
  TicketStatus.USED,
];

const SOLD_TICKET_STATUSES = [
  TicketStatus.CONFIRMED,
  TicketStatus.ISSUED,
  TicketStatus.USED,
];

const pad2 = (n) => String(n).padStart(2, '0');

const getDaysInMonth = (year, month) => new Date(Date.UTC(year, month, 0)).getUTCDate();

const resolvePeriodRange = ({ filterType = 'MONTH', year, month, quarter } = {}) => {
  const nowVn = new Date(Date.now() + 7 * 60 * 60 * 1000);
  const resolvedType = ['MONTH', 'QUARTER', 'YEAR'].includes(String(filterType).toUpperCase())
    ? String(filterType).toUpperCase()
    : 'MONTH';
  const resolvedYear = Number(year) || nowVn.getUTCFullYear();
  const resolvedMonth = Math.min(12, Math.max(1, Number(month) || nowVn.getUTCMonth() + 1));
  const resolvedQuarter = Math.min(4, Math.max(1, Number(quarter) || Math.ceil(resolvedMonth / 3)));

  if (resolvedType === 'YEAR') {
    return {
      filterType: 'YEAR',
      year: resolvedYear,
      month: null,
      quarter: null,
      start: new Date(`${resolvedYear}-01-01T00:00:00.000+07:00`),
      end: new Date(`${resolvedYear + 1}-01-01T00:00:00.000+07:00`),
    };
  }

  if (resolvedType === 'QUARTER') {
    const startMonth = (resolvedQuarter - 1) * 3 + 1;
    const endMonthExclusive = startMonth + 3;
    const endYear = endMonthExclusive > 12 ? resolvedYear + 1 : resolvedYear;
    const endMonth = endMonthExclusive > 12 ? 1 : endMonthExclusive;
    return {
      filterType: 'QUARTER',
      year: resolvedYear,
      month: null,
      quarter: resolvedQuarter,
      startMonth,
      start: new Date(`${resolvedYear}-${pad2(startMonth)}-01T00:00:00.000+07:00`),
      end: new Date(`${endYear}-${pad2(endMonth)}-01T00:00:00.000+07:00`),
    };
  }

  const nextMonth = resolvedMonth === 12 ? 1 : resolvedMonth + 1;
  const nextYear = resolvedMonth === 12 ? resolvedYear + 1 : resolvedYear;
  return {
    filterType: 'MONTH',
    year: resolvedYear,
    month: resolvedMonth,
    quarter: null,
    daysInMonth: getDaysInMonth(resolvedYear, resolvedMonth),
    start: new Date(`${resolvedYear}-${pad2(resolvedMonth)}-01T00:00:00.000+07:00`),
    end: new Date(`${nextYear}-${pad2(nextMonth)}-01T00:00:00.000+07:00`),
  };
};

const formatDisplayDate = (date) => {
  if (!date) return '—';
  const [y, m, d] = formatVietnamDate(new Date(date)).split('-');
  return `${d}/${m}/${y}`;
};

export const getBookingOverview = async (params = {}) => {
  const range = resolvePeriodRange(params);

  const [confirmedAgg, showtimesInPeriod] = await Promise.all([
    Booking.aggregate([
      {
        $match: {
          status: BookingStatus.CONFIRMED,
          bookingDate: { $gte: range.start, $lt: range.end },
        },
      },
      {
        $lookup: {
          from: 'tickets',
          let: { bookingId: '$_id' },
          pipeline: [
            {
              $match: {
                $expr: { $eq: ['$booking', '$$bookingId'] },
                status: { $ne: TicketStatus.CANCELLED },
              },
            },
            { $count: 'count' },
          ],
          as: 'ticketAgg',
        },
      },
      {
        $group: {
          _id: null,
          totalRevenue: { $sum: { $ifNull: ['$totalAmount', 0] } },
          totalTicketsSold: {
            $sum: { $ifNull: [{ $arrayElemAt: ['$ticketAgg.count', 0] }, 0] },
          },
        },
      },
    ]),
    Showtime.find({
      startTime: { $gte: range.start, $lt: range.end },
      status: { $ne: ShowtimeStatus.CANCELLED },
    })
      .select('_id room')
      .populate('room', 'seatCount')
      .lean(),
  ]);

  const totalRevenue = confirmedAgg[0]?.totalRevenue || 0;
  const totalTicketsSold = confirmedAgg[0]?.totalTicketsSold || 0;

  let fillRate = 0;
  if (showtimesInPeriod.length > 0) {
    const totalCapacity = showtimesInPeriod.reduce(
      (sum, st) => sum + (Number(st.room?.seatCount) || 0),
      0
    );
    if (totalCapacity > 0) {
      const showtimeIds = showtimesInPeriod.map((st) => st._id);
      const soldSeats = await Ticket.countDocuments({
        showtime: { $in: showtimeIds },
        status: { $in: SOLD_TICKET_STATUSES },
      });
      fillRate = Math.min(100, Number(((soldSeats / totalCapacity) * 100).toFixed(1)));
    }
  }

  return {
    totalTicketsSold,
    totalRevenue,
    fillRate,
    filterType: range.filterType,
    year: range.year,
    month: range.month,
    quarter: range.quarter,
  };
};

export const getBookingsByMovie = async (params = {}) => {
  const range = resolvePeriodRange(params);
  const limit = Math.min(50, Math.max(1, Number(params.limit) || 10));

  const rows = await Booking.aggregate([
    {
      $match: {
        status: BookingStatus.CONFIRMED,
        bookingDate: { $gte: range.start, $lt: range.end },
      },
    },
    {
      $lookup: {
        from: 'tickets',
        let: { bookingId: '$_id' },
        pipeline: [
          {
            $match: {
              $expr: { $eq: ['$booking', '$$bookingId'] },
              status: { $ne: TicketStatus.CANCELLED },
            },
          },
          { $count: 'count' },
        ],
        as: 'ticketAgg',
      },
    },
    {
      $lookup: {
        from: 'showtimes',
        localField: 'showtime',
        foreignField: '_id',
        as: 'st',
      },
    },
    { $unwind: '$st' },
    {
      $lookup: {
        from: 'movies',
        localField: 'st.movie',
        foreignField: '_id',
        as: 'm',
      },
    },
    { $unwind: '$m' },
    {
      $group: {
        _id: '$m._id',
        movieTitle: { $first: '$m.title' },
        posterUrl: { $first: '$m.images' },
        ticketCount: {
          $sum: { $ifNull: [{ $arrayElemAt: ['$ticketAgg.count', 0] }, 0] },
        },
        revenue: { $sum: { $ifNull: ['$totalAmount', 0] } },
      },
    },
    { $sort: { ticketCount: -1, revenue: -1 } },
    { $limit: limit },
  ]);

  return rows.map((row) => ({
    movieId: row._id.toString(),
    movieTitle: row.movieTitle || 'Không rõ',
    posterUrl: row.posterUrl || null,
    ticketCount: row.ticketCount || 0,
    revenue: row.revenue || 0,
  }));
};

export const getBookingTrend = async (params = {}) => {
  const range = resolvePeriodRange(params);
  const groupUnit =
    range.filterType === 'MONTH'
      ? { $dayOfMonth: { date: '$bookingDate', timezone: '+07:00' } }
      : { $month: { date: '$bookingDate', timezone: '+07:00' } };

  const rows = await Booking.aggregate([
    {
      $match: {
        status: BookingStatus.CONFIRMED,
        bookingDate: { $gte: range.start, $lt: range.end },
      },
    },
    {
      $lookup: {
        from: 'tickets',
        let: { bookingId: '$_id' },
        pipeline: [
          {
            $match: {
              $expr: { $eq: ['$booking', '$$bookingId'] },
              status: { $ne: TicketStatus.CANCELLED },
            },
          },
          { $count: 'count' },
        ],
        as: 'ticketAgg',
      },
    },
    {
      $group: {
        _id: groupUnit,
        ticketCount: {
          $sum: { $ifNull: [{ $arrayElemAt: ['$ticketAgg.count', 0] }, 0] },
        },
        revenue: { $sum: { $ifNull: ['$totalAmount', 0] } },
      },
    },
  ]);

  const bucketMap = new Map(
    rows.map((r) => [r._id, { ticketCount: r.ticketCount || 0, revenue: r.revenue || 0 }])
  );

  if (range.filterType === 'MONTH') {
    const data = [];
    for (let day = 1; day <= range.daysInMonth; day++) {
      const entry = bucketMap.get(day) || { ticketCount: 0, revenue: 0 };
      data.push({
        label: pad2(day),
        ticketCount: entry.ticketCount,
        revenue: entry.revenue,
      });
    }
    return data;
  }

  if (range.filterType === 'QUARTER') {
    const data = [];
    for (let offset = 0; offset < 3; offset++) {
      const m = range.startMonth + offset;
      const entry = bucketMap.get(m) || { ticketCount: 0, revenue: 0 };
      data.push({
        label: `Tháng ${m}`,
        ticketCount: entry.ticketCount,
        revenue: entry.revenue,
      });
    }
    return data;
  }

  const data = [];
  for (let m = 1; m <= 12; m++) {
    const entry = bucketMap.get(m) || { ticketCount: 0, revenue: 0 };
    data.push({
      label: `T${m}`,
      ticketCount: entry.ticketCount,
      revenue: entry.revenue,
    });
  }
  return data;
};

export const getAllBookings = async (params = {}) => {
  const range = resolvePeriodRange(params);
  const filter = {
    bookingDate: { $gte: range.start, $lt: range.end },
  };
  if (params.status && params.status !== 'ALL') {
    filter.status = params.status;
  }

  const limit = Math.min(500, Math.max(1, Number(params.limit) || 200));
  const bookings = await Booking.find(filter)
    .populate('customer', 'fullName email')
    .populate({
      path: 'showtime',
      populate: [
        { path: 'movie', select: 'title' },
        { path: 'cinema', select: 'name' },
        { path: 'room', select: 'name roomCode' },
      ],
    })
    .sort({ bookingDate: -1 })
    .limit(limit)
    .lean();

  if (bookings.length === 0) return [];

  const bookingIds = bookings.map((b) => b._id);
  const tickets = await Ticket.find({
    booking: { $in: bookingIds },
    status: { $in: [...ACTIVE_TICKET_STATUSES, TicketStatus.CANCELLED] },
  })
    .populate('seat', 'rowLabel columnNumber')
    .lean();

  const ticketsByBooking = new Map();
  for (const ticket of tickets) {
    const key = ticket.booking?.toString();
    if (!key) continue;
    if (!ticketsByBooking.has(key)) ticketsByBooking.set(key, []);
    ticketsByBooking.get(key).push(ticket);
  }

  return bookings.map((booking) => {
    const id = booking._id.toString();
    const bookingTickets = ticketsByBooking.get(id) || [];
    const seatLabels = bookingTickets
      .map((t) =>
        t.seat?.rowLabel && t.seat?.columnNumber != null
          ? `${t.seat.rowLabel}${t.seat.columnNumber}`
          : null
      )
      .filter(Boolean)
      .sort();
    const confirmationCode =
      bookingTickets.find((t) => t.confirmationCode)?.confirmationCode ||
      `BK-${id.slice(-8).toUpperCase()}`;

    const st = booking.showtime;
    const showStart = st?.startTime ? formatVietnamTime(new Date(st.startTime)) : '—';
    const showEnd = st?.endTime ? formatVietnamTime(new Date(st.endTime)) : '';
    const bookingCreatedAt = booking.bookingDate ? new Date(booking.bookingDate) : null;

    return {
      bookingId: id,
      bookingCode: confirmationCode,
      customerName: booking.customer?.fullName || 'Khách vãng lai',
      customerEmail: booking.customer?.email || '',
      movieTitle: st?.movie?.title || '—',
      cinemaName: st?.cinema?.name || '—',
      roomName: st?.room?.name || st?.room?.roomCode || '—',
      showtime: showEnd ? `${showStart} - ${showEnd}` : showStart,
      showDate: formatDisplayDate(st?.startTime),
      ticketCount: bookingTickets.length,
      totalAmount: Number(booking.totalAmount) || 0,
      status: booking.status,
      createdAt: bookingCreatedAt ? bookingCreatedAt.toISOString() : null,
      bookingDate: bookingCreatedAt
        ? `${formatDisplayDate(bookingCreatedAt)} ${formatVietnamTime(bookingCreatedAt)}`
        : '—',
      seatLabels,
    };
  });
};
