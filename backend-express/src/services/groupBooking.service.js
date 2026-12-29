import crypto from 'crypto';
import mongoose from 'mongoose';
import GroupBookingSession from '../models/GroupBookingSession.js';
import ParticipantPayment from '../models/ParticipantPayment.js';
import Customer from '../models/Customer.js';
import ProfileCard from '../models/ProfileCard.js';
import Seat from '../models/Seat.js';
import SeatHold from '../models/SeatHold.js';
import CineMeetSeatLock from '../models/CineMeetSeatLock.js';
import CineMeetPaymentAttempt from '../models/CineMeetPaymentAttempt.js';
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

const releaseSeatLock = async (showtimeId, seatId, customerId) => {
  if (seatId) await CineMeetSeatLock.deleteOne({ showtime: showtimeId, seat: seatId, customer: customerId, paid: false });
};

const seatLabel = (seat) => `${seat.rowLabel}${seat.columnNumber}`;

const adjacentSeats = (left, right) => Boolean(left && right &&
  left.room?.toString() === right.room?.toString() && left.rowLabel === right.rowLabel &&
  Math.abs(left.columnNumber - right.columnNumber) === 1);

// All changes to a pair share a write on the group document. Concurrent
// selections/payment requests therefore retry against the latest partner seat.
const lockSeatSelection = async (groupId, customer, session) => {
  const group = await GroupBookingSession.findOneAndUpdate({
    _id: groupId, participants: customer._id,
    status: { $in: [GroupBookingStatus.WAITING, GroupBookingStatus.PROCESSING] },
    $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
  }, { $inc: { seatSelectionVersion: 1 } }, { returnDocument: 'after', session })
    .populate({ path: 'showtime', populate: { path: 'room' } });
  if (!group) throw new ApiError(409, 'Nhóm không còn nhận thao tác đặt vé');
  if (!group.showtime?.room || group.showtime.startTime <= new Date()) {
    throw new ApiError(409, 'Suất chiếu không còn nhận đặt vé');
  }
  return group;
};

const hasLiveSeat = (member, now = new Date()) => Boolean(member?.seat &&
  (member.status === GroupMemberStatus.PAID || (member.seatHold?.expiresAt > now &&
    member.seatHold.seat?.toString() === member.seat._id?.toString() &&
    member.seatHold.customer?.toString() === (member.customer?._id ?? member.customer)?.toString() &&
    member.seatHold.groupBookingSession?.toString() === member.groupBookingSession?.toString())));

const selectionMembers = async (groupId, session) => {
  const members = await ParticipantPayment.find({ groupBookingSession: groupId }).session(session);
  // Populate sequentially: operations on a transaction session cannot run in parallel.
  for (const member of members) {
    await member.populate({ path: 'seat', options: { session } });
    await member.populate({ path: 'seatHold', options: { session } });
  }
  return members;
};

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

const serializeGroup = (populatedGroup, members, profileByOwner, paymentPending = false) => {
  const memberItems = members.map((m) => {
    const profile = profileByOwner.get(m.customer?._id?.toString());
    return {
      customerId: m.customer?._id ? m.customer._id.toString() : null,
      displayName: profile?.displayName || m.customer?.fullName || '',
      avatarUrl: profile?.avatarUrl || m.customer?.avatarUrl || null,
      seatId: hasLiveSeat(m) ? m.seat._id.toString() : null,
      seatLabel: hasLiveSeat(m) ? seatLabel(m.seat) : null,
      seatHoldExpiresAt: hasLiveSeat(m) && m.status !== GroupMemberStatus.PAID ? m.seatHold.expiresAt : null,
      status: m.status,
      amount: m.amount,
    };
  });

  const st = populatedGroup.showtime;
  return {
    id: populatedGroup._id.toString(),
    matchId: populatedGroup.match ? populatedGroup.match.toString() : null,
    invitationId: populatedGroup.invitation ? populatedGroup.invitation.toString() : null,
    status: populatedGroup.status,
    seatSelectionVersion: populatedGroup.seatSelectionVersion ?? 0,
    createdAt: populatedGroup.createdAt,
    expiresAt: populatedGroup.expiresAt,
    showtimeId: st?._id ? st._id.toString() : null,
    movieId: st?.movie?._id ? st.movie._id.toString() : null,
    movieTitle: st?.movie?.title || null,
    moviePosterUrl: st?.movie?.images || null,
    cinemaName: st?.cinema?.name || null,
    roomName: st?.room?.name || null,
    startTime: st?.startTime || null,
    seatsAdjacent: members.length === 2 && members.every((m) => hasLiveSeat(m)) &&
      adjacentSeats(members[0].seat, members[1].seat),
    seatSelectionLocked: paymentPending,
    members: memberItems,
  };
};

