import mongoose from 'mongoose';
import Showtime from '../models/Showtime.js';
import Seat from '../models/Seat.js';
import SeatHold from '../models/SeatHold.js';
import Ticket from '../models/Ticket.js';
import Booking from '../models/Booking.js';
import BookingCombo from '../models/BookingCombo.js';
import Combo from '../models/Combo.js';
import Voucher from '../models/Voucher.js';
import Payment from '../models/Payment.js';
import Customer from '../models/Customer.js';
import User from '../models/User.js';
import {
  BookingStatus,
  CinemaStatus,
  ComboFulfillmentStatus,
  PaymentMethod,
  PaymentStatus,
  RoomStatus,
  ShowtimeStatus,
  TicketStatus,
} from '../constants/enums.js';
import * as voucherService from './voucher.service.js';
import * as vnPayService from './vnpay.service.js';
import { syncFinishedShowtimes, syncShowtimeAvailability } from './showtime.service.js';
import { buildDateRangeFilter } from '../utils/dateFilter.util.js';
import {
  calculateSeatsTotal,
  getPriceBySeatType,
  getSeatPrice,
  normalizeSeatSurcharges,
} from '../utils/seatPricing.util.js';
import ApiError from '../utils/apiError.util.js';

const getCinemaCity = (cinema) => cinema?.city?.trim() || cinema?.area?.trim() || 'TP.HCM';

const getShowtimeDayFilter = (movieId, dateStr, fromDate, toDate) => {
  if (!mongoose.Types.ObjectId.isValid(movieId)) {
    return null;
  }
  const range = buildDateRangeFilter(fromDate || dateStr, toDate || dateStr);
  if (!range) return null;
  const minStart = new Date(Math.max(range.$gte ? range.$gte.getTime() : 0, Date.now()));
  if (range.$lte && minStart > range.$lte) {
    return null;
  }
  return {
    movie: new mongoose.Types.ObjectId(movieId),
    status: ShowtimeStatus.AVAILABLE,
    startTime: {
      ...range,
      $gte: minStart,
    },
  };
};

const toShowtimeResponse = (showtime) => ({
  id: showtime._id.toString(),
  movieId: showtime.movie?._id ? showtime.movie._id.toString() : null,
  movieTitle: showtime.movie?.title || '',
  movieDuration: showtime.movie?.duration ?? null,
  moviePosterUrl: showtime.movie?.images || null,
  cinemaId: showtime.cinema?._id ? showtime.cinema._id.toString() : null,
  cinemaName: showtime.cinema?.name || '',
  roomId: showtime.room?._id ? showtime.room._id.toString() : null,
  roomName: showtime.room?.name || '',
  roomCode: showtime.room?.roomCode || '',
  seatCount: showtime.room?.seatCount ?? null,
  startTime: showtime.startTime,
  endTime: showtime.endTime,
  basePrice: showtime.basePrice,
  seatSurcharges: normalizeSeatSurcharges(showtime.seatSurcharges),
  priceBySeatType: getPriceBySeatType(showtime),
  status: showtime.status,
  locked: false,
});

export const getCitiesWithShowtimes = async (movieId, dateStr, fromDate, toDate) => {
  await syncFinishedShowtimes();
  const filter = getShowtimeDayFilter(movieId, dateStr, fromDate, toDate);
  if (!filter) return [];
  const showtimes = await Showtime.find(filter).populate('cinema').populate('room').lean();

  const citiesSet = new Set();
  for (const st of showtimes) {
    if (
      st.cinema &&
      st.cinema.status === CinemaStatus.ACTIVE &&
      st.room &&
      st.room.status === RoomStatus.ACTIVE
    ) {
      citiesSet.add(getCinemaCity(st.cinema));
    }
  }
  return Array.from(citiesSet);
};

