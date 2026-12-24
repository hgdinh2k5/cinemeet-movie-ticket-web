import mongoose from 'mongoose';
import Booking from '../models/Booking.js';
import BookingCombo from '../models/BookingCombo.js';
import Ticket from '../models/Ticket.js';
import User from '../models/User.js';
import { BookingStatus, ComboFulfillmentStatus, Role } from '../constants/enums.js';
import ApiError from '../utils/apiError.util.js';

const getStaffUser = async (email) => {
  if (!email) return null;
  const user = await User.findOne({ email }).populate('workingCinema');
  if (user && (user.role === Role.STAFF || user.role === Role.ADMIN)) {
    return user;
  }
  return null;
};

const findBookingByCodeOrTicket = async (input) => {
  if (!input || !String(input).trim()) return null;
  const clean = String(input).trim();

  // 1. Thử tìm theo ObjectId (hỗ trợ cả prefix BK-...)
  const idPart = clean.replace(/^BK-?/i, '');
  if (mongoose.Types.ObjectId.isValid(idPart)) {
    const byId = await Booking.findById(idPart);
    if (byId) return byId;
  }

  // 2. Tìm theo ticketCode
  const byTicketCode = await Ticket.findOne({ ticketCode: clean });
  if (byTicketCode?.booking) {
    return Booking.findById(byTicketCode.booking);
  }

  // 3. Tìm theo confirmationCode
  const byConfirmCode = await Ticket.findOne({ confirmationCode: clean });
  if (byConfirmCode?.booking) {
    return Booking.findById(byConfirmCode.booking);
  }

  return null;
};

const mapToBookingComboResponse = (bc) => ({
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
});

export const searchComboOrder = async (bookingCode, currentUserEmail) => {
  const staff = await getStaffUser(currentUserEmail);
  const foundBooking = await findBookingByCodeOrTicket(bookingCode);

  if (!foundBooking) {
    throw new ApiError(404, `Không tìm thấy booking với mã: ${bookingCode}`);
  }

  const booking = await Booking.findById(foundBooking._id)
    .populate('customer')
    .populate({
      path: 'showtime',
      populate: [{ path: 'movie' }, { path: 'cinema' }, { path: 'room' }],
    });

  if (staff?.workingCinema && booking.showtime?.cinema) {
    const cinemaId = booking.showtime.cinema._id.toString();
    if (cinemaId !== staff.workingCinema._id.toString()) {
      throw new ApiError(
        403,
        `Nhân viên chỉ có quyền tra cứu booking thuộc rạp: ${staff.workingCinema.name}`
      );
    }
  }

  const [tickets, bookingCombos] = await Promise.all([
    Ticket.find({ booking: booking._id }).populate('seat'),
    BookingCombo.find({ booking: booking._id })
      .populate('combo')
      .populate('receivedByStaff'),
  ]);

  const seatLabels = tickets
    .map((t) => (t.seat ? `${t.seat.rowLabel}${t.seat.columnNumber}` : ''))
    .filter(Boolean)
    .sort();

  return {
    bookingId: booking._id.toString(),
    bookingStatus: booking.status || 'UNKNOWN',
    customerName: booking.customer?.fullName || 'Khách lẻ',
    customerPhone: booking.customer?.phoneNumber || 'N/A',
    customerEmail: booking.customer?.email || 'N/A',
    movieTitle: booking.showtime?.movie?.title || 'N/A',
    cinemaName: booking.showtime?.cinema?.name || 'N/A',
    roomName: booking.showtime?.room?.name || 'N/A',
    showtimeStart: booking.showtime?.startTime || null,
    seatLabels,
    combos: bookingCombos.map(mapToBookingComboResponse),
  };
};

export const confirmComboReceived = async (bookingComboId, currentUserEmail) => {
  const staff = await getStaffUser(currentUserEmail);
  if (!staff) {
    throw new ApiError(403, 'Chỉ Staff đăng nhập mới được xác nhận.');
  }

  const bookingCombo = await BookingCombo.findById(bookingComboId).populate('receivedByStaff');
  if (!bookingCombo) {
    throw new ApiError(404, `Không tìm thấy đơn combo với ID: ${bookingComboId}`);
  }

  const booking = await Booking.findById(bookingCombo.booking).populate({
    path: 'showtime',
    populate: { path: 'cinema' },
  });

  if (staff.workingCinema && booking?.showtime?.cinema) {
    const cinemaId = booking.showtime.cinema._id.toString();
    if (cinemaId !== staff.workingCinema._id.toString()) {
      throw new ApiError(403, 'Nhân viên không có quyền xác nhận combo thuộc rạp khác.');
    }
  }

  if (
    booking.status === BookingStatus.CANCELLED ||
    bookingCombo.fulfillmentStatus === ComboFulfillmentStatus.CANCELLED
  ) {
    throw new ApiError(400, 'Booking hoặc combo đã bị HỦY (CANCELLED), không thể xác nhận giao.');
  }

  if (
    booking.status !== BookingStatus.CONFIRMED ||
    bookingCombo.fulfillmentStatus === ComboFulfillmentStatus.UNPAID
  ) {
    throw new ApiError(400, 'Booking hoặc combo chưa được thanh toán.');
  }

  if (bookingCombo.fulfillmentStatus === ComboFulfillmentStatus.RECEIVED) {
    const staffName = bookingCombo.receivedByStaff?.fullName || 'khác';
    throw new ApiError(
      400,
      `Combo đã được xác nhận nhận hàng trước đó vào lúc ${bookingCombo.receivedAt} bởi nhân viên ${staffName}`
    );
  }

  if (bookingCombo.fulfillmentStatus !== ComboFulfillmentStatus.PAID_NOT_RECEIVED) {
    throw new ApiError(
      400,
      'Combo phải ở trạng thái PAID_NOT_RECEIVED mới được chuyển sang RECEIVED.'
    );
  }

  bookingCombo.fulfillmentStatus = ComboFulfillmentStatus.RECEIVED;
  bookingCombo.receivedAt = new Date();
  bookingCombo.receivedByStaff = staff._id;
  await bookingCombo.save();

  const updated = await BookingCombo.findById(bookingComboId)
    .populate('combo')
    .populate('receivedByStaff');

  return mapToBookingComboResponse(updated);
};