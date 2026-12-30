import mongoose from 'mongoose';
import User from '../models/User.js';
import Showtime from '../models/Showtime.js';
import Seat from '../models/Seat.js';
import SeatHold from '../models/SeatHold.js';
import Ticket from '../models/Ticket.js';
import Booking from '../models/Booking.js';
import BookingCombo from '../models/BookingCombo.js';
import Combo from '../models/Combo.js';
import Payment from '../models/Payment.js';
import Customer from '../models/Customer.js';
import {
  BookingStatus,
  CinemaStatus,
  ComboFulfillmentStatus,
  PaymentMethod,
  PaymentStatus,
  Role,
  RoomStatus,
  ShowtimeStatus,
  TicketStatus,
} from '../constants/enums.js';
import * as vnPayService from './vnpay.service.js';
import { syncFinishedShowtimes, syncShowtimeAvailability } from './showtime.service.js';
import { expirePendingBookings } from './booking.service.js';
import {
  calculateSeatsTotal,
  getPriceBySeatType,
  normalizeSeatSurcharges,
} from '../utils/seatPricing.util.js';
import ApiError from '../utils/apiError.util.js';

const resolveStaffContext = async (email, requestedCinemaId = null) => {
  const user = await User.findOne({ email }).populate('workingCinema');
  if (!user) throw new ApiError(401, 'Không tìm thấy tài khoản nhân viên');

  let cinemaId = null;
  if (user.role === Role.STAFF) {
    if (!user.workingCinema) {
      throw new ApiError(403, 'Nhân viên chưa được gán chi nhánh làm việc');
    }
    cinemaId = user.workingCinema._id ? user.workingCinema._id : user.workingCinema;
  } else if (user.role === Role.ADMIN) {
    cinemaId = requestedCinemaId || user.workingCinema?._id || user.workingCinema;
  }

  return { staff: user, cinemaId: cinemaId ? cinemaId.toString() : null };
};

export const getBranchShowtimes = async (staffEmail) => {
  await syncFinishedShowtimes();
  const { cinemaId } = await resolveStaffContext(staffEmail);
  const filter = {
    status: { $in: [ShowtimeStatus.AVAILABLE, ShowtimeStatus.ONGOING] },
    startTime: { $gte: new Date(Date.now() - 30 * 60000) },
  };
  if (cinemaId) {
    filter.cinema = new mongoose.Types.ObjectId(cinemaId);
  }

  const showtimes = await Showtime.find(filter)
    .populate('movie')
    .populate('cinema')
    .populate('room')
    .sort({ startTime: 1 });

  return showtimes
    .filter(
      (st) =>
        st.cinema?.status === CinemaStatus.ACTIVE && st.room?.status === RoomStatus.ACTIVE
    )
    .map((st) => ({
    id: st._id.toString(),
    movieId: st.movie?._id?.toString() || null,
    movieTitle: st.movie?.title || '',
    movieDuration: st.movie?.duration || 0,
    moviePosterUrl: st.movie?.images || null,
    cinemaId: st.cinema?._id?.toString() || null,
    cinemaName: st.cinema?.name || '',
    roomId: st.room?._id?.toString() || null,
    roomName: st.room?.name || '',
    roomCode: st.room?.roomCode || '',
    startTime: st.startTime,
    endTime: st.endTime,
    basePrice: st.basePrice,
    seatSurcharges: normalizeSeatSurcharges(st.seatSurcharges),
    priceBySeatType: getPriceBySeatType(st),
  }));
};