export const getCinemasAndShowtimes = async (movieId, city, dateStr, fromDate, toDate) => {
  await syncFinishedShowtimes();
  const filter = getShowtimeDayFilter(movieId, dateStr, fromDate, toDate);
  if (!filter || !city?.trim()) return [];
  const showtimes = await Showtime.find(filter)
    .populate('movie')
    .populate('cinema')
    .populate('room')
    .sort({ startTime: 1 })
    .lean();

  const grouped = new Map();
  for (const st of showtimes) {
    if (
      !st.cinema ||
      st.cinema.status !== CinemaStatus.ACTIVE ||
      !st.room ||
      st.room.status !== RoomStatus.ACTIVE ||
      getCinemaCity(st.cinema).toLowerCase() !== city.trim().toLowerCase()
    ) {
      continue;
    }
    const cId = st.cinema._id.toString();
    if (!grouped.has(cId)) {
      grouped.set(cId, {
        cinema: {
          id: cId,
          name: st.cinema.name,
          phoneNumber: st.cinema.phoneNumber || null,
          city: getCinemaCity(st.cinema),
          area: getCinemaCity(st.cinema),
          address: st.cinema.address || null,
          mapUrl: st.cinema.mapUrl || null,
          status: st.cinema.status,
        },
        showtimes: [],
      });
    }
    grouped.get(cId).showtimes.push(toShowtimeResponse(st));
  }

  return Array.from(grouped.values());
};

// A pending ticket reserves its seat only until the order's payment deadline.
// Expiration and payment settlement both write the order inside a transaction.
export const expirePendingBookings = async (showtimeId, existingSession = null) => {
  const expire = async (session) => {
    const now = new Date();
    const expiredQuery = Booking.find({
      showtime: showtimeId,
      status: BookingStatus.PENDING,
      paymentDeadline: { $lte: now },
    }).select('_id');
    if (session) expiredQuery.session(session);
    const expired = await expiredQuery;

    let releasedAny = false;
    const opts = session ? { session } : undefined;
    for (const order of expired) {
      const changed = await Booking.findOneAndUpdate(
        { _id: order._id, status: BookingStatus.PENDING, paymentDeadline: { $lte: now } },
        { $set: { status: BookingStatus.EXPIRED } },
        opts
      );
      if (!changed) continue;
      releasedAny = true;
      await Ticket.updateMany(
        { booking: order._id, status: TicketStatus.PENDING },
        { $set: { status: TicketStatus.CANCELLED } },
        opts
      );
      await BookingCombo.updateMany(
        { booking: order._id },
        { $set: { fulfillmentStatus: ComboFulfillmentStatus.CANCELLED } },
        opts
      );
    }
    if (releasedAny) {
      await syncShowtimeAvailability(showtimeId, session);
    }
  };
  if (existingSession) return expire(existingSession);
  try {
    return await mongoose.connection.transaction(expire);
  } catch (err) {
    if (err?.code === 20 || /Transaction numbers are only allowed/i.test(err?.message || '')) {
      return expire(null);
    }
    throw err;
  }
};

export const getShowtimeSeats = async (showtimeId) => {
  const showtime = await Showtime.findById(showtimeId);
  if (!showtime) {
    throw new ApiError(404, 'Không tìm thấy suất chiếu');
  }
  await expirePendingBookings(showtimeId);

  const [roomSeats, seatHolds, bookedTickets] = await Promise.all([
    Seat.find({ room: showtime.room }),
    SeatHold.find({ showtime: showtimeId, expiresAt: { $gt: new Date() } }),
    Ticket.find({
      showtime: showtimeId,
      status: { $in: [TicketStatus.PENDING, TicketStatus.CONFIRMED, TicketStatus.ISSUED, TicketStatus.USED] },
    }),
  ]);

  const seats = roomSeats.map((seat) => ({
    id: seat._id.toString(),
    rowLabel: seat.rowLabel,
    columnNumber: seat.columnNumber,
    seatType: seat.seatType,
    status: seat.status,
    price: getSeatPrice(showtime, seat.seatType),
  }));

  const seatHoldResponses = seatHolds.map((hold) => ({
    id: hold._id.toString(),
    seatId: hold.seat ? hold.seat.toString() : null,
    customerId: hold.customer ? hold.customer.toString() : null,
    holdTime: hold.holdTime,
  }));

  const bookedSeatIds = bookedTickets
    .map((t) => (t.seat ? t.seat.toString() : null))
    .filter(Boolean);

  return {
    seats,
    seatHolds: seatHoldResponses,
    bookedSeatIds,
    basePrice: showtime.basePrice,
    seatSurcharges: normalizeSeatSurcharges(showtime.seatSurcharges),
    priceBySeatType: getPriceBySeatType(showtime),
  };
};

