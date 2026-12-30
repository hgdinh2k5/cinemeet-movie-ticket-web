import Showtime from '../models/Showtime.js';
import Movie from '../models/Movie.js';
import Cinema from '../models/Cinema.js';
import Room from '../models/Room.js';
import Seat from '../models/Seat.js';
import Booking from '../models/Booking.js';
import BookingCombo from '../models/BookingCombo.js';
import Ticket from '../models/Ticket.js';
import SeatHold from '../models/SeatHold.js';
import Notification from '../models/Notification.js';
import {
  BookingStatus,
  CinemaStatus,
  ComboFulfillmentStatus,
  MovieStatus,
  NotificationType,
  RoomStatus,
  SeatStatus,
  ShowtimeStatus,
  TicketStatus,
} from '../constants/enums.js';
import { showtimeFactory } from '../patterns/factory/showtimeFactory.js';
import {
  buildDateRangeFilter,
  formatVietnamDate,
  formatVietnamTime,
  parseVietnamDateTime,
} from '../utils/dateFilter.util.js';
import {
  getPriceBySeatType,
  normalizeSeatSurcharges,
} from '../utils/seatPricing.util.js';
import ApiError from '../utils/apiError.util.js';

const ROOM_BUFFER_MINUTES = 15;
const OPERATING_OPEN_HOUR = 8;
const DEFAULT_ROUND_MINUTES = 15;
const ALLOWED_ROUND_MINUTES = new Set([1, 5, 10, 15, 30]);
const MAX_BULK_DAYS = 31;
const MAX_BULK_ITEMS = 200;

const normalizeRoundMinutes = (val, fallback = DEFAULT_ROUND_MINUTES) => {
  const num = Number(val);
  return ALLOWED_ROUND_MINUTES.has(num) ? num : fallback;
};

const roundUpMinutes = (totalMinutes, step = DEFAULT_ROUND_MINUTES) => {
  if (step <= 1) return totalMinutes;
  return Math.ceil(totalMinutes / step) * step;
};

const roundUpDateToMinutes = (date, step = DEFAULT_ROUND_MINUTES) => {
  if (step <= 1) return new Date(date.getTime());
  const stepMs = step * 60 * 1000;
  return new Date(Math.ceil(date.getTime() / stepMs) * stepMs);
};

const getVietnamHour = (date) => {
  const shifted = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  return shifted.getUTCHours();
};

const getVietnamDayOfWeek = (dateStr) => {
  const d = new Date(`${dateStr}T12:00:00.000+07:00`);
  return d.getUTCDay();
};

const validateOperatingHours = (startTime) => {
  const hour = getVietnamHour(startTime);
  if (hour < OPERATING_OPEN_HOUR) {
    throw new ApiError(
      400,
      'Không thể tạo lịch chiếu bắt đầu trong khung 00:00 – 07:59 (giờ mở cửa từ 08:00 đến 23:59)'
    );
  }
};

const enumerateDateStrings = (fromDate, toDate) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(fromDate || '')) || !/^\d{4}-\d{2}-\d{2}$/.test(String(toDate || ''))) {
    throw new ApiError(400, 'Định dạng khoảng ngày không hợp lệ (YYYY-MM-DD)');
  }
  if (fromDate > toDate) {
    throw new ApiError(400, 'Ngày bắt đầu không được lớn hơn ngày kết thúc');
  }
  const dates = [];
  const start = new Date(`${fromDate}T12:00:00.000+07:00`);
  const end = new Date(`${toDate}T12:00:00.000+07:00`);
  for (let cur = new Date(start); cur <= end; cur.setUTCDate(cur.getUTCDate() + 1)) {
    dates.push(formatVietnamDate(cur));
    if (dates.length > MAX_BULK_DAYS) {
      throw new ApiError(400, `Mỗi lần xếp lịch hàng loạt tối đa ${MAX_BULK_DAYS} ngày`);
    }
  }
  return dates;
};

export const syncFinishedShowtimes = async () => {
  const now = new Date();
  await Promise.all([
    Showtime.updateMany(
      {
        status: {
          $in: [ShowtimeStatus.AVAILABLE, ShowtimeStatus.SOLD_OUT, ShowtimeStatus.ONGOING],
        },
        endTime: { $lte: now },
      },
      { $set: { status: ShowtimeStatus.FINISHED } }
    ),
    Showtime.updateMany(
      {
        status: { $in: [ShowtimeStatus.AVAILABLE, ShowtimeStatus.SOLD_OUT] },
        startTime: { $lte: now },
        endTime: { $gt: now },
      },
      { $set: { status: ShowtimeStatus.ONGOING } }
    ),
  ]);
};

