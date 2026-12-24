import crypto from 'crypto';
import GroupBookingSession from '../models/GroupBookingSession.js';
import ParticipantPayment from '../models/ParticipantPayment.js';
import Customer from '../models/Customer.js';
import ProfileCard from '../models/ProfileCard.js';
import Seat from '../models/Seat.js';
import SeatHold from '../models/SeatHold.js';
import Ticket from '../models/Ticket.js';
import Booking from '../models/Booking.js';
import {
  BookingStatus,
  GroupBookingStatus,
  GroupMemberStatus,
  SeatStatus,
  TicketStatus,
} from '../constants/enums.js';
import * as realtimePublisher from './cineMeetRealtime.service.js';
import * as vnPayService from './vnpay.service.js';
import ApiError from '../utils/apiError.util.js';

const GROUP_EXPIRATION_HOURS = 2;
const SEAT_HOLD_MINUTES = 10;

const seatLabel = (seat) => `${seat.rowLabel}${seat.columnNumber}`;

const findCustomer = async (email) => {
  const customer = await Customer.findOne({ email });
  if (!customer) throw new ApiError(404, 'Không tìm thấy thành viên');
  return customer;
};

const findAccessible = async (groupId, customer) => {
  const group = await GroupBookingSession.findById(groupId).populate({
    path: 'showtime',
    populate: [{ path: 'movie' }, { path: 'cinema' }, { path: 'room' }],
  });
  if (!group) throw new ApiError(403, 'Bạn không thuộc nhóm này');

  const isParticipant =
    Array.isArray(group.participants) &&
    group.participants.some((p) => p.toString() === customer._id.toString());

  if (!isParticipant) throw new ApiError(403, 'Bạn không thuộc nhóm này');
  return group;
};

const toResponse = async (group) => {
  const populatedGroup = await GroupBookingSession.findById(group._id).populate({
    path: 'showtime',
    populate: [{ path: 'movie' }, { path: 'cinema' }, { path: 'room' }],
  });
  const members = await ParticipantPayment.find({ groupBookingSession: group._id })
    .populate('customer')
    .populate('seat');

  const memberItems = [];
  for (const m of members) {
    const profile = m.customer
      ? await ProfileCard.findOne({ ownerCustomer: m.customer._id })
      : null;
    memberItems.push({
      customerId: m.customer?._id ? m.customer._id.toString() : null,
      displayName: profile?.displayName || m.customer?.fullName || '',
      avatarUrl: profile?.avatarUrl || m.customer?.avatarUrl || null,
      seatId: m.seat?._id ? m.seat._id.toString() : null,
      seatLabel: m.seat ? seatLabel(m.seat) : null,
      status: m.status,
      amount: m.amount,
    });
  }

  const st = populatedGroup.showtime;
  return {
    id: populatedGroup._id.toString(),
    matchId: populatedGroup.match ? populatedGroup.match.toString() : null,
    invitationId: populatedGroup.invitation ? populatedGroup.invitation.toString() : null,
    status: populatedGroup.status,
    createdAt: populatedGroup.createdAt,
    expiresAt: populatedGroup.expiresAt,
    showtimeId: st?._id ? st._id.toString() : null,
    movieId: st?.movie?._id ? st.movie._id.toString() : null,
    movieTitle: st?.movie?.title || null,
    moviePosterUrl: st?.movie?.images || null,
    cinemaName: st?.cinema?.name || null,
    roomName: st?.room?.name || null,
    startTime: st?.startTime || null,
    members: memberItems,
  };
};

const expireIfNeeded = async (group) => {
  if (
    (group.status === GroupBookingStatus.WAITING ||
      group.status === GroupBookingStatus.PROCESSING) &&
    group.expiresAt &&
    group.expiresAt < new Date()
  ) {
    group.status = GroupBookingStatus.EXPIRED;
    const members = await ParticipantPayment.find({ groupBookingSession: group._id });
    for (const member of members) {
      if (member.status !== GroupMemberStatus.PAID && member.seatHold) {
        const holdId = member.seatHold;
        member.seatHold = null;
        member.seat = null;
        await member.save();
        await SeatHold.findByIdAndDelete(holdId);
      }
    }
    await group.save();
    realtimePublisher.publishGroup(group._id.toString(), 'GROUP_UPDATED', await toResponse(group));
  }
};

