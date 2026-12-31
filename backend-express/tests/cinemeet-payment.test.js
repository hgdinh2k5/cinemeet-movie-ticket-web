import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import Customer from '../src/models/Customer.js';
import Group from '../src/models/GroupBookingSession.js';
import Member from '../src/models/ParticipantPayment.js';
import Lock from '../src/models/CineMeetSeatLock.js';
import Hold from '../src/models/SeatHold.js';
import Booking from '../src/models/Booking.js';
import Payment from '../src/models/Payment.js';
import Ticket from '../src/models/Ticket.js';
import Voucher from '../src/models/Voucher.js';
import Attempt from '../src/models/CineMeetPaymentAttempt.js';
import '../src/models/Showtime.js';
import '../src/models/Seat.js';
import '../src/models/Room.js';
import '../src/models/Movie.js';
import '../src/models/Cinema.js';
import * as groups from '../src/services/groupBooking.service.js';
import * as bookings from '../src/services/booking.service.js';
import { getBookingDetail } from '../src/services/bookingUser.service.js';
import { hmacSHA512 } from '../src/services/vnpay.service.js';

const id = () => new mongoose.Types.ObjectId();
const request = { headers: {}, socket: { remoteAddress: '::1' } };
const sign = params => ({ ...params, vnp_SecureHash: hmacSHA512(process.env.VNPAY_HASH_SECRET,
  Object.keys(params).sort().map(key => `${key}=${encodeURIComponent(String(params[key])).replace(/%20/g, '+')}`).join('&')) });
const callback = (url, overrides = {}) => {
  const params = new URL(url).searchParams;
  return sign({ vnp_TxnRef: params.get('vnp_TxnRef'), vnp_Amount: params.get('vnp_Amount'),
    vnp_TmnCode: params.get('vnp_TmnCode'), vnp_ResponseCode: '00', vnp_TransactionStatus: '00',
    vnp_TransactionNo: `TEST-${params.get('vnp_TxnRef')}`, ...overrides });
};