export const checkinTicket = async (staffEmail, bookingId) => {
  if (!bookingId || !mongoose.Types.ObjectId.isValid(String(bookingId).trim())) {
    throw new ApiError(400, 'Mã đơn đặt vé không hợp lệ');
  }
  const { staff, cinemaId } = await resolveStaffContext(staffEmail);

  const booking = await Booking.findById(String(bookingId).trim())
    .populate({ path: 'showtime', populate: ['movie', 'cinema', 'room'] })
    .populate('customer');

  if (!booking) {
    throw new ApiError(404, 'Không tìm thấy đơn đặt vé');
  }

  const bookingCinemaId = booking.showtime?.cinema?._id?.toString() || booking.showtime?.cinema?.toString();
  if (cinemaId && bookingCinemaId !== cinemaId) {
    throw new ApiError(403, 'Vé không thuộc chi nhánh bạn đang làm việc');
  }
  if (booking.status !== BookingStatus.CONFIRMED) {
    throw new ApiError(400, 'Đơn đặt vé chưa được thanh toán hoặc đã bị hủy');
  }
  if (booking.ticketStatus === 'USED') {
    throw new ApiError(400, 'Vé đã được check-in trước đó');
  }

  booking.ticketStatus = 'USED';
  booking.checkedInBy = staff._id;
  await booking.save();

  await Ticket.updateMany({ booking: booking._id }, { $set: { status: TicketStatus.USED } });
  const tickets = await Ticket.find({ booking: booking._id }).populate('seat');

  return {
    bookingId: booking._id.toString(),
    movieTitle: booking.showtime?.movie?.title || '',
    cinemaName: booking.showtime?.cinema?.name || '',
    roomName: booking.showtime?.room?.name || '',
    startTime: booking.showtime?.startTime,
    customerName: booking.customer?.fullName || 'Khách lẻ',
    seats: tickets.map((t) => (t.seat ? `${t.seat.rowLabel}${t.seat.columnNumber}` : '')).filter(Boolean),
    ticketStatus: booking.ticketStatus,
    checkedInBy: staff.fullName,
  };
};

export const getBranchFnbOrders = async (staffEmail) => {
  const { cinemaId } = await resolveStaffContext(staffEmail);
  const showtimeFilter = cinemaId ? { cinema: new mongoose.Types.ObjectId(cinemaId) } : {};
  const showtimeIds = await Showtime.find(showtimeFilter).distinct('_id');

  const bookings = await Booking.find({
    showtime: { $in: showtimeIds },
    status: BookingStatus.CONFIRMED,
    fnbStatus: { $in: ['PENDING', 'DELIVERED'] },
  })
    .populate({ path: 'showtime', populate: ['movie', 'cinema', 'room'] })
    .populate('customer')
    .sort({ bookingDate: -1 })
    .limit(100);

  const bookingIds = bookings.map((b) => b._id);
  const combos = await BookingCombo.find({ booking: { $in: bookingIds } }).populate('combo');
  const combosByBooking = new Map();
  for (const bc of combos) {
    const key = bc.booking.toString();
    if (!combosByBooking.has(key)) combosByBooking.set(key, []);
    combosByBooking.get(key).push({
      id: bc._id.toString(),
      name: bc.combo?.name || 'Combo',
      quantity: bc.quantity,
      fulfillmentStatus: bc.fulfillmentStatus,
    });
  }

  return bookings.map((b) => ({
    bookingId: b._id.toString(),
    customerName: b.customer?.fullName || 'Khách lẻ',
    movieTitle: b.showtime?.movie?.title || '',
    roomName: b.showtime?.room?.name || '',
    startTime: b.showtime?.startTime,
    fnbStatus: b.fnbStatus,
    combos: combosByBooking.get(b._id.toString()) || [],
  }));
};

