import { SeatType } from '../constants/enums.js';
import ApiError from './apiError.util.js';

export const DEFAULT_SEAT_SURCHARGES = Object.freeze({
  [SeatType.STANDARD]: 0,
  [SeatType.VIP]: 20000,
  [SeatType.COUPLE]: 40000,
  [SeatType.DISABLED_ACCESS]: 0,
});

export const normalizeSeatType = (seatType) => {
  const raw = String(seatType || SeatType.STANDARD).trim().toUpperCase();
  if (raw === 'SWEETBOX') return SeatType.COUPLE;
  if (raw === 'REGULAR') return SeatType.STANDARD;
  return raw;
};

export const normalizeSeatSurcharges = (input, { strict = false } = {}) => {
  if (!input || typeof input !== 'object') {
    return {
      STANDARD: DEFAULT_SEAT_SURCHARGES.STANDARD,
      VIP: DEFAULT_SEAT_SURCHARGES.VIP,
      COUPLE: DEFAULT_SEAT_SURCHARGES.COUPLE,
    };
  }

  const parseField = (val, fallback, label) => {
    if (val === undefined || val === null || val === '') return fallback;
    const num = Number(val);
    if (!Number.isFinite(num) || num < 0) {
      if (strict) {
        throw new ApiError(400, `Phụ thu ${label} phải là số không âm`);
      }
      return fallback;
    }
    return Math.round(num);
  };

  return {
    STANDARD: parseField(input.STANDARD, DEFAULT_SEAT_SURCHARGES.STANDARD, 'ghế thường'),
    VIP: parseField(input.VIP, DEFAULT_SEAT_SURCHARGES.VIP, 'ghế VIP'),
    COUPLE: parseField(
      input.COUPLE ?? input.SWEETBOX,
      DEFAULT_SEAT_SURCHARGES.COUPLE,
      'ghế đôi'
    ),
  };
};

export const getSeatSurcharge = (showtime, seatType) => {
  const normalizedType = normalizeSeatType(seatType);
  const surcharges = normalizeSeatSurcharges(showtime?.seatSurcharges);
  if (normalizedType === SeatType.VIP) return surcharges.VIP;
  if (normalizedType === SeatType.COUPLE) return surcharges.COUPLE;
  return surcharges.STANDARD;
};

export const getSeatPrice = (showtime, seatType) => {
  const base = Math.max(0, Number(showtime?.basePrice) || 0);
  return base + getSeatSurcharge(showtime, seatType);
};

export const getPriceBySeatType = (showtime) => ({
  STANDARD: getSeatPrice(showtime, SeatType.STANDARD),
  VIP: getSeatPrice(showtime, SeatType.VIP),
  COUPLE: getSeatPrice(showtime, SeatType.COUPLE),
});

export const calculateSeatsTotal = (showtime, seats = []) => {
  return (seats || []).reduce(
    (sum, seat) => sum + getSeatPrice(showtime, seat?.seatType || seat?.type),
    0
  );
};
