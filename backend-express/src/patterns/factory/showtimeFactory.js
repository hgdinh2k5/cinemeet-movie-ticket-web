import Showtime from '../../models/Showtime.js';
import { ShowtimeStatus } from '../../constants/enums.js';
import { parseVietnamDateTime } from '../../utils/dateFilter.util.js';
import { normalizeSeatSurcharges } from '../../utils/seatPricing.util.js';

const ROOM_BUFFER_MINUTES = 15;

export class DefaultShowtimeFactory {
  createShowtime(request, movie, cinemaId, roomId) {
    const showtime = new Showtime();
    this.updateShowtime(showtime, request, movie, cinemaId, roomId);
    return showtime;
  }

  updateShowtime(showtime, request, movie, cinemaId, roomId) {
    const startTime = parseVietnamDateTime(request.startTime) || new Date(request.startTime);
    const endTime = new Date(
      startTime.getTime() + ((movie.duration || 0) + ROOM_BUFFER_MINUTES) * 60000
    );

    showtime.movie = movie._id;
    showtime.cinema = cinemaId;
    showtime.room = roomId;
    showtime.startTime = startTime;
    showtime.endTime = endTime;
    showtime.basePrice = request.basePrice;
    showtime.seatSurcharges = normalizeSeatSurcharges(
      request.seatSurcharges ?? showtime.seatSurcharges,
      { strict: Boolean(request.seatSurcharges) }
    );
    showtime.status = request.status || ShowtimeStatus.AVAILABLE;
  }
}

export const showtimeFactory = new DefaultShowtimeFactory();