export const deliverFnbOrder = async (staffEmail, bookingId) => {
  if (!bookingId || !mongoose.Types.ObjectId.isValid(String(bookingId).trim())) {
    throw new ApiError(400, 'Mã đơn không hợp lệ');
  }
  const { staff, cinemaId } = await resolveStaffContext(staffEmail);

  const booking = await Booking.findById(String(bookingId).trim()).populate('showtime');
  if (!booking) throw new ApiError(404, 'Không tìm thấy đơn đặt vé');

  const bookingCinemaId = booking.showtime?.cinema?.toString();
  if (cinemaId && bookingCinemaId !== cinemaId) {
    throw new ApiError(403, 'Đơn không thuộc chi nhánh bạn đang làm việc');
  }
  if (booking.status !== BookingStatus.CONFIRMED) {
    throw new ApiError(400, 'Đơn chưa thanh toán');
  }
  if (booking.fnbStatus === 'DELIVERED') {
    throw new ApiError(400, 'Đơn bắp nước này đã được giao');
  }

  booking.fnbStatus = 'DELIVERED';
  booking.fnbDeliveredBy = staff._id;
  await booking.save();

  await BookingCombo.updateMany(
    { booking: booking._id },
    {
      $set: {
        fulfillmentStatus: ComboFulfillmentStatus.RECEIVED,
        receivedAt: new Date(),
        receivedByStaff: staff._id,
      },
    }
  );

  return {
    bookingId: booking._id.toString(),
    fnbStatus: booking.fnbStatus,
    fnbDeliveredBy: staff.fullName,
  };
};