export const syncShowtimeAvailability = async (showtimeId, session = null) => {
  const showtimeQuery = Showtime.findById(showtimeId);
  if (session) showtimeQuery.session(session);
  const showtime = await showtimeQuery;
  if (!showtime) return null;
  if ([ShowtimeStatus.CANCELLED, ShowtimeStatus.FINISHED].includes(showtime.status)) {
    return showtime.status;
  }
  const now = new Date();
  if (showtime.endTime && showtime.endTime <= now) {
    showtime.status = ShowtimeStatus.FINISHED;
    await showtime.save(session ? { session } : undefined);
    return showtime.status;
  }
  if (showtime.startTime && showtime.startTime <= now) {
    if (showtime.status !== ShowtimeStatus.ONGOING) {
      showtime.status = ShowtimeStatus.ONGOING;
      await showtime.save(session ? { session } : undefined);
    }
    return showtime.status;
  }

  const totalSeatsQuery = Seat.countDocuments({
    room: showtime.room,
    status: { $ne: SeatStatus.UNAVAILABLE },
  });
  const occupiedSeatsQuery = Ticket.distinct('seat', {
    showtime: showtime._id,
    status: {
      $in: [TicketStatus.PENDING, TicketStatus.CONFIRMED, TicketStatus.ISSUED, TicketStatus.USED],
    },
  });
  if (session) {
    totalSeatsQuery.session(session);
    occupiedSeatsQuery.session(session);
  }
  const [totalSeats, occupiedSeats] = await Promise.all([totalSeatsQuery, occupiedSeatsQuery]);
  if (totalSeats <= 0) return showtime.status;

  const nextStatus =
    occupiedSeats.length >= totalSeats ? ShowtimeStatus.SOLD_OUT : ShowtimeStatus.AVAILABLE;
  if (showtime.status !== nextStatus) {
    showtime.status = nextStatus;
    await showtime.save(session ? { session } : undefined);
  }
  return showtime.status;
};

const cascadeCancelShowtime = async (showtime) => {
  await SeatHold.deleteMany({ showtime: showtime._id });

  const pendingBookings = await Booking.find({
    showtime: showtime._id,
    status: BookingStatus.PENDING,
  }).select('_id');
  if (pendingBookings.length > 0) {
    const pendingIds = pendingBookings.map((b) => b._id);
    await Promise.all([
      Booking.updateMany(
        { _id: { $in: pendingIds }, status: BookingStatus.PENDING },
        { $set: { status: BookingStatus.CANCELLED } }
      ),
      Ticket.updateMany(
        { booking: { $in: pendingIds }, status: TicketStatus.PENDING },
        { $set: { status: TicketStatus.CANCELLED } }
      ),
      BookingCombo.updateMany(
        { booking: { $in: pendingIds } },
        { $set: { fulfillmentStatus: ComboFulfillmentStatus.CANCELLED } }
      ),
    ]);
  }

  const confirmedBookings = await Booking.find({
    showtime: showtime._id,
    status: BookingStatus.CONFIRMED,
  })
    .select('customer')
    .lean();

  const uniqueCustomerIds = [
    ...new Set(
      confirmedBookings.map((b) => (b.customer ? b.customer.toString() : null)).filter(Boolean)
    ),
  ];

  if (uniqueCustomerIds.length > 0) {
    const populated = await Showtime.findById(showtime._id)
      .populate('movie', 'title')
      .populate('cinema', 'name')
      .lean();
    const movieTitle = populated?.movie?.title || 'phim đã đặt';
    const cinemaName = populated?.cinema?.name || 'rạp chiếu';
    const startText = `${formatVietnamTime(showtime.startTime)} ngày ${formatVietnamDate(
      showtime.startTime
    )}`;
    await Notification.insertMany(
      uniqueCustomerIds.map((userId) => ({
        user: userId,
        type: NotificationType.SHOWTIME_CHANGED,
        title: 'Thông báo hủy suất chiếu',
        content: `Suất chiếu "${movieTitle}" lúc ${startText} tại ${cinemaName} đã bị hủy. Vui lòng liên hệ quầy hoặc bộ phận hỗ trợ để được hoàn tiền/đổi vé.`,
      }))
    );
  }
};

const hasRelatedData = async (showtimeId) => {
  const [b, t, sh] = await Promise.all([
    Booking.exists({ showtime: showtimeId }),
    Ticket.exists({ showtime: showtimeId }),
    SeatHold.exists({ showtime: showtimeId }),
  ]);
  return Boolean(b || t || sh);
};

const toResponse = (showtime, locked) => {
  const { movie, cinema, room } = showtime;

  return {
    id: showtime._id.toString(),
    movieId: movie?._id ? movie._id.toString() : null,
    movieTitle: movie?.title || '',
    movieDuration: movie?.duration ?? null,
    moviePosterUrl: movie?.images || null,
    cinemaId: cinema?._id ? cinema._id.toString() : null,
    cinemaName: cinema?.name || '',
    roomId: room?._id ? room._id.toString() : null,
    roomName: room?.name || '',
    roomCode: room?.roomCode || '',
    seatCount: room?.seatCount ?? null,
    startTime: showtime.startTime,
    endTime: showtime.endTime,
    basePrice: showtime.basePrice,
    seatSurcharges: normalizeSeatSurcharges(showtime.seatSurcharges),
    priceBySeatType: getPriceBySeatType(showtime),
    status: showtime.status,
    locked,
  };
};