const requireActiveGroup = async (groupId, customer) => {
  const group = await findAccessible(groupId, customer);
  await expireIfNeeded(group);
  if (
    group.status === GroupBookingStatus.EXPIRED ||
    group.status === GroupBookingStatus.CANCELLED ||
    group.status === GroupBookingStatus.COMPLETED
  ) {
    throw new ApiError(409, 'Nhóm không còn nhận thao tác đặt vé');
  }
  return group;
};

export const createFromInvitation = async (invitation, match) => {
  if (await GroupBookingSession.exists({ invitation: invitation._id })) {
    throw new ApiError(409, 'Lời mời này đã tạo nhóm xem phim');
  }

  const standardExp = new Date(Date.now() + GROUP_EXPIRATION_HOURS * 60 * 60 * 1000);
  const startTime = invitation.showtime.startTime;
  const expiresAt = startTime < standardExp ? startTime : standardExp;

  const group = await GroupBookingSession.create({
    conversationId: match.conversationId,
    match: match._id,
    invitation: invitation._id,
    showtime: invitation.showtime._id || invitation.showtime,
    participants: [match.customerA, match.customerB],
    createdAt: new Date(),
    expiresAt,
    status: GroupBookingStatus.WAITING,
  });

  await ParticipantPayment.insertMany(
    [match.customerA, match.customerB].map((custId) => ({
      customer: custId,
      groupBookingSession: group._id,
      amount: invitation.showtime.basePrice,
      status: GroupMemberStatus.UNPAID,
    }))
  );

  const response = await toResponse(group);
  realtimePublisher.publishMatch(match._id.toString(), 'GROUP_CREATED', response);
  realtimePublisher.publishGroup(group._id.toString(), 'GROUP_UPDATED', response);
  return group;
};

export const getMyGroups = async (email) => {
  const customer = await findCustomer(email);
  const groups = await GroupBookingSession.find({ participants: customer._id }).sort({
    createdAt: -1,
  });
  return Promise.all(groups.map(toResponse));
};

export const getGroupForMatch = async (email, matchId) => {
  const customer = await findCustomer(email);
  const group = await GroupBookingSession.findOne({
    match: matchId,
    participants: customer._id,
  }).sort({ createdAt: -1 });

  if (!group) return null;
  await expireIfNeeded(group);
  return toResponse(group);
};

export const getGroup = async (email, groupId) => {
  const customer = await findCustomer(email);
  const group = await findAccessible(groupId, customer);
  await expireIfNeeded(group);
  return toResponse(group);
};