export const createWalkInBooking = async (staffEmail, request, req) => {
  const { staff, cinemaId } = await resolveStaffContext(staffEmail);
  const { showtimeId, seatIds = [], combos = [], paymentMethod = 'CASH', customerName } = request;

  if (!showtimeId || !Array.isArray(seatIds) || seatIds.length === 0) {
    throw new ApiError(400, 'Vui lòng chọn suất chiếu và ít nhất 1 ghế');
  }

  const showtime = await Showtime.findById(showtimeId)
    .populate('cinema', 'status')
    .populate('room', 'status');
  if (!showtime) throw new ApiError(404, 'Không tìm thấy suất chiếu');

  const showtimeCinemaId = showtime.cinema?._id
    ? showtime.cinema._id.toString()
    : showtime.cinema.toString();
  const showtimeRoomId = showtime.room?._id
    ? showtime.room._id.toString()
    : showtime.room.toString();

  if (cinemaId && showtimeCinemaId !== cinemaId) {
    throw new ApiError(403, 'Suất chiếu không thuộc chi nhánh bạn đang làm việc');
  }
  if (![ShowtimeStatus.AVAILABLE, ShowtimeStatus.ONGOING].includes(showtime.status)) {
    throw new ApiError(409, 'Suất chiếu không còn nhận bán vé');
  }
  if (showtime.startTime < new Date(Date.now() - 30 * 60000)) {
    throw new ApiError(409, 'Suất chiếu đã quá thời gian bán vé tại quầy');
  }
  if (
    showtime.cinema?.status !== CinemaStatus.ACTIVE ||
    showtime.room?.status !== RoomStatus.ACTIVE
  ) {
    throw new ApiError(409, 'Rạp hoặc phòng chiếu hiện đang tạm ngưng hoạt động');
  }

  await expirePendingBookings(showtimeId);

  const requestedSeatIds = [...new Set(seatIds.map(String))];
  const seats = await Seat.find({ _id: { $in: requestedSeatIds }, room: showtimeRoomId });
  if (seats.length !== requestedSeatIds.length) {
    throw new ApiError(400, 'Một số ghế không hợp lệ hoặc không thuộc phòng chiếu');
  }

  const [bookedTickets, activeHolds] = await Promise.all([
    Ticket.find({
      showtime: showtimeId,
      status: {
        $in: [TicketStatus.PENDING, TicketStatus.CONFIRMED, TicketStatus.ISSUED, TicketStatus.USED],
      },
    }),
    SeatHold.exists({
      showtime: showtimeId,
      seat: { $in: requestedSeatIds },
      expiresAt: { $gt: new Date() },
    }),
  ]);
  const bookedSet = new Set(bookedTickets.map((t) => t.seat.toString()));
  if (requestedSeatIds.some((id) => bookedSet.has(id))) {
    throw new ApiError(409, 'Một số ghế đã có người đặt hoặc đang chờ thanh toán');
  }
  if (activeHolds) {
    throw new ApiError(409, 'Một số ghế đang được khách hàng giữ chỗ trực tuyến');
  }

  let comboTotal = 0;
  const pendingCombos = [];
  for (const item of combos) {
    const qty = Number(item.quantity);
    if (qty > 0 && item.comboId) {
      const combo = await Combo.findById(item.comboId);
      if (!combo || !combo.isActive) {
        throw new ApiError(400, 'Combo không hợp lệ hoặc ngừng bán');
      }
      const unitPrice = Number(combo.price);
      const totalPrice = unitPrice * qty;
      comboTotal += totalPrice;
      pendingCombos.push({
        combo: combo._id,
        quantity: qty,
        unitPrice,
        totalPrice,
      });
    }
  }

  let walkInCustomer = await Customer.findOne({ email: 'walkin@cinemax.local' });
  if (!walkInCustomer) {
    walkInCustomer = await Customer.create({
      fullName: customerName?.trim() || 'Khách tại quầy',
      email: 'walkin@cinemax.local',
      passwordHash: 'walkin',
      role: Role.CUSTOMER,
    });
  }

  const totalAmount = calculateSeatsTotal(showtime, seats) + comboTotal;
  const isCash = paymentMethod === PaymentMethod.CASH;
  const fnbStatus = pendingCombos.length > 0 ? 'PENDING' : 'NONE';

  const booking = await Booking.create({
    customer: walkInCustomer._id,
    showtime: showtime._id,
    bookingDate: new Date(),
    basePrice: totalAmount,
    discountAmount: 0,
    subtotal: totalAmount,
    totalAmount,
    status: isCash ? BookingStatus.CONFIRMED : BookingStatus.PENDING,
    ticketStatus: 'UNUSED',
    fnbStatus,
    bookingChannel: 'POS',
    receivedByStaff: isCash ? staff._id : null,
  });

  if (pendingCombos.length > 0) {
    await BookingCombo.insertMany(
      pendingCombos.map((bc) => ({
        ...bc,
        booking: booking._id,
        fulfillmentStatus: isCash
          ? ComboFulfillmentStatus.PAID_NOT_RECEIVED
          : ComboFulfillmentStatus.UNPAID,
      }))
    );
  }

  await Ticket.insertMany(
    seats.map((seat) => ({
      booking: booking._id,
      customer: walkInCustomer._id,
      seat: seat._id,
      showtime: showtime._id,
      status: isCash ? TicketStatus.CONFIRMED : TicketStatus.PENDING,
    }))
  );
  await syncShowtimeAvailability(showtime._id);

  const txnRef = vnPayService.getRandomNumber(8);
  await Payment.create({
    amount: totalAmount,
    transactionCode: txnRef,
    paymentMethod: isCash ? PaymentMethod.CASH : PaymentMethod.VNPAY,
    status: isCash ? PaymentStatus.PAID : PaymentStatus.UNPAID,
    paidAt: isCash ? new Date() : null,
    booking: booking._id,
    receivedByStaff: isCash ? staff._id : null,
  });

  if (!isCash) {
    const returnUrl =
      process.env.VNPAY_RETURN_URL || 'http://localhost:8081/api/bookings/vnpay-return';
    const orderInfo = `POS Booking ID: ${booking._id.toString()}`;
    const paymentUrl = vnPayService.createPaymentUrl(req, totalAmount, orderInfo, txnRef, returnUrl);
    return {
      bookingId: booking._id.toString(),
      totalAmount,
      paymentUrl,
      status: booking.status,
    };
  }

  return {
    bookingId: booking._id.toString(),
    totalAmount,
    status: booking.status,
    ticketStatus: booking.ticketStatus,
    fnbStatus: booking.fnbStatus,
    seats: seats.map((s) => `${s.rowLabel}${s.columnNumber}`),
    receivedByStaff: staff.fullName,
  };
};