const computeNextAvailableStart = async (
  roomId,
  referenceStart,
  durationMinutes,
  currentId = null,
  roundMinutes = DEFAULT_ROUND_MINUTES
) => {
  const step = normalizeRoundMinutes(roundMinutes, DEFAULT_ROUND_MINUTES);
  const dateStr = formatVietnamDate(referenceStart);
  const nextDayStr = formatVietnamDate(
    new Date(new Date(`${dateStr}T12:00:00.000+07:00`).getTime() + 24 * 60 * 60 * 1000)
  );
  const dayRange = buildDateRangeFilter(dateStr, nextDayStr);
  const filter = {
    room: roomId,
    status: { $ne: ShowtimeStatus.CANCELLED },
    endTime: { $gt: dayRange.$gte },
    startTime: { $lte: dayRange.$lte },
  };
  if (currentId) {
    filter._id = { $ne: currentId };
  }

  const existing = await Showtime.find(filter).sort({ startTime: 1 }).lean();
  const roundedNow = roundUpDateToMinutes(new Date(Date.now() + 60 * 1000), step);
  const minStart = new Date(
    Math.max(new Date(`${dateStr}T08:00:00.000+07:00`).getTime(), roundedNow.getTime())
  );
  let candidate = roundUpDateToMinutes(
    new Date(Math.max(referenceStart.getTime(), minStart.getTime())),
    step
  );
  if (getVietnamHour(candidate) < OPERATING_OPEN_HOUR) {
    candidate = new Date(`${formatVietnamDate(candidate)}T08:00:00.000+07:00`);
  }
  const slotMs = durationMinutes * 60000;

  let changed = true;
  let guard = 0;
  while (changed && guard < 40) {
    changed = false;
    guard += 1;
    if (getVietnamHour(candidate) < OPERATING_OPEN_HOUR) {
      candidate = new Date(`${formatVietnamDate(candidate)}T08:00:00.000+07:00`);
      changed = true;
    }
    for (const st of existing) {
      const stStart = new Date(st.startTime).getTime();
      const stEnd = new Date(st.endTime).getTime();
      const candStart = candidate.getTime();
      const candEnd = candStart + slotMs;
      if (candStart < stEnd && candEnd > stStart) {
        candidate = roundUpDateToMinutes(new Date(stEnd), step);
        if (getVietnamHour(candidate) < OPERATING_OPEN_HOUR) {
          candidate = new Date(`${formatVietnamDate(candidate)}T08:00:00.000+07:00`);
        }
        changed = true;
      }
    }
  }
  return candidate;
};

const ensureRoomAvailable = async (roomId, startTime, endTime, currentId = null) => {
  const filter = {
    room: roomId,
    status: { $ne: ShowtimeStatus.CANCELLED },
    startTime: { $lt: endTime },
    endTime: { $gt: startTime },
  };
  if (currentId) {
    filter._id = { $ne: currentId };
  }

  const overlapping = await Showtime.findOne(filter).sort({ endTime: -1 }).lean();
  if (overlapping) {
    const durationMinutes = Math.max(1, Math.round((endTime.getTime() - startTime.getTime()) / 60000));
    const nextSlot = await computeNextAvailableStart(
      roomId,
      new Date(overlapping.endTime),
      durationMinutes,
      currentId
    );
    const nextTimeText = `${formatVietnamTime(nextSlot)} (${formatVietnamDate(nextSlot)})`;
    throw new ApiError(
      409,
      `Phòng đã có lịch chiếu trùng hoặc trong 15 phút dọn phòng. Giờ trống tiếp theo: ${nextTimeText}`
    );
  }
};

const validateRequest = (request) => {
  if (!request) throw new ApiError(400, 'Dữ liệu lịch chiếu là bắt buộc');
  if (!request.movieId) throw new ApiError(400, 'Vui lòng chọn phim');
  if (!request.cinemaId) throw new ApiError(400, 'Vui lòng chọn rạp chiếu');
  if (!request.roomId) throw new ApiError(400, 'Vui lòng chọn phòng chiếu');
  if (!request.startTime) throw new ApiError(400, 'Giờ bắt đầu là bắt buộc');
  if (!request.basePrice || Number(request.basePrice) <= 0) {
    throw new ApiError(400, 'Giá vé cơ bản phải lớn hơn 0');
  }
  if (request.seatSurcharges) {
    normalizeSeatSurcharges(request.seatSurcharges, { strict: true });
  }
};

const validateReferences = async (movie, cinema, room, startTime = null) => {
  if (movie.status === MovieStatus.ENDED) {
    throw new ApiError(400, 'Không thể tạo lịch cho phim đã ngừng chiếu');
  }
  if (!movie.duration || movie.duration <= 0) {
    throw new ApiError(400, 'Phim chưa có thời lượng hợp lệ');
  }
  if (cinema.status !== CinemaStatus.ACTIVE) {
    throw new ApiError(400, 'Rạp chiếu không đang hoạt động');
  }
  if (room.status !== RoomStatus.ACTIVE) {
    throw new ApiError(400, 'Phòng chiếu không đang hoạt động');
  }
  const sellableSeats = await Seat.countDocuments({
    room: room._id,
    status: { $ne: SeatStatus.UNAVAILABLE },
  });
  if (sellableSeats <= 0) {
    throw new ApiError(400, 'Phòng chiếu chưa có sơ đồ ghế, không thể tạo lịch chiếu');
  }
  if (startTime && movie.releaseDate) {
    const startDateStr = formatVietnamDate(startTime);
    const releaseDateStr = formatVietnamDate(new Date(movie.releaseDate));
    if (startDateStr < releaseDateStr) {
      throw new ApiError(
        400,
        `Không thể xếp lịch trước ngày khởi chiếu của phim (${releaseDateStr})`
      );
    }
  }
};