// Internal context is supplied only by the authorized CineMeet adapter, never
// from the public checkout body. Both flows create the same Booking/Ticket/Payment.
const createCheckout = async (request, req, context = {}) => {
  const session = context.session || null;
  const createRecord = async (Model, data) => session
    ? (await Model.create([data], { session }))[0] : Model.create(data);
  let customer = null;
  if (req?.user?.email) {
    customer = await User.findOne({ email: String(req.user.email).trim().toLowerCase() });
  }
  const cleanCustomerId = request?.customerId ? String(request.customerId).trim() : '';
  if (!customer && cleanCustomerId && mongoose.Types.ObjectId.isValid(cleanCustomerId)) {
    customer =
      (await Customer.findById(cleanCustomerId)) || (await User.findById(cleanCustomerId));
  }
  if (!customer && request?.customerEmail) {
    customer = await User.findOne({
      email: String(request.customerEmail).trim().toLowerCase(),
    });
  }
  if (!customer && cleanCustomerId) {
    console.warn('[Checkout] Invalid or unknown customerId:', cleanCustomerId);
    throw new ApiError(
      401,
      'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại để thanh toán.'
    );
  }
  if (!customer) {
    customer = await Customer.findOne();
    if (!customer) {
      customer = await Customer.create({
        fullName: 'Guest',
        email: `guest_${Date.now()}@cinemax.local`,
        passwordHash: 'guest',
      });
    }
  }

  const cleanShowtimeId = String(request?.showtimeId || '').trim();
  if (!mongoose.Types.ObjectId.isValid(cleanShowtimeId)) {
    console.warn('[Checkout] Invalid showtimeId:', request?.showtimeId);
    throw new ApiError(400, 'Mã suất chiếu không hợp lệ. Vui lòng chọn lại suất chiếu.');
  }

  const showtime = await Showtime.findById(cleanShowtimeId)
    .populate('cinema', 'status')
    .populate('room', 'status');
  if (!showtime) throw new ApiError(404, 'Không tìm thấy suất chiếu');
  if (showtime.status !== ShowtimeStatus.AVAILABLE || showtime.startTime <= new Date()) {
    throw new ApiError(409, 'Suất chiếu không còn nhận đặt vé.');
  }
  if (
    showtime.cinema?.status !== CinemaStatus.ACTIVE ||
    showtime.room?.status !== RoomStatus.ACTIVE
  ) {
    throw new ApiError(409, 'Rạp hoặc phòng chiếu hiện đang tạm ngưng hoạt động.');
  }
  await expirePendingBookings(showtime._id, session);

  const rawSeatIds = Array.isArray(request?.seatIds) ? request.seatIds : [];
  const requestedSeatIds = [
    ...new Set(
      rawSeatIds
        .map((s) => (s && typeof s === 'object' ? String(s.id || s._id || '').trim() : String(s || '').trim()))
        .filter(Boolean)
    ),
  ];
  if (requestedSeatIds.length === 0) {
    throw new ApiError(400, 'Vui lòng chọn ít nhất 1 ghế ngồi.');
  }
  const invalidSeatIds = requestedSeatIds.filter((id) => !mongoose.Types.ObjectId.isValid(id));
  if (invalidSeatIds.length > 0) {
    console.warn('[Checkout] Invalid seatIds:', invalidSeatIds);
    throw new ApiError(
      400,
      'Mã ghế ngồi không hợp lệ. Vui lòng bấm "Làm mới sơ đồ" và chọn lại ghế.'
    );
  }

  const seats = await Seat.find({ _id: { $in: requestedSeatIds } });
  if (seats.length !== requestedSeatIds.length) {
    throw new ApiError(400, 'Một số ghế không hợp lệ');
  }

  const bookedTickets = await Ticket.find({
    showtime: cleanShowtimeId,
    status: { $in: [TicketStatus.PENDING, TicketStatus.CONFIRMED, TicketStatus.ISSUED, TicketStatus.USED] },
  }).session(session);
  const alreadyBookedSet = new Set(bookedTickets.map((t) => t.seat.toString()));
  const conflictingSeatIds = requestedSeatIds.filter((id) => alreadyBookedSet.has(id));
  if (conflictingSeatIds.length > 0) {
    throw new ApiError(409, `Ghế đã được đặt: [${conflictingSeatIds.join(', ')}]`);
  }

  const showtimeRoomId = showtime.room?._id
    ? showtime.room._id.toString()
    : showtime.room.toString();
  if (seats.some((seat) => seat.room?.toString() !== showtimeRoomId)) {
    throw new ApiError(400, 'Ghế không thuộc phòng của suất chiếu này.');
  }
  const otherHold = await SeatHold.exists({ showtime: showtime._id,
    seat: { $in: requestedSeatIds }, customer: { $ne: customer._id }, expiresAt: { $gt: new Date() } });
  if (otherHold) throw new ApiError(409, 'Ghế đang được người khác giữ. Vui lòng chọn ghế khác.');

  const ticketBasePrice = calculateSeatsTotal(showtime, seats);
  let comboTotal = 0;
  const pendingCombos = [];

  if (Array.isArray(request.combos) && request.combos.length > 0) {
    for (const item of request.combos) {
      if (item && Number(item.quantity) > 0) {
        const cleanComboId = String(item.comboId || item.id || item._id || '').trim();
        if (!cleanComboId) continue;
        if (!mongoose.Types.ObjectId.isValid(cleanComboId)) {
          console.warn('[Checkout] Invalid comboId:', cleanComboId);
          throw new ApiError(400, 'Mã combo bắp nước không hợp lệ. Vui lòng chọn lại combo.');
        }

        const combo = await Combo.findById(cleanComboId);
        if (!combo) {
          throw new ApiError(404, `Không tìm thấy combo ID: ${cleanComboId}`);
        }
        if (!combo.isActive) {
          throw new ApiError(400, `Combo ${combo.name} hiện đang ngừng bán`);
        }
        if (item.quantity > 10) {
          throw new ApiError(400, `Số lượng combo ${combo.name} không hợp lệ (1-10)`);
        }

        const quantity = Number(item.quantity);
        const unitPrice = Number(combo.price);
        const totalPrice = unitPrice * quantity;
        if (!Number.isInteger(quantity) || quantity < 1 || !Number.isFinite(totalPrice) || unitPrice < 0) {
          throw new ApiError(400, `Giá hoặc số lượng combo ${combo.name} không hợp lệ`);
        }
        comboTotal += totalPrice;
        pendingCombos.push({
          combo: combo._id,
          quantity,
          unitPrice,
          price: unitPrice,
          totalPrice,
          fulfillmentStatus: ComboFulfillmentStatus.PENDING_PAYMENT,
        });
      }
    }
  }

  const totalBeforeDiscount = ticketBasePrice + comboTotal;
  let discountedPrice = totalBeforeDiscount;
  let appliedVoucher = null;

  if (request.voucherCode && request.voucherCode.trim()) {
    const discountedTickets = await voucherService.applyVoucher(
      request.voucherCode.trim(),
      ticketBasePrice,
      seats.length
    );
    discountedPrice = discountedTickets + comboTotal;
    appliedVoucher = await Voucher.findOne({ code: request.voucherCode.trim() });
  }

  const now = new Date();
  const paymentDeadline = context.paymentDeadline || new Date(now.getTime() + 15 * 60 * 1000);
  const booking = await createRecord(Booking, {
    customer: customer._id,
    showtime: showtime._id,
    bookingDate: now,
    paymentDeadline,
    ...(context.groupBookingSession ? { groupBookingSession: context.groupBookingSession } : {}),
    basePrice: totalBeforeDiscount,
    discountAmount: totalBeforeDiscount - discountedPrice,
    subtotal: totalBeforeDiscount,
    totalAmount: discountedPrice,
    status: BookingStatus.PENDING,
    voucher: appliedVoucher ? appliedVoucher._id : null,
  });

  if (pendingCombos.length > 0) {
    await BookingCombo.insertMany(
      pendingCombos.map((bc) => ({
        ...bc,
        booking: booking._id,
      })), { session }
    );
  }

  await Ticket.insertMany(
    seats.map((seat) => ({
      booking: booking._id,
      customer: customer._id,
      seat: seat._id,
      showtime: showtime._id,
      status: TicketStatus.PENDING,
    })), { session }
  );
  await syncShowtimeAvailability(showtime._id, session);

  const txnRef = vnPayService.getRandomNumber(8);
  const payment = await createRecord(Payment, {
    amount: discountedPrice,
    transactionCode: txnRef,
    paymentMethod: PaymentMethod.VNPAY,
    status: PaymentStatus.UNPAID,
    booking: booking._id,
    ...(context.participantPayment ? { participantPayment: context.participantPayment } : {}),
  });

  const bookingReturnUrl =
    process.env.VNPAY_RETURN_URL || 'http://localhost:8081/api/bookings/vnpay-return';
  const orderInfo = `Thanh toan ve xem phim Booking ID: ${booking._id.toString()}`;
  const paymentUrl = vnPayService.createPaymentUrl(
    req,
    discountedPrice,
    orderInfo,
    txnRef,
    bookingReturnUrl,
    paymentDeadline
  );
  payment.paymentUrl = paymentUrl;
  await payment.save({ session });

  return {
    bookingId: booking._id.toString(),
    totalAmount: discountedPrice,
    paymentUrl,
  };
};

