import Room from '../models/Room.js';
import Seat from '../models/Seat.js';
import Cinema from '../models/Cinema.js';
import Showtime from '../models/Showtime.js';
import { ShowtimeStatus } from '../constants/enums.js';
import { LAYOUT_PRESETS, roomFactory } from '../patterns/factory/roomFactory.js';
import ApiError from '../utils/apiError.util.js';
import { RoomStatus } from '../constants/enums.js';

const normalizeStatus = (status) => {
  const normalized = String(status || RoomStatus.ACTIVE).trim().toUpperCase();
  if (!Object.values(RoomStatus).includes(normalized)) {
    throw new ApiError(400, 'Trạng thái phòng không hợp lệ');
  }
  return normalized;
};

const escapeRegex = (str) => String(str).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const toRowIndex = (rowLabel) => {
  if (!rowLabel) return 0;
  let value = 0;
  for (const ch of rowLabel.toUpperCase()) {
    value = value * 26 + ch.charCodeAt(0) - 64;
  }
  return value;
};

const toSeatResponses = (seats) => {
  return [...seats]
    .sort((a, b) => {
      const rowDiff = toRowIndex(a.rowLabel) - toRowIndex(b.rowLabel);
      return rowDiff !== 0 ? rowDiff : a.columnNumber - b.columnNumber;
    })
    .map((seat) => ({
      id: seat._id.toString(),
      rowLabel: seat.rowLabel,
      columnNumber: seat.columnNumber,
      seatType: seat.seatType,
      status: seat.status,
    }));
};

const toResponse = async (room) => {
  const [seatDocs, hasAnyShowtimes, hasFutureShowtimes] = await Promise.all([
    Seat.find({ room: room._id }),
    Showtime.exists({ room: room._id }),
    Showtime.exists({
      room: room._id,
      startTime: { $gt: new Date() },
      status: { $ne: ShowtimeStatus.CANCELLED },
    }),
  ]);

  const layoutSeats =
    Array.isArray(room.seats) && room.seats.length > 0
      ? room.seats.map((s) => ({
          seatCode: s.seatCode,
          row: s.row,
          col: s.col,
          type: s.type,
          rowLabel: s.row,
          columnNumber: s.col,
          seatType: s.type,
        }))
      : toSeatResponses(seatDocs).map((s) => ({
          id: s.id,
          seatCode: `${s.rowLabel}${s.columnNumber}`,
          row: s.rowLabel,
          col: s.columnNumber,
          type: s.seatType,
          rowLabel: s.rowLabel,
          columnNumber: s.columnNumber,
          seatType: s.seatType,
          status: s.status,
        }));

  return {
    id: room._id.toString(),
    name: room.name,
    roomCode: room.roomCode,
    layoutPreset: room.layoutPreset || 'STANDARD_8X10',
    seatCount: room.seatCount,
    roomType: room.roomType,
    status: room.status,
    cinemaId: room.cinema?._id ? room.cinema._id.toString() : room.cinema?.toString() || null,
    cinemaName: room.cinema?.name || '',
    seats: layoutSeats,
    hasShowtimes: Boolean(hasAnyShowtimes),
    hasFutureShowtimes: Boolean(hasFutureShowtimes),
  };
};

const buildRoomCode = (roomName) => {
  const match = String(roomName).match(/\d+/);
  if (match) return `P${match[0]}`;
  const normalized = String(roomName)
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '');
  return normalized ? `P${normalized.slice(0, 6)}` : 'P001';
};

const resolveRoomCodeForCreate = async (cinemaId, roomName, requestedRoomCode) => {
  const baseCode =
    requestedRoomCode && requestedRoomCode.trim()
      ? requestedRoomCode.trim().toUpperCase()
      : buildRoomCode(roomName);
  let candidate = baseCode;
  let suffix = 2;

  while (
    await Room.exists({
      cinema: cinemaId,
      roomCode: new RegExp(`^${escapeRegex(candidate)}$`, 'i'),
    })
  ) {
    candidate = `${baseCode}-${suffix}`;
    suffix++;
  }
  return candidate;
};