export const getShowtimes = async ({ movieId, cinemaId, roomId, date, fromDate, toDate, status, search }) => {
  await syncFinishedShowtimes();
  const filter = {};
  if (movieId) filter.movie = movieId;
  if (cinemaId) filter.cinema = cinemaId;
  if (roomId) filter.room = roomId;
  if (status && status !== 'ALL') filter.status = status;

  const dateRange = buildDateRangeFilter(fromDate || date, toDate || date);
  if (dateRange) {
    if (dateRange.$gte && dateRange.$lte && dateRange.$gte > dateRange.$lte) {
      throw new ApiError(400, 'Ngày bắt đầu không được lớn hơn ngày kết thúc');
    }
    filter.startTime = dateRange;
  }

  const showtimes = await Showtime.find(filter)
    .populate('movie')
    .populate('cinema')
    .populate('room')
    .sort({ startTime: 1 });

  if (showtimes.length === 0) return [];
  const ids = showtimes.map((showtime) => showtime._id);
  const [bookings, tickets, holds] = await Promise.all([
    Booking.distinct('showtime', { showtime: { $in: ids } }),
    Ticket.distinct('showtime', { showtime: { $in: ids } }),
    SeatHold.distinct('showtime', { showtime: { $in: ids } }),
  ]);
  const lockedIds = new Set([...bookings, ...tickets, ...holds].map((id) => id.toString()));
  let results = showtimes.map((showtime) =>
    toResponse(showtime, lockedIds.has(showtime._id.toString())));
  if (search && String(search).trim()) {
    const kw = String(search).trim().toLowerCase();
    results = results.filter((st) =>
      [st.movieTitle, st.cinemaName, st.roomName, st.roomCode]
        .join(' ')
        .toLowerCase()
        .includes(kw)
    );
  }
  return results;
};

export const getNextAvailableSlot = async ({
  roomId,
  date,
  movieId,
  duration,
  excludeId,
  roundMinutes,
}) => {
  if (!roomId) throw new ApiError(400, 'Vui lòng chọn phòng chiếu');
  const targetDate = date && String(date).trim() ? String(date).trim() : formatVietnamDate(new Date());
  let movieDuration = Number(duration) || 120;
  if (movieId) {
    const movie = await Movie.findById(movieId).lean();
    if (movie?.duration) movieDuration = movie.duration;
  }
  const totalMinutes = movieDuration + ROOM_BUFFER_MINUTES;
  const baseStart = new Date(`${targetDate}T08:00:00.000+07:00`);
  const step = normalizeRoundMinutes(roundMinutes, DEFAULT_ROUND_MINUTES);
  const suggestedStart = await computeNextAvailableStart(
    roomId,
    baseStart,
    totalMinutes,
    excludeId || null,
    step
  );
  const suggestedEnd = new Date(suggestedStart.getTime() + totalMinutes * 60000);

  return {
    suggestedStartTime: suggestedStart.toISOString(),
    suggestedEndTime: suggestedEnd.toISOString(),
    bufferMinutes: ROOM_BUFFER_MINUTES,
    roundMinutes: step,
    movedToNextDay: formatVietnamDate(suggestedStart) !== targetDate,
  };
};

export const getShowtimeById = async (id) => {
  const showtime = await Showtime.findById(id)
    .populate('movie')
    .populate('cinema')
    .populate('room');
  if (!showtime) throw new ApiError(404, 'Không tìm thấy lịch chiếu');
  return toResponse(showtime, await hasRelatedData(showtime._id));
};

export const createShowtime = async (request) => {
  validateRequest(request);
  const startTime = parseVietnamDateTime(request.startTime);
  if (!startTime) {
    throw new ApiError(400, 'Định dạng giờ bắt đầu không hợp lệ');
  }
  if (startTime < new Date()) {
    throw new ApiError(400, 'Không thể tạo lịch chiếu trong quá khứ');
  }
  validateOperatingHours(startTime);
  if (request.status && request.status !== ShowtimeStatus.AVAILABLE) {
    throw new ApiError(400, 'Lịch chiếu mới tạo phải ở trạng thái Đang mở bán');
  }

  const [movie, cinema, room] = await Promise.all([
    Movie.findById(request.movieId),
    Cinema.findById(request.cinemaId),
    Room.findById(request.roomId),
  ]);

  if (!movie) throw new ApiError(404, 'Không tìm thấy phim');
  if (!cinema) throw new ApiError(404, 'Không tìm thấy rạp chiếu');
  if (!room) throw new ApiError(404, 'Không tìm thấy phòng chiếu');

  await validateReferences(movie, cinema, room, startTime);
  if (room.cinema.toString() !== cinema._id.toString()) {
    throw new ApiError(400, 'Phòng chiếu không thuộc rạp đã chọn');
  }

  const endTime = new Date(startTime.getTime() + (movie.duration + ROOM_BUFFER_MINUTES) * 60000);
  await ensureRoomAvailable(room._id, startTime, endTime, null);

  const showtime = showtimeFactory.createShowtime(
    { ...request, status: ShowtimeStatus.AVAILABLE },
    movie,
    cinema._id,
    room._id
  );
  await showtime.save();
  return getShowtimeById(showtime._id);
};