export const selectSeat = async (email, groupId, seatId) => {
  const customer = await findCustomer(email);
  const group = await requireActiveGroup(groupId, customer);
  const member = await ParticipantPayment.findOne({
    groupBookingSession: group._id,
    customer: customer._id,
  });
  if (!member) throw new ApiError(404, 'Không tìm thấy trạng thái thành viên');
  if (member.status === GroupMemberStatus.PAID) {
    throw new ApiError(409, 'Vé đã thanh toán nên không thể đổi ghế');
  }

  const seat = await Seat.findById(seatId);
  if (!seat) throw new ApiError(404, 'Không tìm thấy ghế');

  const showtime = group.showtime;
  if (!seat.room || !showtime.room || seat.room.toString() !== showtime.room._id.toString()) {
    throw new ApiError(400, 'Ghế không thuộc phòng chiếu của nhóm');
  }
  if (seat.status === SeatStatus.UNAVAILABLE) {
    throw new ApiError(409, 'Ghế không khả dụng');
  }

  const now = new Date();
  const activeHold = await SeatHold.findOne({
    seat: seatId,
    showtime: showtime._id,
    expiresAt: { $gt: now },
  });
  if (activeHold && activeHold.customer.toString() !== customer._id.toString()) {
    throw new ApiError(409, 'Ghế đang được người khác giữ');
  }

  const isBooked = await Ticket.exists({
    seat: seatId,
    showtime: showtime._id,
    status: { $ne: TicketStatus.CANCELLED },
  });
  if (isBooked) {
    throw new ApiError(409, 'Ghế đã được đặt');
  }

  if (
    member.seatHold &&
    (!activeHold || member.seatHold.toString() !== activeHold._id.toString())
  ) {
    const prevHoldId = member.seatHold;
    member.seatHold = null;
    member.seat = null;
    await member.save();
    await SeatHold.findByIdAndDelete(prevHoldId);
  }

  let hold = activeHold;
  if (!hold) {
    hold = new SeatHold({
      seat: seat._id,
      customer: customer._id,
      showtime: showtime._id,
      groupBookingSession: group._id,
      holdTime: now,
    });
  }
  hold.expiresAt = new Date(now.getTime() + SEAT_HOLD_MINUTES * 60 * 1000);
  await hold.save();

  member.seat = seat._id;
  member.seatHold = hold._id;
  member.amount = showtime.basePrice;
  await member.save();

  group.status = GroupBookingStatus.PROCESSING;
  await group.save();

  const response = await toResponse(group);
  realtimePublisher.publishGroup(group._id.toString(), 'GROUP_UPDATED', response);
  return response;
};

