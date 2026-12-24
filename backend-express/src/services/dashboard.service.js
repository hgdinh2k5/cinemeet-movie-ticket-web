import Payment from '../models/Payment.js';
import Booking from '../models/Booking.js';
import Ticket from '../models/Ticket.js';
import Customer from '../models/Customer.js';
import Movie from '../models/Movie.js';
import Showtime from '../models/Showtime.js';
import Admin from '../models/Admin.js';
import Staff from '../models/Staff.js';
import { BookingStatus, MovieStatus, PaymentStatus, Role } from '../constants/enums.js';
import ApiError from '../utils/apiError.util.js';

const TOP_LIMIT = 10;

const pad2 = (n) => String(n).padStart(2, '0');
const formatDate = (date) =>
  `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;

const startOfDay = (date) => {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
};

const addDays = (date, days) => {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
};

const resolveDateRange = (period = 'LAST_30_DAYS', fromDate, toDate) => {
  const today = startOfDay(new Date());

  switch (String(period).toUpperCase()) {
    case 'TODAY':
      return { from: today, to: today };
    case 'LAST_7_DAYS':
      return { from: addDays(today, -6), to: today };
    case 'LAST_30_DAYS':
      return { from: addDays(today, -29), to: today };
    case 'MONTH':
      return { from: new Date(today.getFullYear(), today.getMonth(), 1), to: today };
    case 'YEAR':
      return { from: new Date(today.getFullYear(), 0, 1), to: today };
    case 'CUSTOM': {
      if (!fromDate || !toDate) {
        throw new ApiError(400, 'fromDate và toDate là bắt buộc với bộ lọc CUSTOM');
      }
      const from = startOfDay(new Date(fromDate));
      const to = startOfDay(new Date(toDate));
      if (from > to) {
        throw new ApiError(400, 'fromDate phải nhỏ hơn hoặc bằng toDate');
      }
      return { from, to };
    }
    default:
      return { from: addDays(today, -29), to: today };
  }
};

// Cache đơn giản trong bộ nhớ tương tự @Cacheable("dashboardSlowStats")
let cachedSlowStats = null;
let cacheExpiry = 0;

export const evictSlowStatsCache = () => {
  cachedSlowStats = null;
  cacheExpiry = 0;
};

export const getSlowStats = async () => {
  if (cachedSlowStats && Date.now() < cacheExpiry) {
    return cachedSlowStats;
  }

  const [
    totalTicketsSold,
    totalBookings,
    totalCustomers,
    moviesNowShowing,
    adminCount,
    staffCount,
  ] = await Promise.all([
    Ticket.countDocuments(),
    Booking.countDocuments({ status: BookingStatus.CONFIRMED }),
    Customer.countDocuments(),
    Movie.countDocuments({ status: MovieStatus.NOW_SHOWING }),
    Admin.countDocuments({ role: Role.ADMIN }),
    Staff.countDocuments(),
  ]);

  cachedSlowStats = {
    totalTicketsSold,
    totalBookings,
    totalCustomers,
    moviesNowShowing,
    totalEmployees: adminCount + staffCount,
  };
  cacheExpiry = Date.now() + 60 * 1000;
  return cachedSlowStats;
};

const safeRevenue = async (start, end) => {
  const res = await Payment.aggregate([
    {
      $match: {
        status: PaymentStatus.PAID,
        paidAt: { $gte: start, $lt: end },
      },
    },
    { $group: { _id: null, total: { $sum: '$amount' } } },
  ]);
  return res[0]?.total || 0;
};

export const getOverview = async ({ period = 'LAST_30_DAYS', fromDate, toDate }) => {
  const range = resolveDateRange(period, fromDate, toDate);
  const start = startOfDay(range.from);
  const end = addDays(range.to, 1);

  const [revenue, showtimesCount, slowStats] = await Promise.all([
    safeRevenue(start, end),
    Showtime.countDocuments({ startTime: { $gte: start, $lt: end } }),
    getSlowStats(),
  ]);

  return {
    revenueToday: revenue,
    revenueThisWeek: revenue,
    revenueThisMonth: revenue,
    revenueThisYear: revenue,
    totalTicketsSold: slowStats.totalTicketsSold,
    totalBookings: slowStats.totalBookings,
    totalCustomers: slowStats.totalCustomers,
    moviesNowShowing: slowStats.moviesNowShowing,
    showtimesToday: showtimesCount,
    totalEmployees: slowStats.totalEmployees,
  };
};

const buildMonthlyRevenue = async (start, end) => {
  const rows = await Payment.aggregate([
    {
      $match: {
        status: PaymentStatus.PAID,
        paidAt: { $gte: start, $lt: end },
      },
    },
    {
      $group: {
        _id: {
          year: { $year: { date: '$paidAt', timezone: '+07:00' } },
          month: { $month: { date: '$paidAt', timezone: '+07:00' } },
        },
        revenue: { $sum: '$amount' },
      },
    },
  ]);

  const revenueMap = new Map();
  for (const row of rows) {
    revenueMap.set(`${row._id.year}-${row._id.month}`, row.revenue || 0);
  }

  const items = [];
  let cursorYear = start.getFullYear();
  let cursorMonth = start.getMonth() + 1;
  const lastDate = addDays(end, -1);
  const lastYear = lastDate.getFullYear();
  const lastMonth = lastDate.getMonth() + 1;

  while (cursorYear < lastYear || (cursorYear === lastYear && cursorMonth <= lastMonth)) {
    const key = `${cursorYear}-${cursorMonth}`;
    items.push({
      year: cursorYear,
      month: cursorMonth,
      label: `${pad2(cursorMonth)}/${cursorYear}`,
      revenue: revenueMap.get(key) || 0,
    });
    cursorMonth += 1;
    if (cursorMonth > 12) {
      cursorMonth = 1;
      cursorYear += 1;
    }
  }

  return items;
};

const buildRevenueByDay = async (start, end) => {
  const rows = await Payment.aggregate([
    {
      $match: {
        status: PaymentStatus.PAID,
        paidAt: { $gte: start, $lt: end },
      },
    },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: '$paidAt', timezone: '+07:00' } },
        revenue: { $sum: '$amount' },
      },
    },
  ]);

  const revenueMap = new Map(rows.map((r) => [r._id, r.revenue || 0]));
  const items = [];
  let cursor = new Date(start);
  const endDate = addDays(end, -1);

  while (cursor <= endDate) {
    const dateStr = formatDate(cursor);
    items.push({
      date: dateStr,
      revenue: revenueMap.get(dateStr) || 0,
    });
    cursor = addDays(cursor, 1);
  }

  return items;
};

const buildTopMoviesByRevenue = async (start, end) => {
  const rows = await Payment.aggregate([
    { $match: { status: PaymentStatus.PAID, paidAt: { $gte: start, $lt: end } } },
    { $lookup: { from: 'bookings', localField: 'booking', foreignField: '_id', as: 'b' } },
    { $unwind: '$b' },
    { $lookup: { from: 'showtimes', localField: 'b.showtime', foreignField: '_id', as: 'st' } },
    { $unwind: '$st' },
    { $lookup: { from: 'movies', localField: 'st.movie', foreignField: '_id', as: 'm' } },
    { $unwind: '$m' },
    {
      $group: {
        _id: '$m._id',
        movieTitle: { $first: '$m.title' },
        revenue: { $sum: '$amount' },
      },
    },
    { $sort: { revenue: -1 } },
    { $limit: TOP_LIMIT },
  ]);

  return rows.map((r) => ({
    movieId: r._id.toString(),
    movieTitle: r.movieTitle,
    revenue: r.revenue || 0,
  }));
};

const buildTopMoviesByTickets = async (start, end) => {
  const rows = await Ticket.aggregate([
    { $match: { createdAt: { $gte: start, $lt: end } } },
    { $lookup: { from: 'showtimes', localField: 'showtime', foreignField: '_id', as: 'st' } },
    { $unwind: '$st' },
    { $lookup: { from: 'movies', localField: 'st.movie', foreignField: '_id', as: 'm' } },
    { $unwind: '$m' },
    {
      $group: {
        _id: '$m._id',
        movieTitle: { $first: '$m.title' },
        ticketCount: { $sum: 1 },
      },
    },
    { $sort: { ticketCount: -1 } },
    { $limit: TOP_LIMIT },
  ]);

  return rows.map((r) => ({
    movieId: r._id.toString(),
    movieTitle: r.movieTitle,
    ticketCount: r.ticketCount || 0,
  }));
};

const buildRevenueByCinema = async (start, end) => {
  const rows = await Payment.aggregate([
    { $match: { status: PaymentStatus.PAID, paidAt: { $gte: start, $lt: end } } },
    { $lookup: { from: 'bookings', localField: 'booking', foreignField: '_id', as: 'b' } },
    { $unwind: '$b' },
    { $lookup: { from: 'showtimes', localField: 'b.showtime', foreignField: '_id', as: 'st' } },
    { $unwind: '$st' },
    { $lookup: { from: 'cinemas', localField: 'st.cinema', foreignField: '_id', as: 'c' } },
    { $unwind: '$c' },
    {
      $group: {
        _id: '$c._id',
        cinemaName: { $first: '$c.name' },
        revenue: { $sum: '$amount' },
      },
    },
    { $sort: { revenue: -1 } },
  ]);

  return rows.map((r) => ({
    cinemaId: r._id.toString(),
    cinemaName: r.cinemaName,
    revenue: r.revenue || 0,
  }));
};

const buildTicketsSoldByDay = async (start, end) => {
  const rows = await Ticket.aggregate([
    { $match: { createdAt: { $gte: start, $lt: end } } },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: '+07:00' } },
        ticketCount: { $sum: 1 },
      },
    },
  ]);

  const ticketMap = new Map(rows.map((r) => [r._id, r.ticketCount || 0]));
  const items = [];
  let cursor = new Date(start);
  const endDate = addDays(end, -1);

  while (cursor <= endDate) {
    const dateStr = formatDate(cursor);
    items.push({
      date: dateStr,
      ticketCount: ticketMap.get(dateStr) || 0,
    });
    cursor = addDays(cursor, 1);
  }

  return items;
};

const buildRevenueByHour = async (start, end) => {
  const rows = await Payment.aggregate([
    { $match: { status: PaymentStatus.PAID, paidAt: { $gte: start, $lt: end } } },
    {
      $group: {
        _id: { $hour: { date: '$paidAt', timezone: '+07:00' } },
        revenue: { $sum: '$amount' },
      },
    },
  ]);

  const hourMap = new Map(rows.map((r) => [r._id, r.revenue || 0]));
  const items = [];
  for (let hour = 0; hour < 24; hour++) {
    items.push({
      hour,
      label: `${pad2(hour)}:00`,
      revenue: hourMap.get(hour) || 0,
    });
  }
  return items;
};

export const getCharts = async ({ period = 'LAST_30_DAYS', fromDate, toDate }) => {
  const range = resolveDateRange(period, fromDate, toDate);
  const chartStart = startOfDay(range.from);
  const chartEnd = addDays(range.to, 1);

  const monthlyStart = new Date(range.to.getFullYear(), range.to.getMonth() - 11, 1);
  const monthlyEnd = new Date(range.to.getFullYear(), range.to.getMonth() + 1, 1);

  const [
    monthlyRevenue,
    revenueByDay,
    topMoviesByRevenue,
    topMoviesByTickets,
    revenueByCinema,
    ticketsSoldByDay,
    revenueByHour,
  ] = await Promise.all([
    buildMonthlyRevenue(monthlyStart, monthlyEnd),
    buildRevenueByDay(chartStart, chartEnd),
    buildTopMoviesByRevenue(chartStart, chartEnd),
    buildTopMoviesByTickets(chartStart, chartEnd),
    buildRevenueByCinema(chartStart, chartEnd),
    buildTicketsSoldByDay(chartStart, chartEnd),
    buildRevenueByHour(chartStart, chartEnd),
  ]);

  return {
    period: String(period).toUpperCase(),
    fromDate: formatDate(range.from),
    toDate: formatDate(range.to),
    monthlyRevenue,
    revenueByDay,
    topMoviesByRevenue,
    topMoviesByTickets,
    revenueByCinema,
    ticketsSoldByDay,
    revenueByHour,
  };
};