export const updateShowtime = async (id, request) => {
  validateRequest(request);
  const showtime = await Showtime.findById(id);
  if (!showtime) throw new ApiError(404, 'Không tìm thấy lịch chiếu');

  const [movie, cinema, room] = await Promise.all([
    Movie.findById(request.movieId),
    Cinema.findById(request.cinemaId),
    Room.findById(request.roomId),
  ]);

  if (!movie) throw new ApiError(404, 'Không tìm thấy phim');
  if (!cinema) throw new ApiError(404, 'Không tìm thấy rạp chiếu');
  if (!room) throw new ApiError(404, 'Không tìm thấy phòng chiếu');

  if (room.cinema.toString() !== cinema._id.toString()) {
    throw new ApiError(400, 'Phòng chiếu không thuộc rạp đã chọn');
  }

  const locked = await hasRelatedData(id);
  const newStart = parseVietnamDateTime(request.startTime);
  if (!newStart) {
    throw new ApiError(400, 'Định dạng giờ bắt đầu không hợp lệ');
  }
  const previousStatus = showtime.status;
  const nextStatus = request.status || previousStatus;
  if (!Object.values(ShowtimeStatus).includes(nextStatus)) {
    throw new ApiError(400, 'Trạng thái lịch chiếu không hợp lệ');
  }

  const startChanged =
    Math.floor(showtime.startTime.getTime() / 60000) !== Math.floor(newStart.getTime() / 60000);
  const coreChanged =
    showtime.movie.toString() !== movie._id.toString() ||
    showtime.cinema.toString() !== cinema._id.toString() ||
    showtime.room.toString() !== room._id.toString() ||
    startChanged;

  if (locked && coreChanged) {
    throw new ApiError(
      400,
      'Không thể đổi phim, rạp, phòng hoặc giờ chiếu khi lịch đã có dữ liệu đặt vé'
    );
  }
  if (
    previousStatus === ShowtimeStatus.FINISHED &&
    nextStatus !== ShowtimeStatus.FINISHED
  ) {
    throw new ApiError(400, 'Không thể thay đổi trạng thái của lịch chiếu đã kết thúc');
  }
  const alreadyStarted = showtime.startTime <= new Date();
  if (alreadyStarted && coreChanged) {
    throw new ApiError(400, 'Không thể đổi phim, rạp, phòng hoặc giờ chiếu khi suất đã bắt đầu');
  }
  if (
    (previousStatus === ShowtimeStatus.ONGOING || alreadyStarted) &&
    nextStatus === ShowtimeStatus.AVAILABLE
  ) {
    throw new ApiError(400, 'Không thể chuyển suất đã bắt đầu chiếu về trạng thái Đang mở bán');
  }
  if (!locked && coreChanged && newStart < new Date()) {
    throw new ApiError(400, 'Không thể đổi lịch chiếu về thời gian trong quá khứ');
  }

  const reopeningFromCancelled =
    previousStatus === ShowtimeStatus.CANCELLED &&
    nextStatus !== ShowtimeStatus.CANCELLED &&
    nextStatus !== ShowtimeStatus.FINISHED;

  const effectiveStart = locked && !startChanged ? showtime.startTime : newStart;
  if (reopeningFromCancelled && effectiveStart <= new Date()) {
    throw new ApiError(400, 'Không thể mở lại lịch chiếu đã qua giờ bắt đầu');
  }
  if (coreChanged || reopeningFromCancelled) {
    validateOperatingHours(effectiveStart);
  }

  if (nextStatus !== ShowtimeStatus.CANCELLED && (!locked || coreChanged || reopeningFromCancelled)) {
    await validateReferences(
      movie,
      cinema,
      room,
      coreChanged || reopeningFromCancelled ? effectiveStart : null
    );
  }

  const endTime = new Date(effectiveStart.getTime() + (movie.duration + ROOM_BUFFER_MINUTES) * 60000);
  if (
    nextStatus !== ShowtimeStatus.CANCELLED &&
    (!locked || startChanged || reopeningFromCancelled)
  ) {
    await ensureRoomAvailable(room._id, effectiveStart, endTime, id);
  }

  showtimeFactory.updateShowtime(
    showtime,
    { ...request, status: nextStatus, startTime: effectiveStart },
    movie,
    cinema._id,
    room._id
  );
  await showtime.save();

  if (previousStatus !== ShowtimeStatus.CANCELLED && nextStatus === ShowtimeStatus.CANCELLED) {
    await cascadeCancelShowtime(showtime);
  }

  return getShowtimeById(id);
};

export const deleteShowtime = async (id) => {
  const showtime = await Showtime.findById(id);
  if (!showtime) throw new ApiError(404, 'Không tìm thấy lịch chiếu');

  if (await hasRelatedData(id)) {
    const wasCancelled = showtime.status === ShowtimeStatus.CANCELLED;
    showtime.status = ShowtimeStatus.CANCELLED;
    await showtime.save();
    if (!wasCancelled) {
      await cascadeCancelShowtime(showtime);
    }
    return;
  }
  await Showtime.findByIdAndDelete(id);
};

