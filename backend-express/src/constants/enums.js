import ApiError from '../utils/apiError.util.js';

export const AccountStatus = Object.freeze({
  ACTIVE: 'ACTIVE',
  LOCKED: 'LOCKED',
  INACTIVE: 'INACTIVE',
});

export const AgeRating = Object.freeze({
  P: 'P',
  K: 'K',
  T13: 'T13',
  T16: 'T16',
  T18: 'T18',
  C: 'C',
});

export const BookingStatus = Object.freeze({
  PENDING: 'PENDING',
  CONFIRMED: 'CONFIRMED',
  CANCELLED: 'CANCELLED',
  EXPIRED: 'EXPIRED',
});

export const CinemaStatus = Object.freeze({
  ACTIVE: 'ACTIVE',
  MAINTENANCE: 'MAINTENANCE',
  CLOSED: 'CLOSED',
});

export const CineMeetReportReason = Object.freeze({
  HARASSMENT: 'HARASSMENT',
  INAPPROPRIATE_CONTENT: 'INAPPROPRIATE_CONTENT',
  SPAM: 'SPAM',
  FAKE_PROFILE: 'FAKE_PROFILE',
  SCAM: 'SCAM',
  HATE_SPEECH: 'HATE_SPEECH',
  OTHER: 'OTHER',
});

export const CineMeetReportStatus = Object.freeze({
  PENDING: 'PENDING',
  REVIEWING: 'REVIEWING',
  RESOLVED: 'RESOLVED',
  REJECTED: 'REJECTED',
});

export const CineMeetReportTargetType = Object.freeze({
  USER: 'USER',
  MESSAGE: 'MESSAGE',
});

export const ComboFulfillmentStatus = Object.freeze({
  UNPAID: 'UNPAID',
  PENDING_PAYMENT: 'PENDING_PAYMENT',
  PAID_NOT_RECEIVED: 'PAID_NOT_RECEIVED',
  RECEIVED: 'RECEIVED',
  CANCELLED: 'CANCELLED',
});

export const DashboardPeriod = Object.freeze({
  TODAY: 'TODAY',
  LAST_7_DAYS: 'LAST_7_DAYS',
  LAST_30_DAYS: 'LAST_30_DAYS',
  MONTH: 'MONTH',
  YEAR: 'YEAR',
  CUSTOM: 'CUSTOM',
});

export const GroupBookingStatus = Object.freeze({
  WAITING: 'WAITING',
  PROCESSING: 'PROCESSING',
  COMPLETED: 'COMPLETED',
  EXPIRED: 'EXPIRED',
  CANCELLED: 'CANCELLED',
});

export const GroupMemberStatus = Object.freeze({
  UNPAID: 'UNPAID',
  PAID: 'PAID',
  FAILED: 'FAILED',
  CANCELLED: 'CANCELLED',
});

export const LogAction = Object.freeze({
  LOGIN: 'LOGIN',
  BOOKING_CREATED: 'BOOKING_CREATED',
  PAYMENT_PROCESSED: 'PAYMENT_PROCESSED',
  TICKET_CANCELLED: 'TICKET_CANCELLED',
  MOVIE_UPDATED: 'MOVIE_UPDATED',
  SHOWTIME_UPDATED: 'SHOWTIME_UPDATED',
  PERMISSION_CHANGED: 'PERMISSION_CHANGED',
  SYSTEM_ERROR: 'SYSTEM_ERROR',
});

export const LogLevel = Object.freeze({
  INFO: 'INFO',
  WARNING: 'WARNING',
  ERROR: 'ERROR',
  DEBUG: 'DEBUG',
});

export const MatchStatus = Object.freeze({
  ACTIVE: 'ACTIVE',
  BLOCKED: 'BLOCKED',
  CLOSED: 'CLOSED',
});

export const MovieDateStatus = Object.freeze({
  PROPOSED: 'PROPOSED',
  ACCEPTED: 'ACCEPTED',
  REJECTED: 'REJECTED',
  CANCELLED: 'CANCELLED',
});

export const MovieStatus = Object.freeze({
  COMING_SOON: 'COMING_SOON',
  NOW_SHOWING: 'NOW_SHOWING',
  ENDED: 'ENDED',
});