export const checkout = async (request, req, context = {}) => {
  try {
    if (context.session) return await createCheckout(request, req, context);
    let result;
    await mongoose.connection.transaction(async session => {
      result = await createCheckout(request, req, { ...context, session });
    });
    return result;
  } catch (error) {
    if (error.code === 11000) throw new ApiError(409, 'Ghế vừa được đặt hoặc đang chờ thanh toán. Vui lòng chọn lại.');
    throw error;
  }
};

export const handleVNPayReturn = async (params) => {
  if (!vnPayService.verifyPayment(params)) {
    throw new ApiError(400, 'Chữ ký không hợp lệ');
  }

  const txnRef = params.vnp_TxnRef;
  const responseCode = params.vnp_ResponseCode;

  let bookingId;
  await mongoose.connection.transaction(async session => {
    const payment = await Payment.findOne({ transactionCode: txnRef }).session(session);
    if (!payment) {
      throw new ApiError(404, 'Không tìm thấy giao dịch');
    }

    if (params.vnp_TmnCode !== process.env.VNPAY_TMN_CODE ||
        params.vnp_Amount !== String(Math.round(payment.amount) * 100)) {
      throw new ApiError(409, 'Thông tin giao dịch không khớp với đơn đặt vé.');
    }

    const booking = await Booking.findById(payment.booking).session(session);
    if (!booking) {
      throw new ApiError(404, 'Không tìm thấy đơn đặt vé');
    }

    bookingId = booking._id.toString();
    if ([PaymentStatus.PAID, PaymentStatus.RECONCILE].includes(payment.status)) return;

    if (responseCode === '00' && (!params.vnp_TransactionStatus || params.vnp_TransactionStatus === '00')) {
      // Never reactivate a released seat on a late success. Keep the received
      // payment for reconciliation rather than issuing an overlapping ticket.
      if (booking.status !== BookingStatus.PENDING) {
        payment.status = PaymentStatus.RECONCILE;
        payment.paidAt = new Date();
        await payment.save({ session });
        return;
      }
      payment.status = PaymentStatus.PAID;
      payment.paidAt = new Date();
      await payment.save({ session });

      booking.status = BookingStatus.CONFIRMED;
      await booking.save({ session });

      if (booking.voucher) {
        await Voucher.findByIdAndUpdate(booking.voucher, { $inc: { usedCount: 1 } }, { session });
      }

      await Ticket.updateMany({ booking: booking._id }, { $set: { status: TicketStatus.CONFIRMED } }, { session });
      await BookingCombo.updateMany(
        { booking: booking._id },
        { $set: { fulfillmentStatus: ComboFulfillmentStatus.PAID_NOT_RECEIVED } }, { session }
      );
    } else {
      payment.status = PaymentStatus.FAILED;
      await payment.save({ session });

      if (booking.status !== BookingStatus.EXPIRED) booking.status = BookingStatus.CANCELLED;
      await booking.save({ session });

      await Ticket.updateMany({ booking: booking._id }, { $set: { status: TicketStatus.CANCELLED } }, { session });
      await BookingCombo.updateMany(
        { booking: booking._id },
        { $set: { fulfillmentStatus: ComboFulfillmentStatus.CANCELLED } }, { session }
      );
      if (booking.showtime) {
        await syncShowtimeAvailability(booking.showtime, session);
      }
    }

  });
  return bookingId;
};

export const debugSeatCounts = async () => {
  const counts = await Seat.aggregate([
    { $group: { _id: '$room', count: { $sum: 1 } } },
  ]);
  const totalSeatsInDB = counts.reduce((sum, item) => sum + item.count, 0);
  const seatsPerRoomId = {};
  for (const item of counts) {
    if (item._id) seatsPerRoomId[item._id.toString()] = item.count;
  }
  return { totalSeatsInDB, seatsPerRoomId };
};
