import Booking from '../models/Booking.js';
import Ticket from '../models/Ticket.js';
import BookingCombo from '../models/BookingCombo.js';
import Payment from '../models/Payment.js';
import { expirePendingBookings } from './booking.service.js';
import ApiError from '../utils/apiError.util.js';

const pad2 = (n) => String(n).padStart(2, '0');

const formatDate = (date) => {
  const d = new Date(date);
  return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`;
};

const formatTime = (date) => {
  const d = new Date(date);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
};

const formatDateTime = (date) => `${formatDate(date)} ${formatTime(date)}`;

const mapToMyBookingResponse = async (booking) => {
  const [tickets, bookingCombos, payment] = await Promise.all([
    Ticket.find({ booking: booking._id }).populate('seat'),
    BookingCombo.find({ booking: booking._id })
      .populate('combo')
      .populate('receivedByStaff'),
    Payment.findOne({ booking: booking._id }).select('status'),
  ]);

  const seatLabels = tickets
    .map((t) => (t.seat ? `${t.seat.rowLabel}${t.seat.columnNumber}` : ''))
    .filter(Boolean)
    .sort();

  const comboResponses = bookingCombos.map((bc) => ({
    id: bc._id.toString(),
    comboId: bc.combo?._id ? bc.combo._id.toString() : null,
    comboName: bc.combo?.name || 'Combo',
    description: bc.combo?.description || '',
    imageUrl: bc.combo?.imageUrl || '',
    quantity: bc.quantity,
    price: bc.price,
    fulfillmentStatus: bc.fulfillmentStatus,
    receivedAt: bc.receivedAt || null,
    confirmedByStaffId: bc.receivedByStaff?._id ? bc.receivedByStaff._id.toString() : null,
    confirmedByStaffName: bc.receivedByStaff?.fullName || null,
  }));

  const { showtime } = booking;
  const movie = showtime?.movie;
  const cinema = showtime?.cinema;
  const room = showtime?.room;

  return {
    bookingId: booking._id.toString(),
    groupBookingSessionId: booking.groupBookingSession?.toString() || null,
    movieTitle: movie?.title || '',
    posterUrl: movie?.images || null,
    showDate: showtime?.startTime ? formatDate(showtime.startTime) : '',
    showtime:
      showtime?.startTime && showtime?.endTime
        ? `${formatTime(showtime.startTime)} - ${formatTime(showtime.endTime)}`
        : '',
    cinemaName: cinema?.name || '',
    roomName: room?.name || '',
    seatLabels,
    status: booking.status,
    paymentStatus: payment?.status || null,
    totalAmount: booking.totalAmount,
    bookingDate: booking.bookingDate ? formatDateTime(booking.bookingDate) : '',
    ticketCount: tickets.length,
    combos: comboResponses,
  };
};

export const getMyBookings = async (customerId) => {
  const bookings = await Booking.find({ customer: customerId })
    .populate({
      path: 'showtime',
      populate: [{ path: 'movie' }, { path: 'cinema' }, { path: 'room' }],
    })
    .sort({ bookingDate: -1 });

  return Promise.all(bookings.map(mapToMyBookingResponse));
};

export const getBookingDetail = async (bookingId, customerId) => {
  let booking = await Booking.findById(bookingId).populate({
    path: 'showtime',
    populate: [{ path: 'movie' }, { path: 'cinema' }, { path: 'room' }],
  });

  if (!booking) {
    throw new ApiError(404, 'Booking không tồn tại');
  }
  if (!booking.customer || booking.customer.toString() !== customerId.toString()) {
    throw new ApiError(403, 'Bạn không có quyền xem booking này');
  }
  if (booking.status === 'PENDING' && booking.paymentDeadline <= new Date()) {
    await expirePendingBookings(booking.showtime._id);
    booking = await Booking.findById(bookingId).populate({ path: 'showtime',
      populate: [{ path: 'movie' }, { path: 'cinema' }, { path: 'room' }] });
  }

  return mapToMyBookingResponse(booking);
};