const validateRequest = (request) => {
  if (!request) throw new ApiError(400, 'Dữ liệu phòng chiếu là bắt buộc');
  if (!request.cinemaId) throw new ApiError(400, 'Vui lòng chọn rạp chiếu');
  if (!request.name || !request.name.trim()) throw new ApiError(400, 'Tên phòng là bắt buộc');
  if (request.layoutPreset && !LAYOUT_PRESETS[request.layoutPreset]) {
    throw new ApiError(400, 'Mẫu layout phòng chiếu không hợp lệ');
  }
};

export const getRooms = async (cinemaId) => {
  const filter = cinemaId ? { cinema: cinemaId } : {};
  const rooms = await Room.find(filter).populate('cinema');
  return Promise.all(rooms.map(toResponse));
};

export const getRoomById = async (id) => {
  const room = await Room.findById(id).populate('cinema');
  if (!room) throw new ApiError(404, 'Không tìm thấy phòng chiếu');
  return toResponse(room);
};

export const createRoom = async (request) => {
  validateRequest(request);
  const cinema = await Cinema.findById(request.cinemaId);
  if (!cinema) throw new ApiError(404, 'Không tìm thấy rạp chiếu');

  const roomCode = await resolveRoomCodeForCreate(cinema._id, request.name, null);
  const { room, seats } = roomFactory.createRoom({
    ...request,
    roomCode,
    status: normalizeStatus(request.status),
  }, cinema._id);

  await room.save();
  if (seats.length > 0) {
    await Seat.insertMany(seats);
  }
  return getRoomById(room._id);
};

export const updateRoom = async (id, request) => {
  validateRequest(request);
  const room = await Room.findById(id);
  if (!room) throw new ApiError(404, 'Không tìm thấy phòng chiếu');

  const cinema = await Cinema.findById(request.cinemaId);
  if (!cinema) throw new ApiError(404, 'Không tìm thấy rạp chiếu');

  const requestedPreset = request.layoutPreset || room.layoutPreset || 'STANDARD_8X10';
  const requestedRoomType = request.roomType || room.roomType;
  const requestedStatus = normalizeStatus(request.status || room.status);
  const hasAnyShowtimes = Boolean(await Showtime.exists({ room: id }));
  const cinemaChanged = room.cinema.toString() !== cinema._id.toString();
  const layoutChanged =
    (room.layoutPreset || 'STANDARD_8X10') !== requestedPreset || room.roomType !== requestedRoomType;

  if (hasAnyShowtimes && (cinemaChanged || layoutChanged)) {
    throw new ApiError(
      400,
      'Không thể đổi rạp hoặc layout ghế khi phòng đã có lịch chiếu'
    );
  }

  if (requestedStatus !== RoomStatus.ACTIVE) {
    const hasActiveFutureShowtimes = await Showtime.exists({
      room: id,
      endTime: { $gt: new Date() },
      status: {
        $in: [ShowtimeStatus.AVAILABLE, ShowtimeStatus.SOLD_OUT, ShowtimeStatus.ONGOING],
      },
    });
    if (hasActiveFutureShowtimes) {
      throw new ApiError(
        400,
        'Không thể tạm ngưng hoặc bảo trì phòng đang có lịch chiếu sắp tới. Vui lòng hủy các lịch chiếu đó trước.'
      );
    }
  }

  room.name = request.name.trim();
  room.status = requestedStatus;

  if (!hasAnyShowtimes) {
    room.cinema = cinema._id;
    room.roomType = requestedRoomType;
    room.layoutPreset = requestedPreset;

    if (layoutChanged || cinemaChanged || !Array.isArray(room.seats) || room.seats.length === 0) {
      const generated = roomFactory.generateLayout(room._id, requestedPreset);
      room.seats = generated.layoutSeats;
      room.seatCount = generated.seatCount;
      await Seat.deleteMany({ room: room._id });
      if (generated.seatDocs.length > 0) {
        await Seat.insertMany(generated.seatDocs);
      }
    }
  }

  await room.save();
  return getRoomById(id);
};

export const deleteRoom = async (id) => {
  const room = await Room.findById(id);
  if (!room) throw new ApiError(404, 'Không tìm thấy phòng chiếu');

  if (await Showtime.exists({ room: id })) {
    throw new ApiError(400, 'Không thể xóa phòng đã có lịch chiếu');
  }

  await Seat.deleteMany({ room: id });
  await Room.findByIdAndDelete(id);
};