const evaluateBulkCandidates = async ({ candidates, roomsById, moviesById, cinema, baseSurcharges }) => {
  if (candidates.length === 0) {
    throw new ApiError(400, 'Không có suất chiếu nào được sinh ra từ cấu hình đã chọn');
  }
  if (candidates.length > MAX_BULK_ITEMS) {
    throw new ApiError(
      400,
      `Mỗi lần xếp lịch hàng loạt tối đa ${MAX_BULK_ITEMS} suất (hiện tại: ${candidates.length} suất)`
    );
  }

  const roomObjectIds = [...new Set(candidates.map((c) => c.roomId))];
  const seatCountAgg = await Seat.aggregate([
    {
      $match: {
        room: { $in: roomObjectIds.map((id) => roomsById.get(id)._id) },
        status: { $ne: SeatStatus.UNAVAILABLE },
      },
    },
    { $group: { _id: '$room', count: { $sum: 1 } } },
  ]);
  const seatCountMap = new Map(seatCountAgg.map((item) => [item._id.toString(), item.count]));

  const minStart = new Date(
    Math.min(...candidates.map((c) => c.startTime.getTime())) - 24 * 60 * 60 * 1000
  );
  const maxEnd = new Date(
    Math.max(...candidates.map((c) => c.endTime.getTime())) + 24 * 60 * 60 * 1000
  );

  const existingShowtimes = await Showtime.find({
    room: { $in: roomObjectIds.map((id) => roomsById.get(id)._id) },
    status: { $ne: ShowtimeStatus.CANCELLED },
    startTime: { $lt: maxEnd },
    endTime: { $gt: minStart },
  })
    .select('room startTime endTime')
    .lean();

  const occupiedByRoom = new Map();
  for (const st of existingShowtimes) {
    const key = st.room.toString();
    if (!occupiedByRoom.has(key)) occupiedByRoom.set(key, []);
    occupiedByRoom.get(key).push({
      start: new Date(st.startTime).getTime(),
      end: new Date(st.endTime).getTime(),
      source: 'DB',
    });
  }

  const now = new Date();
  const sorted = [...candidates].sort((a, b) => a.startTime.getTime() - b.startTime.getTime());
  const validItems = [];
  const skippedItems = [];

  for (const cand of sorted) {
    const room = roomsById.get(cand.roomId);
    const movie = moviesById.get(cand.movieId);
    const itemBase = {
      movieId: cand.movieId,
      movieTitle: movie?.title || '',
      movieDuration: movie?.duration || 0,
      cinemaId: cinema._id.toString(),
      cinemaName: cinema.name,
      roomId: cand.roomId,
      roomCode: room?.roomCode || '',
      roomName: room?.name || '',
      startTime: cand.startTime.toISOString(),
      endTime: cand.endTime.toISOString(),
      basePrice: cand.basePrice,
      seatSurcharges: cand.seatSurcharges || baseSurcharges,
    };

    let reason = null;
    if (!movie) {
      reason = 'Không tìm thấy phim';
    } else if (movie.status === MovieStatus.ENDED) {
      reason = 'Phim đã ngừng chiếu';
    } else if (!movie.duration || movie.duration <= 0) {
      reason = 'Phim chưa có thời lượng hợp lệ';
    } else if (cinema.status !== CinemaStatus.ACTIVE) {
      reason = 'Rạp chiếu không đang hoạt động';
    } else if (!room || room.cinema.toString() !== cinema._id.toString()) {
      reason = 'Phòng không thuộc rạp đã chọn';
    } else if (room.status !== RoomStatus.ACTIVE) {
      reason = 'Phòng chiếu không đang hoạt động';
    } else if ((seatCountMap.get(cand.roomId) || 0) <= 0) {
      reason = 'Phòng chưa có sơ đồ ghế';
    } else if (cand.startTime < now) {
      reason = 'Giờ chiếu nằm trong quá khứ';
    } else if (getVietnamHour(cand.startTime) < OPERATING_OPEN_HOUR) {
      reason = 'Giờ bắt đầu nằm trong khung 00:00 – 07:59';
    } else if (
      movie.releaseDate &&
      formatVietnamDate(cand.startTime) < formatVietnamDate(new Date(movie.releaseDate))
    ) {
      reason = `Trước ngày khởi chiếu (${formatVietnamDate(new Date(movie.releaseDate))})`;
    } else {
      const roomSlots = occupiedByRoom.get(cand.roomId) || [];
      const candStart = cand.startTime.getTime();
      const candEnd = cand.endTime.getTime();
      const clash = roomSlots.find((s) => candStart < s.end && candEnd > s.start);
      if (clash) {
        const clashStartStr = formatVietnamTime(new Date(clash.start));
        const clashEndStr = formatVietnamTime(new Date(clash.end));
        reason =
          clash.source === 'BATCH'
            ? `Trùng với suất khác trong cùng lô (${clashStartStr}–${clashEndStr})`
            : `Trùng lịch phòng hoặc 15p dọn phòng (${clashStartStr}–${clashEndStr})`;
      }
    }

    if (reason) {
      skippedItems.push({ ...itemBase, reason });
    } else {
      validItems.push(itemBase);
      if (!occupiedByRoom.has(cand.roomId)) occupiedByRoom.set(cand.roomId, []);
      occupiedByRoom.get(cand.roomId).push({
        start: cand.startTime.getTime(),
        end: cand.endTime.getTime(),
        source: 'BATCH',
      });
    }
  }

  return {
    summary: {
      total: candidates.length,
      valid: validItems.length,
      skipped: skippedItems.length,
    },
    validItems,
    skippedItems,
  };
};

