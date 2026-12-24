import Cinema from '../../models/Cinema.js';
import { CinemaStatus } from '../../constants/enums.js';

export class DefaultCinemaFactory {
  createCinema(request) {
    return new Cinema({
      name: request.name,
      phoneNumber: request.phoneNumber,
      area: request.area,
      address: request.address,
      status: request.status || CinemaStatus.ACTIVE,
    });
  }
}

export const cinemaFactory = new DefaultCinemaFactory();