const toResponse = async (group) => {
  const populatedGroup = await GroupBookingSession.findById(group._id).populate({
    path: 'showtime', populate: [{ path: 'movie' }, { path: 'cinema' }, { path: 'room' }],
  });
  const members = await ParticipantPayment.find({ groupBookingSession: group._id })
    .populate('customer').populate('seat').populate('seatHold');
  const profiles = await ProfileCard.find({ ownerCustomer: {
    $in: members.map((member) => member.customer?._id).filter(Boolean),
  } });
  const profileByOwner = new Map(profiles.map((profile) => [profile.ownerCustomer.toString(), profile]));
  const paymentPending = await CineMeetPaymentAttempt.exists({ groupBookingSession: group._id,
    status: 'PENDING', expiresAt: { $gt: new Date() } });
  return serializeGroup(populatedGroup, members, profileByOwner, Boolean(paymentPending));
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
        const seatId = member.seat;
        member.seatHold = null;
        member.seat = null;
        await member.save();
        await SeatHold.findByIdAndDelete(holdId);
        await releaseSeatLock(group.showtime._id || group.showtime, seatId, member.customer);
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

export const createFromInvitation = async (invitation, match, session = null) => {
  const existing = GroupBookingSession.exists({ invitation: invitation._id });
  if (await (session ? existing.session(session) : existing)) {
    throw new ApiError(409, 'Lời mời này đã tạo nhóm xem phim');
  }

  const standardExp = new Date(Date.now() + GROUP_EXPIRATION_HOURS * 60 * 60 * 1000);
  const startTime = invitation.showtime.startTime;
  const expiresAt = startTime < standardExp ? startTime : standardExp;

  const groupData = {
    conversationId: match.conversationId,
    match: match._id,
    invitation: invitation._id,
    showtime: invitation.showtime._id || invitation.showtime,
    participants: [match.customerA, match.customerB],
    createdAt: new Date(),
    expiresAt,
    status: GroupBookingStatus.WAITING,
  };
  const group = session
    ? (await GroupBookingSession.create([groupData], { session }))[0]
    : await GroupBookingSession.create(groupData);

  await ParticipantPayment.insertMany(
    [match.customerA, match.customerB].map((custId) => ({
      customer: custId,
      groupBookingSession: group._id,
      amount: invitation.showtime.basePrice,
      status: GroupMemberStatus.UNPAID,
    })), session ? { session } : {}
  );

  if (session) return group;
  const response = await toResponse(group);
  realtimePublisher.publishMatch(match._id.toString(), 'GROUP_CREATED', response);
  realtimePublisher.publishGroup(group._id.toString(), 'GROUP_UPDATED', response);
  return group;
};

export const getMyGroups = async (email) => {
  const customer = await findCustomer(email);
  const groups = await GroupBookingSession.find({ participants: customer._id })
    .populate({ path: 'showtime', populate: [{ path: 'movie' }, { path: 'cinema' }, { path: 'room' }] })
    .sort({ createdAt: -1 });
  if (groups.length === 0) return [];
  const groupIds = groups.map((group) => group._id);
  const members = await ParticipantPayment.find({ groupBookingSession: { $in: groupIds } })
    .populate('customer').populate('seat').populate('seatHold');
  const profiles = await ProfileCard.find({ ownerCustomer: {
    $in: members.map((member) => member.customer?._id).filter(Boolean),
  } });
  const profileByOwner = new Map(profiles.map((profile) => [profile.ownerCustomer.toString(), profile]));
  const membersByGroup = new Map();
  for (const member of members) {
    const id = member.groupBookingSession.toString();
    if (!membersByGroup.has(id)) membersByGroup.set(id, []);
    membersByGroup.get(id).push(member);
  }
  return groups.map((group) => serializeGroup(group, membersByGroup.get(group._id.toString()) || [], profileByOwner));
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
  await requireActiveGroup(groupId, customer);
  await CineMeetSeatLock.init();
  try {
    await mongoose.connection.transaction(async (session) => {
      const group = await lockSeatSelection(groupId, customer, session);
      const members = await selectionMembers(group._id, session);
      if (members.length !== 2) throw new ApiError(409, 'Nhóm xem phim cần đúng hai thành viên');
      const member = members.find((m) => m.customer.toString() === customer._id.toString());
      const companion = members.find((m) => m.customer.toString() !== customer._id.toString());
      if (!member) throw new ApiError(403, 'Bạn không thuộc nhóm này');
      if (member.status === GroupMemberStatus.PAID) throw new ApiError(409, 'Vé đã thanh toán nên không thể đổi ghế');
      const now = new Date();
      if (await CineMeetPaymentAttempt.exists({ groupBookingSession: group._id,
        status: 'PENDING', expiresAt: { $gt: now } }).session(session)) {
        throw new ApiError(409, 'Một thành viên đang thanh toán. Hai bạn có thể đổi ghế sau khi giao dịch kết thúc.');
      }
      const seat = await Seat.findById(seatId).session(session);
      if (!seat || seat.room?.toString() !== group.showtime.room._id.toString()) {
        throw new ApiError(400, 'Ghế không thuộc phòng chiếu của nhóm');
      }
      if (seat.status === SeatStatus.UNAVAILABLE) throw new ApiError(409, 'Ghế không khả dụng');
      const companionSeat = hasLiveSeat(companion, now) ? companion.seat : null;
      if (companionSeat && !adjacentSeats(seat, companionSeat)) {
        throw new ApiError(409, `Người đi cùng đang chọn ghế ${seatLabel(companionSeat)}. Vui lòng chọn ghế ngay bên cạnh, cùng hàng và không qua lối đi.`);
      }
      const tickets = await Ticket.find({ showtime: group.showtime._id,
        status: { $ne: TicketStatus.CANCELLED } }).session(session);
      const holds = await SeatHold.find({ showtime: group.showtime._id, expiresAt: { $gt: now } }).session(session);
      const locks = await CineMeetSeatLock.find({ showtime: group.showtime._id,
        $or: [{ paid: true }, { expiresAt: { $gt: now } }] }).session(session);
      const booked = new Set(tickets.map((ticket) => ticket.seat.toString()));
      const blocked = new Set([...holds, ...locks].filter((hold) =>
        hold.customer?.toString() !== customer._id.toString() ||
        hold.groupBookingSession?.toString() !== group._id.toString()).map((hold) => hold.seat.toString()));
      if (booked.has(seat._id.toString()) || blocked.has(seat._id.toString())) throw new ApiError(409, 'Ghế đã được đặt hoặc đang được người khác giữ');
      if (!companionSeat) {
        const neighbors = await Seat.find({ room: seat.room, rowLabel: seat.rowLabel,
          columnNumber: { $in: [seat.columnNumber - 1, seat.columnNumber + 1] },
          status: { $ne: SeatStatus.UNAVAILABLE } }).session(session);
        if (!neighbors.some((neighbor) => !booked.has(neighbor._id.toString()) && !blocked.has(neighbor._id.toString()))) {
          throw new ApiError(409, 'Ghế này không còn ghế trống liền bên cạnh. Hãy chọn một cặp ghế khác.');
        }
      }
      const expiresAt = new Date(Math.min(now.getTime() + SEAT_HOLD_MINUTES * 60000,
        group.expiresAt?.getTime() ?? Infinity));
      await CineMeetSeatLock.findOneAndUpdate({ seat: seat._id, showtime: group.showtime._id, paid: false,
        $or: [{ expiresAt: { $lte: now } }, { customer: customer._id, groupBookingSession: group._id }] },
      { $set: { customer: customer._id, groupBookingSession: group._id, expiresAt, paid: false } },
      { upsert: true, returnDocument: 'after', session });
      const oldSeatId = member.seat?._id;
      const oldHoldId = member.seatHold?._id;
      const hold = await SeatHold.findOneAndUpdate({ seat: seat._id, showtime: group.showtime._id,
        customer: customer._id, groupBookingSession: group._id },
      { $set: { holdTime: now, expiresAt } }, { upsert: true, returnDocument: 'after', session });
      member.seat = seat._id;
      member.seatHold = hold._id;
      member.status = GroupMemberStatus.UNPAID;
      member.amount = group.showtime.basePrice;
      await member.save({ session });
      if (oldHoldId && oldHoldId.toString() !== hold._id.toString()) {
        await SeatHold.deleteOne({ _id: oldHoldId, customer: customer._id, groupBookingSession: group._id }).session(session);
        await CineMeetSeatLock.deleteOne({ seat: oldSeatId, showtime: group.showtime._id,
          customer: customer._id, groupBookingSession: group._id, paid: false }).session(session);
      }
      group.status = GroupBookingStatus.PROCESSING;
      await group.save({ session });
    });
  } catch (error) {
    if (error.code === 11000) throw new ApiError(409, 'Ghế vừa được người khác chọn. Vui lòng chọn lại.');
    throw error;
  }
  const response = await toResponse({ _id: groupId });
  realtimePublisher.publishGroup(groupId, 'GROUP_UPDATED', response);
  return response;
};

export const resetSeats = async (email, groupId) => {
  const customer = await findCustomer(email);
  await requireActiveGroup(groupId, customer);
  await mongoose.connection.transaction(async (session) => {
    const group = await lockSeatSelection(groupId, customer, session);
    const members = await ParticipantPayment.find({ groupBookingSession: group._id }).session(session);
    if (members.some((member) => member.status === GroupMemberStatus.PAID) ||
        await CineMeetPaymentAttempt.exists({ groupBookingSession: group._id,
          status: 'PENDING', expiresAt: { $gt: new Date() } }).session(session)) {
      throw new ApiError(409, 'Không thể chọn lại cặp ghế khi đã thanh toán hoặc đang có giao dịch chờ xác nhận.');
    }
    await SeatHold.deleteMany({ groupBookingSession: group._id,
      _id: { $in: members.map((member) => member.seatHold).filter(Boolean) } }).session(session);
    await CineMeetSeatLock.deleteMany({ groupBookingSession: group._id, paid: false }).session(session);
    for (const member of members) {
      member.seat = null;
      member.seatHold = null;
      member.status = GroupMemberStatus.UNPAID;
      await member.save({ session });
    }
    group.status = GroupBookingStatus.WAITING;
    await group.save({ session });
  });
  const response = await toResponse({ _id: groupId });
  realtimePublisher.publishGroup(groupId, 'GROUP_UPDATED', response);
  return response;
};

const createBookingAndTicket = async (group, member, session) => {
  const now = new Date();
  const [booking] = await Booking.create([{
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
  }], { session });

  await Ticket.create([{
    booking: booking._id,
    customer: member.customer,
    showtime: group.showtime._id,
    seat: member.seat,
    issuedAt: now,
    status: TicketStatus.ISSUED,
    ticketCode: `CM-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
    confirmationCode: crypto.randomUUID().slice(0, 6).toUpperCase(),
    qrCode: crypto.randomUUID(),
  }], { session });
};

export const createVNPayUrl = async (email, groupId, req) => {
  const customer = await findCustomer(email);
  await requireActiveGroup(groupId, customer);
  await CineMeetPaymentAttempt.init();
  let paymentUrl;
  await mongoose.connection.transaction(async (session) => {
    const group = await lockSeatSelection(groupId, customer, session);
    const members = await selectionMembers(group._id, session);
    const member = members.find((m) => m.customer.toString() === customer._id.toString());
    if (!member) throw new ApiError(403, 'Bạn không thuộc nhóm này');
    if (member.status === GroupMemberStatus.PAID) throw new ApiError(409, 'Đã thanh toán rồi');
    if (members.length !== 2 || !members.every((m) => hasLiveSeat(m) &&
        m.seat.room?.toString() === group.showtime.room._id.toString() &&
        (m.status === GroupMemberStatus.PAID || m.seatHold.showtime?.toString() === group.showtime._id.toString())) ||
        !adjacentSeats(members[0].seat, members[1].seat)) {
      throw new ApiError(409, 'Cả hai cần chọn và giữ hai ghế liền nhau trước khi thanh toán.');
    }
    const now = new Date();
    for (const person of members) {
      const paid = person.status === GroupMemberStatus.PAID;
      if (!paid && person.seatHold.expiresAt.getTime() - now.getTime() < 30000) {
        throw new ApiError(409, 'Thời gian giữ ghế sắp hết. Hai bạn vui lòng chọn lại ghế.');
      }
      if (!await CineMeetSeatLock.exists({ showtime: group.showtime._id, seat: person.seat._id,
        customer: person.customer, groupBookingSession: group._id,
        ...(paid ? { paid: true } : { paid: false, expiresAt: { $gt: now } }) }).session(session)) {
        throw new ApiError(409, 'Một trong hai ghế không còn được giữ. Vui lòng chọn lại.');
      }
    }
    if (await CineMeetPaymentAttempt.exists({ participantPayment: member._id,
      status: 'PENDING', expiresAt: { $gt: now } }).session(session)) {
      throw new ApiError(409, 'Giao dịch VNPay đang chờ xác nhận');
    }
    const txnRef = `CM${crypto.randomUUID().replace(/-/g, '')}`;
    const returnUrl = process.env.VNPAY_CINEMEET_RETURN_URL ||
      'http://localhost:8081/api/cinemeet/group-bookings/vnpay-return';
    paymentUrl = vnPayService.createPaymentUrl(req, member.amount,
      `Thanh toan ve nhom CineMeet ${groupId}`, txnRef, returnUrl, member.seatHold.expiresAt);
    await CineMeetPaymentAttempt.create([{ txnRef, groupBookingSession: group._id,
      customer: customer._id, participantPayment: member._id, seat: member.seat._id,
      amount: member.amount, currency: 'VND', expiresAt: member.seatHold.expiresAt }], { session });
  });
  realtimePublisher.publishGroup(groupId, 'GROUP_UPDATED', await toResponse({ _id: groupId }));
  return paymentUrl;
};

const findVerifiedAttempt = async (params) => {
  if (!vnPayService.verifyPayment(params)) {
    throw new ApiError(400, 'Chữ ký VNPay không hợp lệ');
  }
  const attempt = await CineMeetPaymentAttempt.findOne({ txnRef: params.vnp_TxnRef });
  if (!attempt) throw new ApiError(404, 'Không tìm thấy giao dịch');
  if (params.vnp_TmnCode !== process.env.VNPAY_TMN_CODE ||
      params.vnp_CurrCode !== attempt.currency ||
      params.vnp_Amount !== String(Math.round(attempt.amount) * 100) ||
      !/^\d{2}$/.test(params.vnp_ResponseCode || '') ||
      !/^\d{2}$/.test(params.vnp_TransactionStatus || '')) {
    throw new ApiError(409, 'Thông tin giao dịch không khớp');
  }
  return attempt;
};

// The browser return only reports the status already persisted by the server IPN.
export const getVNPayReturnStatus = async (params) => {
  const attempt = await findVerifiedAttempt(params);
  return attempt.status;
};

export const getPaymentAttemptStatus = async (email, txnRef) => {
  const customer = await findCustomer(email);
  const attempt = await CineMeetPaymentAttempt.findOne({ txnRef, customer: customer._id });
  if (!attempt) throw new ApiError(404, 'Không tìm thấy giao dịch');
  return { status: attempt.status };
};

export const handleVNPayIPN = async (params) => {
  const verified = await findVerifiedAttempt(params);
  const success = params.vnp_ResponseCode === '00' && params.vnp_TransactionStatus === '00';
  if (success && !params.vnp_TransactionNo) throw new ApiError(409, 'Thiếu mã giao dịch VNPay');

  if (success) await Ticket.init();

  let groupId = null;
  await mongoose.connection.transaction(async (session) => {
    const attempt = await CineMeetPaymentAttempt.findById(verified._id).session(session);
    if (attempt.status !== 'PENDING') return;
    const group = await GroupBookingSession.findById(attempt.groupBookingSession)
      .populate('showtime').session(session);
    const member = await ParticipantPayment.findById(attempt.participantPayment).session(session);
    if (!success) {
      // A failed IPN can arrive after cancellation or a seat change. Finalize the
      // attempt without reopening a closed group or altering a different seat.
      attempt.status = 'FAILED';
      attempt.completedAt = new Date();
      if (params.vnp_TransactionNo) attempt.providerTransactionNo = String(params.vnp_TransactionNo);
      await attempt.save({ session });
      if (group && member &&
          [GroupBookingStatus.WAITING, GroupBookingStatus.PROCESSING].includes(group.status) &&
          member.groupBookingSession.toString() === group._id.toString() &&
          member.customer.toString() === attempt.customer.toString() &&
          member.seat?.toString() === attempt.seat.toString() &&
          member.status !== GroupMemberStatus.PAID) {
        member.status = GroupMemberStatus.FAILED;
        await member.save({ session });
        groupId = group._id;
      }
      return;
    }
    const reconcile = async (reason) => {
      attempt.status = 'RECONCILE';
      attempt.providerTransactionNo = String(params.vnp_TransactionNo);
      attempt.reconciliationReason = reason;
      attempt.completedAt = new Date();
      await attempt.save({ session });
    };
    if (!group || !group.showtime || !member ||
        member.groupBookingSession.toString() !== group._id.toString() ||
        member.customer.toString() !== attempt.customer.toString() ||
        member.seat?.toString() !== attempt.seat.toString() ||
        member.amount !== attempt.amount) {
      return reconcile('MEMBER_OR_SEAT_CHANGED');
    }
    groupId = group._id;
    if (![GroupBookingStatus.WAITING, GroupBookingStatus.PROCESSING].includes(group.status) ||
          (group.expiresAt && group.expiresAt <= new Date()) || member.status === GroupMemberStatus.PAID) {
        return reconcile('GROUP_OR_MEMBER_CLOSED');
    }
    const hold = await SeatHold.findOne({ _id: member.seatHold, seat: member.seat,
        customer: member.customer, showtime: group.showtime._id,
        expiresAt: { $gt: new Date() } }).session(session);
    const lock = await CineMeetSeatLock.findOne({ seat: member.seat,
        showtime: group.showtime._id, customer: member.customer,
        groupBookingSession: group._id, paid: false,
        expiresAt: { $gt: new Date() } }).session(session);
    if (!hold || !lock) return reconcile('SEAT_HOLD_EXPIRED');
    if (await Ticket.exists({ seat: member.seat, showtime: group.showtime._id,
        status: { $ne: TicketStatus.CANCELLED } }).session(session)) {
      return reconcile('SEAT_ALREADY_BOOKED');
    }
    await createBookingAndTicket(group, member, session);
    member.status = GroupMemberStatus.PAID;
    await member.save({ session });
    lock.paid = true;
    await lock.save({ session });
    attempt.providerTransactionNo = String(params.vnp_TransactionNo);
    attempt.status = 'PAID';
    attempt.completedAt = new Date();
    await attempt.save({ session });
    const members = await ParticipantPayment.find({ groupBookingSession: group._id }).session(session);
    group.status = members.length === 2 && members.every((m) => m.status === GroupMemberStatus.PAID)
      ? GroupBookingStatus.COMPLETED : GroupBookingStatus.PROCESSING;
    await group.save({ session });
  });
  if (groupId) realtimePublisher.publishGroup(groupId.toString(), 'GROUP_UPDATED',
    await toResponse({ _id: groupId }));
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
      const seatId = member.seat;
      member.seatHold = null;
      member.seat = null;
      await member.save();
      if (holdId) await SeatHold.findByIdAndDelete(holdId);
      await releaseSeatLock(group.showtime._id || group.showtime, seatId, member.customer);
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

  const [bookedTickets, activeHolds, locks, roomSeats] = await Promise.all([
    Ticket.find({ showtime: showtime._id, status: { $ne: TicketStatus.CANCELLED } }),
    SeatHold.find({ showtime: showtime._id, expiresAt: { $gt: new Date() } }),
    CineMeetSeatLock.find({ showtime: showtime._id,
      $or: [{ paid: true }, { expiresAt: { $gt: new Date() } }] }),
    Seat.find({ room: showtime.room._id }).sort({ rowLabel: 1, columnNumber: 1 }),
  ]);

  const bookedSet = new Set(bookedTickets.map((t) => t.seat.toString()));
  const heldSet = new Set([...activeHolds, ...locks].map((h) => h.seat.toString()));

  const availableSeats = roomSeats.map((seat) => {
    const idStr = seat._id.toString();
    const available =
      seat.status !== SeatStatus.UNAVAILABLE && !bookedSet.has(idStr) && !heldSet.has(idStr);
    return {
      id: idStr,
      label: seatLabel(seat),
      rowLabel: seat.rowLabel,
      columnNumber: seat.columnNumber,
      seatType: seat.seatType || null,
      available,
    };
  });

  return { availableSeats };
};