const parseHHMM = (raw, label) => {
  const match = String(raw || '').trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) throw new ApiError(400, `${label} không đúng định dạng HH:mm`);
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    throw new ApiError(400, `${label} không hợp lệ`);
  }
  return { hh, mm, text: `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}` };
};

const buildGenerateBulkEvaluation = async (request) => {
  if (!request?.movieId) throw new ApiError(400, 'Vui lòng chọn phim');
  if (!request?.cinemaId) throw new ApiError(400, 'Vui lòng chọn rạp chiếu');
  const roomIds = [...new Set((Array.isArray(request.roomIds) ? request.roomIds : []).map(String).filter(Boolean))];
  if (roomIds.length === 0) throw new ApiError(400, 'Vui lòng chọn ít nhất một phòng chiếu');
  const basePrice = Number(request.basePrice);
  if (!Number.isFinite(basePrice) || basePrice <= 0) {
    throw new ApiError(400, 'Giá vé cơ bản phải lớn hơn 0');
  }
  const seatSurcharges = normalizeSeatSurcharges(request.seatSurcharges, { strict: true });

  const allDates = enumerateDateStrings(request.fromDate, request.toDate);
  const allowedDays =
    Array.isArray(request.daysOfWeek) && request.daysOfWeek.length > 0
      ? new Set(request.daysOfWeek.map(Number))
      : null;
  const targetDates = allowedDays
    ? allDates.filter((d) => allowedDays.has(getVietnamDayOfWeek(d)))
    : allDates;
  if (targetDates.length === 0) {
    throw new ApiError(400, 'Không có ngày nào khớp với thứ trong tuần đã chọn');
  }

  const [movie, cinema, rooms] = await Promise.all([
    Movie.findById(request.movieId),
    Cinema.findById(request.cinemaId),
    Room.find({ _id: { $in: roomIds } }),
  ]);
  if (!movie) throw new ApiError(404, 'Không tìm thấy phim');
  if (!cinema) throw new ApiError(404, 'Không tìm thấy rạp chiếu');
  if (rooms.length === 0) throw new ApiError(404, 'Không tìm thấy phòng chiếu');

  const roomsById = new Map(rooms.map((r) => [r._id.toString(), r]));
  const moviesById = new Map([[movie._id.toString(), movie]]);
  const mode = String(request.mode || 'TIMES').toUpperCase();
  const durationMinutes = Number(movie.duration) || 0;
  const slotMinutes = durationMinutes + ROOM_BUFFER_MINUTES;

  const dayStartTimes = [];
  if (mode === 'AUTO') {
    const first = parseHHMM(request.firstStartTime || '08:30', 'Giờ bắt đầu đầu tiên');
    const last = parseHHMM(request.lastStartTime || '23:30', 'Giờ bắt đầu muộn nhất');
    const gapMinutes = Math.max(ROOM_BUFFER_MINUTES, Number(request.gapMinutes) || ROOM_BUFFER_MINUTES);
    const stepMinutes = durationMinutes + gapMinutes;
    if (stepMinutes <= 0) throw new ApiError(400, 'Thời lượng phim không hợp lệ');
    let maxSlotsPerDay = Infinity;
    if (
      request.slotsPerDay !== undefined &&
      request.slotsPerDay !== null &&
      String(request.slotsPerDay).trim() !== ''
    ) {
      const parsedSlots = Number(request.slotsPerDay);
      if (!Number.isInteger(parsedSlots) || parsedSlots < 1) {
        throw new ApiError(400, 'Số suất chiếu mỗi ngày phải là số nguyên dương');
      }
      maxSlotsPerDay = parsedSlots;
    }
    const firstMin = first.hh * 60 + first.mm;
    const lastMin = last.hh * 60 + last.mm;
    if (firstMin > lastMin) {
      throw new ApiError(400, 'Giờ bắt đầu đầu tiên không được lớn hơn giờ muộn nhất');
    }
    let cur = firstMin;
    while (cur <= lastMin && cur < 24 * 60 && dayStartTimes.length < maxSlotsPerDay) {
      const hh = Math.floor(cur / 60);
      const mm = cur % 60;
      dayStartTimes.push(`${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`);
      const nextRaw = cur + stepMinutes;
      cur = roundUpMinutes(nextRaw, DEFAULT_ROUND_MINUTES);
    }
  } else {
    const rawTimes = Array.isArray(request.startTimes) ? request.startTimes : [];
    const uniqueTimes = [...new Set(rawTimes.map((t) => parseHHMM(t, 'Khung giờ').text))].sort();
    if (uniqueTimes.length === 0) {
      throw new ApiError(400, 'Vui lòng chọn ít nhất một khung giờ chiếu');
    }
    dayStartTimes.push(...uniqueTimes);
  }

  const candidates = [];
  for (const dateStr of targetDates) {
    for (const roomId of roomIds) {
      if (!roomsById.has(roomId)) continue;
      for (const hhmm of dayStartTimes) {
        const startTime = parseVietnamDateTime(`${dateStr}T${hhmm}`);
        const endTime = new Date(startTime.getTime() + slotMinutes * 60000);
        candidates.push({
          movieId: movie._id.toString(),
          roomId,
          startTime,
          endTime,
          basePrice,
          seatSurcharges,
        });
      }
    }
  }

  return evaluateBulkCandidates({
    candidates,
    roomsById,
    moviesById,
    cinema,
    baseSurcharges: seatSurcharges,
  });
};

