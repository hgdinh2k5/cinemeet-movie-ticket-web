import Cinema from '../models/Cinema.js';
import Room from '../models/Room.js';
import Showtime from '../models/Showtime.js';
import Staff from '../models/Staff.js';
import { CinemaStatus, ShowtimeStatus } from '../constants/enums.js';
import { cinemaFactory } from '../patterns/factory/cinemaFactory.js';
import ApiError from '../utils/apiError.util.js';

const toResponse = (cinema) => ({
  id: cinema._id.toString(),
  name: cinema.name,
  phoneNumber: cinema.phoneNumber || null,
  city: cinema.city || cinema.area || null,
  address: cinema.address || null,
  status: cinema.status,
});

const validateCinemaRequest = (request) => {
  if (!request?.name?.trim()) throw new ApiError(400, 'Tên rạp là bắt buộc');
  if (!request?.city?.trim()) throw new ApiError(400, 'Thành phố là bắt buộc');
  if (!request?.address?.trim()) throw new ApiError(400, 'Địa chỉ chi tiết là bắt buộc');
};

export const getAllCinemas = async () => {
  const cinemas = await Cinema.find();
  return cinemas.map(toResponse);
};

export const getCinemaById = async (id) => {
  const cinema = await Cinema.findById(id);
  if (!cinema) throw new ApiError(404, 'Cinema not found');
  return toResponse(cinema);
};

export const createCinema = async (request) => {
  validateCinemaRequest(request);
  const cinema = cinemaFactory.createCinema({
    ...request,
    name: request.name.trim(),
    city: request.city.trim(),
    address: request.address.trim(),
  });
  await cinema.save();
  return toResponse(cinema);
};

export const updateCinema = async (id, request) => {
  validateCinemaRequest(request);
  const cinema = await Cinema.findById(id);
  if (!cinema) throw new ApiError(404, 'Cinema not found');

  if (request.status && request.status !== CinemaStatus.ACTIVE) {
    const hasActiveFutureShowtimes = await Showtime.exists({
      cinema: id,
      endTime: { $gt: new Date() },
      status: {
        $in: [ShowtimeStatus.AVAILABLE, ShowtimeStatus.SOLD_OUT, ShowtimeStatus.ONGOING],
      },
    });
    if (hasActiveFutureShowtimes) {
      throw new ApiError(
        400,
        'Không thể tạm ngưng hoặc đóng cửa rạp đang có lịch chiếu sắp tới. Vui lòng hủy các lịch chiếu đó trước.'
      );
    }
  }

  cinema.name = request.name.trim();
  cinema.phoneNumber = request.phoneNumber;
  cinema.city = request.city.trim();
  cinema.address = request.address.trim();
  if (request.status) cinema.status = request.status;

  await cinema.save();
  return toResponse(cinema);
};

export const deleteCinema = async (id) => {
  const cinema = await Cinema.findById(id);
  if (!cinema) throw new ApiError(404, 'Cinema not found');

  const [hasRooms, hasShowtimes, hasStaff] = await Promise.all([
    Room.exists({ cinema: id }),
    Showtime.exists({ cinema: id }),
    Staff.exists({ workingCinema: id }),
  ]);

  if (hasRooms || hasShowtimes || hasStaff) {
    const reasons = [];
    if (hasRooms) reasons.push('phòng chiếu');
    if (hasShowtimes) reasons.push('lịch chiếu');
    if (hasStaff) reasons.push('nhân viên');
    throw new ApiError(
      400,
      `Không thể xóa rạp chiếu vì vẫn còn ${reasons.join(', ')} trực thuộc`
    );
  }

  await Cinema.findByIdAndDelete(id);
};