const createBookingAndTicket = async (group, member) => {
  const now = new Date();
  const booking = await Booking.create({
    customer: member.customer,
    showtime: group.showtime._id,
    groupBookingSession: group._id,
    bookingDate: now,
    paymentDeadline: now,
    basePrice: group.showtime.basePrice,
    subtotal: group.showtime.basePrice,
    totalAmount: group.showtime.basePrice,
    discountAmount: 0,
    status: BookingStatus.CONFIRMED,
  });

  await Ticket.create({
    booking: booking._id,
    customer: member.customer,
    showtime: group.showtime._id,
    seat: member.seat,
    issuedAt: now,
    status: TicketStatus.ISSUED,
    ticketCode: `CM-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
    confirmationCode: crypto.randomUUID().slice(0, 6).toUpperCase(),
    qrCode: crypto.randomUUID(),
  });
};

export const updatePaymentStatus = async (email, groupId, status) => {
  const customer = await findCustomer(email);
  const group = await requireActiveGroup(groupId, customer);
  const member = await ParticipantPayment.findOne({
    groupBookingSession: group._id,
    customer: customer._id,
  });
  if (!member) throw new ApiError(404, 'Không tìm thấy trạng thái thành viên');

  if (
    status !== GroupMemberStatus.PAID &&
    status !== GroupMemberStatus.FAILED &&
    status !== GroupMemberStatus.CANCELLED
  ) {
    throw new ApiError(400, 'Trạng thái thanh toán không hợp lệ');
  }
  if (member.status === GroupMemberStatus.PAID) {
    throw new ApiError(409, 'Thành viên đã thanh toán');
  }

  if (status === GroupMemberStatus.PAID) {
    if (!member.seat || !member.seatHold) {
      throw new ApiError(409, 'Ghế chưa được chọn hoặc bị lỗi dữ liệu');
    }
    const alreadyBooked = await Ticket.exists({
      seat: member.seat,
      showtime: group.showtime._id,
      status: { $ne: TicketStatus.CANCELLED },
    });
    if (alreadyBooked) {
      throw new ApiError(409, 'Ghế đã được đặt');
    }
    await createBookingAndTicket(group, member);
  }

  member.status = status;
  await member.save();

  const members = await ParticipantPayment.find({ groupBookingSession: group._id });
  if (members.length === 2 && members.every((m) => m.status === GroupMemberStatus.PAID)) {
    group.status = GroupBookingStatus.COMPLETED;
  } else if (members.some((m) => m.status === GroupMemberStatus.CANCELLED)) {
    group.status = GroupBookingStatus.CANCELLED;
  } else {
    group.status = GroupBookingStatus.PROCESSING;
  }
  await group.save();

  const response = await toResponse(group);
  realtimePublisher.publishGroup(group._id.toString(), 'GROUP_UPDATED', response);
  return response;
};

export const createVNPayUrl = async (email, groupId, req) => {
  const customer = await findCustomer(email);
  const group = await requireActiveGroup(groupId, customer);
  const member = await ParticipantPayment.findOne({
    groupBookingSession: group._id,
    customer: customer._id,
  });

  if (member.status === GroupMemberStatus.PAID) {
    throw new ApiError(409, 'Đã thanh toán rồi');
  }
  if (!member.seat) {
    throw new ApiError(400, 'Chưa chọn ghế');
  }

  const txnRef = `CM_${groupId}_${customer._id.toString()}_${Date.now()}`;
  const orderInfo = `Thanh toan ve nhom CineMeet ${groupId}`;
  const returnUrl =
    process.env.VNPAY_CINEMEET_RETURN_URL ||
    'http://localhost:8081/api/cinemeet/group-bookings/vnpay-return';

  return vnPayService.createPaymentUrl(req, member.amount, orderInfo, txnRef, returnUrl);
};

export const handleVNPayReturn = async (params) => {
  if (!vnPayService.verifyPayment(params)) {
    throw new ApiError(400, 'Chữ ký VNPay không hợp lệ');
  }
  const txnRef = params.vnp_TxnRef;
  const responseCode = params.vnp_ResponseCode;

  if (txnRef && txnRef.startsWith('CM_')) {
    const parts = txnRef.split('_');
    if (parts.length >= 3) {
      const groupId = parts[1];
      const customerId = parts[2];
      const customer = await Customer.findById(customerId);
      if (customer) {
        const status =
          responseCode === '00' ? GroupMemberStatus.PAID : GroupMemberStatus.FAILED;
        try {
          await updatePaymentStatus(customer.email, groupId, status);
        } catch {
          // Bỏ qua lỗi nếu đã thanh toán rồi hoặc hết hạn
        }
      }
    }
  }
};

export const cancelGroup = async (email, groupId) => {
  const customer = await findCustomer(email);
  const group = await findAccessible(groupId, customer);
  if (group.status === GroupBookingStatus.COMPLETED) {
    throw new ApiError(409, 'Nhóm đã hoàn tất không thể hủy');
  }

  group.status = GroupBookingStatus.CANCELLED;
  const members = await ParticipantPayment.find({ groupBookingSession: group._id });
  for (const member of members) {
    if (member.status !== GroupMemberStatus.PAID) {
      member.status = GroupMemberStatus.CANCELLED;
      const holdId = member.seatHold;
      member.seatHold = null;
      member.seat = null;
      await member.save();
      if (holdId) await SeatHold.findByIdAndDelete(holdId);
    }
  }
  await group.save();

  const response = await toResponse(group);
  realtimePublisher.publishGroup(group._id.toString(), 'GROUP_UPDATED', response);
  return response;
};

export const getGroupSeats = async (email, groupId) => {
  const customer = await findCustomer(email);
  const group = await findAccessible(groupId, customer);
  const showtime = group.showtime;

  if (!showtime?.room) {
    return { availableSeats: [] };
  }

  const [bookedTickets, activeHolds, roomSeats] = await Promise.all([
    Ticket.find({ showtime: showtime._id, status: { $ne: TicketStatus.CANCELLED } }),
    SeatHold.find({ showtime: showtime._id, expiresAt: { $gt: new Date() } }),
    Seat.find({ room: showtime.room._id }).sort({ rowLabel: 1, columnNumber: 1 }),
  ]);

  const bookedSet = new Set(bookedTickets.map((t) => t.seat.toString()));
  const heldSet = new Set(activeHolds.map((h) => h.seat.toString()));

  const availableSeats = roomSeats.map((seat) => {
    const idStr = seat._id.toString();
    const available =
      seat.status !== SeatStatus.UNAVAILABLE && !bookedSet.has(idStr) && !heldSet.has(idStr);
    return {
      id: idStr,
      label: seatLabel(seat),
      seatType: seat.seatType || null,
      available,
    };
  });

  return { availableSeats };
};