// Tương đương @JsonCreator trong MovieStatus.java
export const parseMovieStatus = (value) => {
  if (value === null || value === undefined || String(value).trim() === '') {
    return null;
  }
  const normalized = String(value).trim().toUpperCase().replace(/\s+/g, '_');
  if (normalized === 'STOPPED' || normalized === 'ENDED') {
    return MovieStatus.ENDED;
  }
  if (normalized === 'UPCOMING' || normalized === 'FEATURED') {
    return MovieStatus.COMING_SOON;
  }
  if (Object.values(MovieStatus).includes(normalized)) {
    return normalized;
  }
  throw new ApiError(
    400,
    'Trạng thái phim không hợp lệ. Chọn một trong: COMING_SOON, NOW_SHOWING, ENDED'
  );
};

export const NotificationType = Object.freeze({
  REGISTER_SUCCESS: 'REGISTER_SUCCESS',
  BOOKING_SUCCESS: 'BOOKING_SUCCESS',
  PAYMENT_SUCCESS: 'PAYMENT_SUCCESS',
  PAYMENT_FAILED: 'PAYMENT_FAILED',
  TICKET_CANCELLED: 'TICKET_CANCELLED',
  SHOWTIME_CHANGED: 'SHOWTIME_CHANGED',
  GROUP_BOOKING_STATUS: 'GROUP_BOOKING_STATUS',
  CINEMEET_MATCH: 'CINEMEET_MATCH',
});

export const PaymentMethod = Object.freeze({
  MOMO: 'MOMO',
  VNPAY: 'VNPAY',
  CASH: 'CASH',
  BANK_CARD: 'BANK_CARD',
});

export const PaymentStatus = Object.freeze({
  UNPAID: 'UNPAID',
  PAID: 'PAID',
  FAILED: 'FAILED',
  RECONCILE: 'RECONCILE',
});

export const ReviewStatus = Object.freeze({
  VISIBLE: 'VISIBLE',
  HIDDEN: 'HIDDEN',
  DELETED: 'DELETED',
});

export const Role = Object.freeze({
  CUSTOMER: 'CUSTOMER',
  STAFF: 'STAFF',
  ADMIN: 'ADMIN',
});

export const RoomStatus = Object.freeze({
  ACTIVE: 'ACTIVE',
  INACTIVE: 'INACTIVE',
  MAINTENANCE: 'MAINTENANCE',
});

export const RoomType = Object.freeze({
  STANDARD_2D: 'STANDARD_2D',
  PREMIUM_3D: 'PREMIUM_3D',
  IMAX: 'IMAX',
  COUPLE_ROOM: 'COUPLE_ROOM',
});

export const SeatStatus = Object.freeze({
  AVAILABLE: 'AVAILABLE',
  SELECTED: 'SELECTED',
  TEMPORARILY_HELD: 'TEMPORARILY_HELD',
  BOOKED: 'BOOKED',
  UNAVAILABLE: 'UNAVAILABLE',
});

export const SeatType = Object.freeze({
  STANDARD: 'STANDARD',
  VIP: 'VIP',
  COUPLE: 'COUPLE',
  DISABLED_ACCESS: 'DISABLED_ACCESS',
});

export const ShowtimeStatus = Object.freeze({
  AVAILABLE: 'AVAILABLE',
  ONGOING: 'ONGOING',
  SOLD_OUT: 'SOLD_OUT',
  CANCELLED: 'CANCELLED',
  FINISHED: 'FINISHED',
});

export const SwipeDirection = Object.freeze({
  LEFT: 'LEFT',
  RIGHT: 'RIGHT',
});

export const TicketStatus = Object.freeze({
  PENDING: 'PENDING',
  CONFIRMED: 'CONFIRMED',
  ISSUED: 'ISSUED',
  USED: 'USED',
  EXPIRED: 'EXPIRED',
  CANCELLED: 'CANCELLED',
});

export const VoucherStatus = Object.freeze({
  DRAFT: 'DRAFT',
  ACTIVE: 'ACTIVE',
  SUSPENDED: 'SUSPENDED',
  EXPIRED: 'EXPIRED',
});

export const VoucherType = Object.freeze({
  PERCENT_DISCOUNT: 'PERCENT_DISCOUNT',
  BUY_N_GET_FREE: 'BUY_N_GET_FREE',
  MIN_TICKET_DISCOUNT: 'MIN_TICKET_DISCOUNT',
  MAX_CAP_PERCENT_DISCOUNT: 'MAX_CAP_PERCENT_DISCOUNT',
});