export const previewBulkShowtimes = async (request) => {
  return buildGenerateBulkEvaluation(request);
};

export const createBulkShowtimes = async (request) => {
  const evaluation = await buildGenerateBulkEvaluation(request);
  const skipConflicts = request?.skipConflicts !== false;

  if (!skipConflicts && evaluation.skippedItems.length > 0) {
    throw new ApiError(
      409,
      `Có ${evaluation.skippedItems.length} suất bị xung đột hoặc không hợp lệ. Vui lòng xem trước hoặc bật bỏ qua suất lỗi.`
    );
  }

  if (evaluation.validItems.length === 0) {
    throw new ApiError(400, 'Không có suất chiếu hợp lệ nào để tạo');
  }

  const docs = evaluation.validItems.map((item) => ({
    movie: item.movieId,
    cinema: item.cinemaId,
    room: item.roomId,
    startTime: new Date(item.startTime),
    endTime: new Date(item.endTime),
    basePrice: item.basePrice,
    seatSurcharges: normalizeSeatSurcharges(item.seatSurcharges),
    status: ShowtimeStatus.AVAILABLE,
  }));

  const inserted = await Showtime.insertMany(docs);
  return {
    createdCount: inserted.length,
    skippedCount: evaluation.skippedItems.length,
    createdIds: inserted.map((d) => d._id.toString()),
    skipped: evaluation.skippedItems,
  };
};

export const cloneShowtimes = async (request) => {
  if (!request?.cinemaId) throw new ApiError(400, 'Vui lòng chọn rạp chiếu');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(request?.sourceDate || ''))) {
    throw new ApiError(400, 'Vui lòng chọn ngày nguồn hợp lệ');
  }
  const allDates = enumerateDateStrings(request.targetFromDate, request.targetToDate);
  const allowedDays =
    Array.isArray(request.daysOfWeek) && request.daysOfWeek.length > 0
      ? new Set(request.daysOfWeek.map(Number))
      : null;
  const targetDates = allDates.filter(
    (d) => d !== request.sourceDate && (!allowedDays || allowedDays.has(getVietnamDayOfWeek(d)))
  );
  if (targetDates.length === 0) {
    throw new ApiError(400, 'Không có ngày đích hợp lệ (khác ngày nguồn)');
  }

  const cinema = await Cinema.findById(request.cinemaId);
  if (!cinema) throw new ApiError(404, 'Không tìm thấy rạp chiếu');

  const sourceRange = buildDateRangeFilter(request.sourceDate, request.sourceDate);
  const sourceFilter = {
    cinema: cinema._id,
    status: { $ne: ShowtimeStatus.CANCELLED },
    startTime: sourceRange,
  };
  const requestedRoomIds = (Array.isArray(request.roomIds) ? request.roomIds : [])
    .map(String)
    .filter(Boolean);
  if (requestedRoomIds.length > 0) {
    sourceFilter.room = { $in: requestedRoomIds };
  }

  const sourceShowtimes = await Showtime.find(sourceFilter)
    .populate('movie')
    .populate('room')
    .sort({ startTime: 1 });
  if (sourceShowtimes.length === 0) {
    throw new ApiError(404, `Không tìm thấy lịch chiếu nào trong ngày ${request.sourceDate} để nhân bản`);
  }

  const roomsById = new Map();
  const moviesById = new Map();
  const candidates = [];

  for (const st of sourceShowtimes) {
    if (!st.movie || !st.room) continue;
    const mId = st.movie._id.toString();
    const rId = st.room._id.toString();
    moviesById.set(mId, st.movie);
    roomsById.set(rId, st.room);

    const hhmm = formatVietnamTime(new Date(st.startTime));
    const slotMinutes = (Number(st.movie.duration) || 0) + ROOM_BUFFER_MINUTES;
    const surcharges = normalizeSeatSurcharges(st.seatSurcharges);

    for (const targetDate of targetDates) {
      const startTime = parseVietnamDateTime(`${targetDate}T${hhmm}`);
      const endTime = new Date(startTime.getTime() + slotMinutes * 60000);
      candidates.push({
        movieId: mId,
        roomId: rId,
        startTime,
        endTime,
        basePrice: st.basePrice,
        seatSurcharges: surcharges,
      });
    }
  }

  const evaluation = await evaluateBulkCandidates({
    candidates,
    roomsById,
    moviesById,
    cinema,
    baseSurcharges: normalizeSeatSurcharges(null),
  });

  if (request.dryRun) {
    return evaluation;
  }

  if (evaluation.validItems.length === 0) {
    throw new ApiError(400, 'Không có suất chiếu hợp lệ nào để nhân bản');
  }

  const docs = evaluation.validItems.map((item) => ({
    movie: item.movieId,
    cinema: item.cinemaId,
    room: item.roomId,
    startTime: new Date(item.startTime),
    endTime: new Date(item.endTime),
    basePrice: item.basePrice,
    seatSurcharges: normalizeSeatSurcharges(item.seatSurcharges),
    status: ShowtimeStatus.AVAILABLE,
  }));

  const inserted = await Showtime.insertMany(docs);
  return {
    createdCount: inserted.length,
    skippedCount: evaluation.skippedItems.length,
    createdIds: inserted.map((d) => d._id.toString()),
    skipped: evaluation.skippedItems,
  };
};
