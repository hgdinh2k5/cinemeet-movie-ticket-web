import Showtime from '../models/Showtime.js';
import Movie from '../models/Movie.js';
import Cinema from '../models/Cinema.js';
import Room from '../models/Room.js';
import Booking from '../models/Booking.js';
import Ticket from '../models/Ticket.js';
import SeatHold from '../models/SeatHold.js';
import { CinemaStatus, MovieStatus, RoomStatus, ShowtimeStatus } from '../constants/enums.js';
import { showtimeFactory } from '../patterns/factory/showtimeFactory.js';
import {
  buildDateRangeFilter,
  formatVietnamDate,
  formatVietnamTime,
  parseVietnamDateTime,
} from '../utils/dateFilter.util.js';
import ApiError from '../utils/apiError.util.js';

const ROOM_BUFFER_MINUTES = 15;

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
    status: showtime.status,
    locked,
  };
};

const computeNextAvailableStart = async (roomId, referenceStart, durationMinutes, currentId = null) => {
  const dateStr = formatVietnamDate(referenceStart);
  const dayRange = buildDateRangeFilter(dateStr, dateStr);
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
  const minStart = new Date(Math.max(new Date(`${dateStr}T08:00:00.000+07:00`).getTime(), Date.now()));
  let candidate = new Date(Math.max(referenceStart.getTime(), minStart.getTime()));
  const slotMs = durationMinutes * 60000;

  for (const st of existing) {
    const stStart = new Date(st.startTime).getTime();
    const stEnd = new Date(st.endTime).getTime();
    const candStart = candidate.getTime();
    const candEnd = candStart + slotMs;
    if (candStart < stEnd && candEnd > stStart) {
      candidate = new Date(stEnd);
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
};

const validateReferences = (movie, cinema, room) => {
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
};

export const getShowtimes = async ({ movieId, cinemaId, roomId, date, fromDate, toDate, status, search }) => {
  const filter = {};
  if (movieId) filter.movie = movieId;
  if (cinemaId) filter.cinema = cinemaId;
  if (roomId) filter.room = roomId;
  if (status && status !== 'ALL') filter.status = status;

  const dateRange = buildDateRangeFilter(fromDate || date, toDate || date);
  if (dateRange) {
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

export const getNextAvailableSlot = async ({ roomId, date, movieId, duration, excludeId }) => {
  if (!roomId) throw new ApiError(400, 'Vui lòng chọn phòng chiếu');
  const targetDate = date && String(date).trim() ? String(date).trim() : formatVietnamDate(new Date());
  let movieDuration = Number(duration) || 120;
  if (movieId) {
    const movie = await Movie.findById(movieId).lean();
    if (movie?.duration) movieDuration = movie.duration;
  }
  const totalMinutes = movieDuration + ROOM_BUFFER_MINUTES;
  const baseStart = new Date(`${targetDate}T08:00:00.000+07:00`);
  const suggestedStart = await computeNextAvailableStart(
    roomId,
    baseStart,
    totalMinutes,
    excludeId || null
  );
  const suggestedEnd = new Date(suggestedStart.getTime() + totalMinutes * 60000);

  return {
    suggestedStartTime: suggestedStart.toISOString(),
    suggestedEndTime: suggestedEnd.toISOString(),
    bufferMinutes: ROOM_BUFFER_MINUTES,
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

  const [movie, cinema, room] = await Promise.all([
    Movie.findById(request.movieId),
    Cinema.findById(request.cinemaId),
    Room.findById(request.roomId),
  ]);

  if (!movie) throw new ApiError(404, 'Không tìm thấy phim');
  if (!cinema) throw new ApiError(404, 'Không tìm thấy rạp chiếu');
  if (!room) throw new ApiError(404, 'Không tìm thấy phòng chiếu');

  validateReferences(movie, cinema, room);
  if (room.cinema.toString() !== cinema._id.toString()) {
    throw new ApiError(400, 'Phòng chiếu không thuộc rạp đã chọn');
  }

  const endTime = new Date(startTime.getTime() + (movie.duration + ROOM_BUFFER_MINUTES) * 60000);
  await ensureRoomAvailable(room._id, startTime, endTime, null);

  const showtime = showtimeFactory.createShowtime(request, movie, cinema._id, room._id);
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
  if (!locked && coreChanged && newStart < new Date()) {
    throw new ApiError(400, 'Không thể đổi lịch chiếu về thời gian trong quá khứ');
  }
  if (!locked || coreChanged) {
    validateReferences(movie, cinema, room);
  }

  const effectiveStart = locked && !startChanged ? showtime.startTime : newStart;
  const endTime = new Date(effectiveStart.getTime() + (movie.duration + ROOM_BUFFER_MINUTES) * 60000);
  if (!locked || startChanged) {
    await ensureRoomAvailable(room._id, effectiveStart, endTime, id);
  }

  showtimeFactory.updateShowtime(
    showtime,
    { ...request, startTime: effectiveStart },
    movie,
    cinema._id,
    room._id
  );
  await showtime.save();
  return getShowtimeById(id);
};

export const deleteShowtime = async (id) => {
  const showtime = await Showtime.findById(id);
  if (!showtime) throw new ApiError(404, 'Không tìm thấy lịch chiếu');

  if (await hasRelatedData(id)) {
    showtime.status = ShowtimeStatus.CANCELLED;
    await showtime.save();
    return;
  }
  await Showtime.findByIdAndDelete(id);
};