test('individual CineMeet checkout lifecycle and failure recovery', async t => {
  const replica = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const oldEnv = { ...process.env };
  Object.assign(process.env, { VNPAY_HASH_SECRET: 'isolated-payment-secret', VNPAY_TMN_CODE: 'TESTCODE',
    VNPAY_URL: 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html',
    VNPAY_RETURN_URL: 'http://localhost:8081/api/bookings/vnpay-return' });
  t.after(async () => {
    await mongoose.disconnect(); await replica.stop();
    for (const key of ['VNPAY_HASH_SECRET', 'VNPAY_TMN_CODE', 'VNPAY_URL', 'VNPAY_RETURN_URL']) {
      if (oldEnv[key] === undefined) delete process.env[key]; else process.env[key] = oldEnv[key];
    }
  });
  await mongoose.connect(replica.getUri('cinemeet_payment_test'));
  const [a, b, outsider] = await Customer.create(['a', 'b', 'outsider'].map(name => ({
    email: `${name}@test.local`, fullName: name, passwordHash: 'test', role: 'CUSTOMER',
  })));
  await Promise.all([Ticket.init(), Lock.init()]);
  const fixture = async () => {
    const room = id(), showtime = id(), cinema = id(), movie = id();
    await mongoose.connection.db.collection('rooms').insertOne({ _id: room, name: 'Phòng 1' });
    await mongoose.connection.db.collection('cinemas').insertOne({ _id: cinema, name: 'Rạp thử nghiệm' });
    await mongoose.connection.db.collection('movies').insertOne({ _id: movie, title: 'Phim thử nghiệm' });
    await mongoose.connection.db.collection('showtimes').insertOne({ _id: showtime, room, cinema, movie,
      basePrice: 120000, startTime: new Date(Date.now() + 3600000), status: 'AVAILABLE' });
    const seats = Array.from({ length: 5 }, (_, i) => ({ _id: id(), room, rowLabel: 'A', columnNumber: i + 1, status: 'AVAILABLE' }));
    await mongoose.connection.db.collection('seats').insertMany(seats);
    const group = await Group.create({ showtime, participants: [a._id, b._id], status: 'WAITING',
      expiresAt: new Date(Date.now() + 3600000) });
    await Member.create([a, b].map(person => ({ customer: person._id, groupBookingSession: group._id, amount: 120000 })));
    const choose = (person, index) => groups.selectSeat(person.email, group.id, seats[index]._id.toString());
    const pay = person => groups.createVNPayUrl(person.email, group.id, request);
    return { group, seats, showtime, choose, pay };
  };

  await t.test('own ticket can be paid first, partner must select adjacent, two payments complete group', async () => {
    const f = await fixture();
    await f.choose(a, 0);
    const url = await f.pay(a);
    assert.equal(new URL(url).searchParams.get('vnp_IpAddr'), '127.0.0.1');
    assert.equal((await groups.getGroup(a.email, f.group.id)).members.find(m => m.customerId === a.id).paymentPending, true);
    await assert.rejects(f.choose(a, 1), /thanh toán/);
    await assert.rejects(f.choose(b, 4), /ngay bên cạnh/);
    await f.choose(b, 1);
    await assert.rejects(groups.createVNPayUrl(outsider.email, f.group.id, request), /không thuộc/);
    await assert.rejects(bookings.handleVNPayReturn({ ...callback(url), vnp_Amount: '1' }), /Chữ ký/);
    await assert.rejects(bookings.handleVNPayReturn(callback(url, { vnp_Amount: '1' })), /không khớp/);
    const bookingId = await bookings.handleVNPayReturn(callback(url));
    await groups.syncBookingPayment(bookingId);
    const detail = await getBookingDetail(bookingId, a._id);
    assert.deepEqual(detail.seatLabels, ['A1']);
    assert.equal(detail.totalAmount, 120000);
    assert.equal(detail.groupBookingSessionId, f.group.id);
    await assert.rejects(getBookingDetail(bookingId, b._id), /không có quyền/);
    await assert.rejects(f.choose(a, 2), /thanh toán/);
    await groups.syncBookingPayment(await bookings.handleVNPayReturn(callback(await f.pay(b))));
    assert.equal((await groups.getGroup(a.email, f.group.id)).status, 'COMPLETED');
    assert.equal(await Ticket.countDocuments({ showtime: f.showtime, status: 'CONFIRMED' }), 2);
  });

  await t.test('failed payment can be retried on the same held seat', async () => {
    const f = await fixture(); await f.choose(a, 0);
    const first = await f.pay(a);
    await groups.syncBookingPayment(await bookings.handleVNPayReturn(callback(first, { vnp_ResponseCode: '24', vnp_TransactionStatus: '02', vnp_TransactionNo: '0' })));
    const retry = await f.pay(a);
    assert.notEqual(new URL(first).searchParams.get('vnp_TxnRef'), new URL(retry).searchParams.get('vnp_TxnRef'));
    await groups.syncBookingPayment(await bookings.handleVNPayReturn(callback(retry)));
    assert.equal(await Ticket.countDocuments({ showtime: f.showtime, status: 'CONFIRMED' }), 1);
  });

  await t.test('expired unpaid orders release their tickets so the pair can choose again', async () => {
    const f = await fixture(); await f.choose(a, 0); const url = await f.pay(a);
    const payment = await Payment.findOne({ transactionCode: new URL(url).searchParams.get('vnp_TxnRef') });
    await Booking.updateOne({ _id: payment.booking }, { $set: { paymentDeadline: new Date(0) } });
    await Hold.updateMany({ groupBookingSession: f.group._id }, { $set: { expiresAt: new Date(0) } });
    await Lock.updateMany({ groupBookingSession: f.group._id }, { $set: { expiresAt: new Date(0) } });
    await groups.resetSeats(a.email, f.group.id);
    await f.choose(a, 0);
    const retry = await f.pay(a);
    assert.notEqual(retry, url);
    assert.equal((await Booking.findById(payment.booking)).status, 'EXPIRED');
    await bookings.handleVNPayReturn(callback(url));
    assert.equal((await Payment.findById(payment._id)).status, 'RECONCILE');
    assert.equal((await getBookingDetail(payment.booking, a._id)).paymentStatus, 'RECONCILE');
    assert.equal(await Ticket.countDocuments({ booking: payment.booking, status: 'CONFIRMED' }), 0);
    assert.equal(await Ticket.countDocuments({ showtime: f.showtime, status: 'PENDING' }), 1);
    await groups.syncBookingPayment(await bookings.handleVNPayReturn(callback(retry)));
    assert.equal(await Ticket.countDocuments({ showtime: f.showtime, status: 'CONFIRMED' }), 1);
  });

  await t.test('pending payment prevents cancellation from releasing a payable seat', async () => {
    const f = await fixture(); await f.choose(a, 0); await f.pay(a);
    await assert.rejects(groups.cancelGroup(b.email, f.group.id), /giao dịch.*chờ|thanh toán/);
    assert.equal(await Hold.countDocuments({ groupBookingSession: f.group._id }), 1);
  });

  await t.test('simultaneous duplicate callbacks increment voucher use only once', async () => {
    const f = await fixture(); await f.choose(a, 0); const url = await f.pay(a);
    const voucherId = id();
    await Voucher.collection.insertOne({ _id: voucherId, usedCount: 0 });
    const payment = await Payment.findOne({ transactionCode: new URL(url).searchParams.get('vnp_TxnRef') });
    await Booking.updateOne({ _id: payment.booking }, { $set: { voucher: voucherId } });
    const results = await Promise.all(Array.from({ length: 4 }, () => bookings.handleVNPayReturn(callback(url))));
    assert.equal(new Set(results).size, 1);
    assert.equal((await Voucher.findById(voucherId)).usedCount, 1);
    assert.equal(await Ticket.countDocuments({ booking: payment.booking, status: 'CONFIRMED' }), 1);
    await bookings.handleVNPayReturn(callback(url, { vnp_ResponseCode: '24', vnp_TransactionStatus: '02' }));
    assert.equal((await Payment.findById(payment._id)).status, 'PAID');
  });

  await t.test('ordinary checkout still works and duplicate checkout rolls back without an orphan order', async () => {
    const f = await fixture();
    const input = { customerId: a.id, showtimeId: f.showtime.toString(), seatIds: [f.seats[0]._id.toString()] };
    const order = await bookings.checkout(input, request);
    await assert.rejects(bookings.checkout(input, request), /Ghế/);
    assert.equal(await Booking.countDocuments({ showtime: f.showtime }), 1);
    await bookings.handleVNPayReturn(callback(order.paymentUrl));
    assert.equal((await getBookingDetail(order.bookingId, a._id)).status, 'CONFIRMED');
  });

  await t.test('simultaneous payment clicks resume one order and one URL', async () => {
    const f = await fixture(); await f.choose(a, 0);
    const urls = await Promise.all([f.pay(a), f.pay(a), f.pay(a)]);
    assert.equal(new Set(urls).size, 1);
    assert.equal(await Booking.countDocuments({ groupBookingSession: f.group._id }), 1);
    assert.equal(await Ticket.countDocuments({ showtime: f.showtime }), 1);
  });

  await t.test('legacy CM return/IPN settle once and only its owner can read the payment', async () => {
    const f = await fixture(); await f.choose(a, 0);
    const member = await Member.findOne({ customer: a._id, groupBookingSession: f.group._id }).populate('seatHold');
    const attempt = await Attempt.create({ txnRef: `CM-${id()}`, groupBookingSession: f.group._id,
      customer: a._id, participantPayment: member._id, seat: f.seats[0]._id, amount: 120000,
      expiresAt: member.seatHold.expiresAt });
    const params = sign({ vnp_TxnRef: attempt.txnRef, vnp_Amount: '12000000', vnp_TmnCode: 'TESTCODE',
      vnp_ResponseCode: '00', vnp_TransactionStatus: '00', vnp_TransactionNo: `TEST-${id()}` });
    await assert.rejects(f.pay(a), /giao dịch cũ/);
    await Promise.all([groups.getVNPayReturnStatus(params), groups.handleVNPayIPN(params)]);
    const status = await groups.getPaymentAttemptStatus(a.email, attempt.txnRef);
    assert.equal(status.status, 'PAID'); assert.ok(status.bookingId);
    assert.equal(await Ticket.countDocuments({ showtime: f.showtime, status: 'ISSUED' }), 1);
    await assert.rejects(groups.getPaymentAttemptStatus(b.email, attempt.txnRef), /Không tìm thấy/);
  });
});
