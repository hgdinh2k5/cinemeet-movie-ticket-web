import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import Customer from '../src/models/Customer.js';
import GroupBookingSession from '../src/models/GroupBookingSession.js';
import ParticipantPayment from '../src/models/ParticipantPayment.js';
import CineMeetSeatLock from '../src/models/CineMeetSeatLock.js';
import CineMeetPaymentAttempt from '../src/models/CineMeetPaymentAttempt.js';
import SeatHold from '../src/models/SeatHold.js';
import Booking from '../src/models/Booking.js';
import Payment from '../src/models/Payment.js';
import Ticket from '../src/models/Ticket.js';
import Swipe from '../src/models/Swipe.js';
import Match from '../src/models/Match.js';
import MovieDate from '../src/models/MovieDate.js';
import ProfileCard from '../src/models/ProfileCard.js';
import Message from '../src/models/Message.js';
import CineMeetReport from '../src/models/CineMeetReport.js';
import '../src/models/Showtime.js';
import '../src/models/Room.js';
import '../src/models/Cinema.js';
import '../src/models/Movie.js';
import '../src/models/Genre.js';
import * as groupBooking from '../src/services/groupBooking.service.js';
import * as bookingService from '../src/services/booking.service.js';
import * as cineMeet from '../src/services/cineMeet.service.js';
import * as movieDateService from '../src/services/movieDate.service.js';
import * as showtimeService from '../src/services/showtime.service.js';
import * as matchChatService from '../src/services/matchChat.service.js';
import * as groupChatService from '../src/services/groupChat.service.js';
import * as cineMeetReportService from '../src/services/cineMeetReport.service.js';
import { hmacSHA512 } from '../src/services/vnpay.service.js';

const objectId = () => new mongoose.Types.ObjectId();
const execFileAsync = promisify(execFile);
const signCallback = (params) => {
  const payload = { ...params };
  delete payload.vnp_SecureHash;
  const data = Object.keys(payload).sort().map((key) =>
    `${key}=${encodeURIComponent(String(payload[key])).replace(/%20/g, '+')}`).join('&');
  return { ...payload, vnp_SecureHash: hmacSHA512(process.env.VNPAY_HASH_SECRET, data) };
};

test('CineMeet transaction, invitation, swipe and batch query regressions', async (t) => {
  const replica = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const previous = {
    VNPAY_HASH_SECRET: process.env.VNPAY_HASH_SECRET,
    VNPAY_TMN_CODE: process.env.VNPAY_TMN_CODE,
  };
  process.env.VNPAY_HASH_SECRET = 'cinemeet-test-secret';
  process.env.VNPAY_TMN_CODE = 'TESTCODE';
  await mongoose.connect(replica.getUri(), { dbName: 'cinemeet_test' });
  t.after(async () => {
    await mongoose.disconnect();
    await replica.stop();
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  const [a, b] = await Customer.create([
    { email: 'a@test.local', passwordHash: 'test', role: 'CUSTOMER', fullName: 'A' },
    { email: 'b@test.local', passwordHash: 'test', role: 'CUSTOMER', fullName: 'B' },
  ]);
  const room = objectId();
  const cinema = objectId();
  const movie = objectId();
  const showtime = objectId();
  const seat = objectId();
  const secondSeat = objectId();
  await mongoose.connection.db.collection('rooms').insertOne({ _id: room, name: 'Test room' });
  await mongoose.connection.db.collection('cinemas').insertOne({ _id: cinema, name: 'Test cinema' });
  await mongoose.connection.db.collection('movies').insertOne({ _id: movie, title: 'Test movie' });
  await mongoose.connection.db.collection('showtimes').insertOne({ _id: showtime, room, cinema, movie,
    basePrice: 120000, startTime: new Date(Date.now() + 3600000),
    endTime: new Date(Date.now() + 10800000), status: 'AVAILABLE' });
  await mongoose.connection.db.collection('seats').insertOne({ _id: seat, room, rowLabel: 'A',
    columnNumber: 1, status: 'AVAILABLE' });
  await mongoose.connection.db.collection('seats').insertOne({ _id: secondSeat, room,
    rowLabel: 'A', columnNumber: 2, status: 'AVAILABLE' });
  // Keep spare seats for the later invitation scenarios: paying this pair
  // must not make their shared showtime SOLD_OUT.
  await mongoose.connection.db.collection('seats').insertMany([1, 2].map(columnNumber => ({
    _id: objectId(), room, rowLabel: 'Z', columnNumber, status: 'AVAILABLE',
  })));
  await Ticket.init();
  const group = await GroupBookingSession.create({ showtime, participants: [a._id, b._id],
    status: 'WAITING', expiresAt: new Date(Date.now() + 3600000) });
  await ParticipantPayment.create([
    { customer: a._id, groupBookingSession: group._id, amount: 120000 },
    { customer: b._id, groupBookingSession: group._id, amount: 120000 },
  ]);

  const selection = await Promise.allSettled([
    groupBooking.selectSeat(a.email, group._id.toString(), seat.toString()),
    groupBooking.selectSeat(b.email, group._id.toString(), seat.toString()),
  ]);
  assert.equal(selection.filter((item) => item.status === 'fulfilled').length, 1,
    selection.filter((item) => item.status === 'rejected').map((item) => String(item.reason)).join('; '));
  assert.equal(selection.filter((item) => item.status === 'rejected').length, 1);
  assert.equal(await CineMeetSeatLock.countDocuments({ seat, showtime }), 1);
  assert.equal(await SeatHold.countDocuments({ seat, showtime, expiresAt: { $gt: new Date() } }), 1);

  const paidCustomer = selection[0].status === 'fulfilled' ? a : b;
  const url = await groupBooking.createVNPayUrl(paidCustomer.email, group._id.toString(),
    { headers: {}, socket: { remoteAddress: '127.0.0.1' } });
  const params = Object.fromEntries(new URL(url).searchParams);
  assert.match(params.vnp_TxnRef, /^\d{8}$/);
  assert.equal(new URL(params.vnp_ReturnUrl).pathname, '/api/bookings/vnpay-return');
  assert.equal(await CineMeetPaymentAttempt.countDocuments(), 0);
  assert.equal(await Booking.countDocuments({ groupBookingSession: group._id }), 1);
  assert.equal(await groupBooking.createVNPayUrl(paidCustomer.email, group._id.toString(),
    { headers: {}, socket: { remoteAddress: '127.0.0.1' } }), url);
  assert.equal(await Booking.countDocuments({ groupBookingSession: group._id }), 1);
  const otherCustomer = paidCustomer._id.toString() === a._id.toString() ? b : a;
  await groupBooking.selectSeat(otherCustomer.email, group._id.toString(), secondSeat.toString());
  const secondUrl = await groupBooking.createVNPayUrl(otherCustomer.email, group._id.toString(),
    { headers: {}, socket: { remoteAddress: '127.0.0.1' } });
  assert.notEqual(new URL(secondUrl).searchParams.get('vnp_TxnRef'), params.vnp_TxnRef);
  const callback = signCallback({ ...params, vnp_ResponseCode: '00',
    vnp_TransactionStatus: '00', vnp_TransactionNo: 'TEST-TXN-1' });
  await assert.rejects(bookingService.handleVNPayReturn(signCallback({ ...callback, vnp_Amount: '1' })),
    /không khớp/);
  const bookingId = await bookingService.handleVNPayReturn(callback);
  await groupBooking.syncBookingPayment(bookingId);
  await Promise.all([bookingService.handleVNPayReturn(callback), bookingService.handleVNPayReturn(callback)]);
  assert.equal((await Payment.findOne({ transactionCode: params.vnp_TxnRef })).status, 'PAID');
  assert.equal((await ParticipantPayment.findOne({ customer: paidCustomer._id, groupBookingSession: group._id })).status, 'PAID');
  assert.equal((await ParticipantPayment.findOne({ customer: otherCustomer._id, groupBookingSession: group._id })).status, 'UNPAID');
  assert.equal((await GroupBookingSession.findById(group._id)).status, 'PROCESSING');
  assert.equal(await Booking.countDocuments({ groupBookingSession: group._id }), 2);
  assert.equal(await Ticket.countDocuments({ showtime, seat, status: 'CONFIRMED' }), 1);
  await SeatHold.updateOne({ seat: secondSeat }, { $set: { expiresAt: new Date(0) } });
  await CineMeetSeatLock.updateOne({ seat: secondSeat }, { $set: { expiresAt: new Date(0) } });
  const lateCallback = signCallback({ ...Object.fromEntries(new URL(secondUrl).searchParams),
    vnp_ResponseCode: '00', vnp_TransactionStatus: '00', vnp_TransactionNo: 'TEST-TXN-2' });
  await groupBooking.syncBookingPayment(await bookingService.handleVNPayReturn(lateCallback));
  assert.equal((await GroupBookingSession.findById(group._id)).status, 'COMPLETED');
  assert.equal(await Ticket.countDocuments({ showtime, status: 'CONFIRMED' }), 2);

  await Swipe.create({ swiper: a._id, target: b._id, direction: 'LEFT',
    swipedAt: new Date(Date.now() - 4 * 86400000) });
  await cineMeet.swipeLeft(a.email, b._id.toString());
  assert.equal(await Swipe.countDocuments({ swiper: a._id, target: b._id }), 1);
  assert.equal((await cineMeet.swipeRight(a.email, b._id.toString())).swipeStatus, 'RIGHT');

  await ProfileCard.create([
    { ownerCustomer: a._id, cineMeetEnabled: true },
    { ownerCustomer: b._id, cineMeetEnabled: true },
  ]);
  const match = await Match.create({ customerA: a._id, customerB: b._id, status: 'ACTIVE' });
  const invitation = await movieDateService.proposeMovieDate(a.email, match._id.toString(),
    { movieId: movie.toString(), showtimeId: showtime.toString() });
  await assert.rejects(movieDateService.respondToMovieDate(a.email, match._id.toString(),
    invitation.id, true), /chính mình/);
  await assert.rejects(movieDateService.cancelMovieDate(b.email, match._id.toString(),
    invitation.id), /Chỉ người gửi/);
  await movieDateService.cancelMovieDate(a.email, match._id.toString(), invitation.id);
  assert.equal((await MovieDate.findById(invitation.id)).status, 'CANCELLED');
  const second = await movieDateService.proposeMovieDate(a.email, match._id.toString(),
    { movieId: movie.toString(), showtimeId: showtime.toString() });
  await movieDateService.respondToMovieDate(b.email, match._id.toString(), second.id, false);
  assert.equal((await MovieDate.findById(second.id)).status, 'REJECTED');
  const third = await movieDateService.proposeMovieDate(a.email, match._id.toString(),
    { movieId: movie.toString(), showtimeId: showtime.toString() });
  const accepted = await movieDateService.respondToMovieDate(b.email, match._id.toString(),
    third.id, true);
  assert.equal(accepted.status, 'ACCEPTED');
  assert.ok(accepted.groupBookingSessionId);
  assert.equal(await ParticipantPayment.countDocuments({ groupBookingSession: accepted.groupBookingSessionId }), 2);

  await Message.create(Array.from({ length: 50 }, (_, i) => ({ match: match._id,
    sender: b._id, content: `Message ${i}`, sentAt: new Date(Date.now() + i) })));
  let chatProfileQueries = 0;
  mongoose.set('debug', (collection, method) => {
    if (collection === 'profilecards' && method === 'find') chatProfileQueries++;
  });
  try {
    const messages = await matchChatService.getMessages(a.email, match._id.toString());
    assert.equal(messages.length, 50);
    assert.ok(messages.every((message) => message.read));
  } finally { mongoose.set('debug', false); }
  assert.equal(chatProfileQueries, 1);
  t.diagnostic(`Chat profile queries (50 messages): ${chatProfileQueries}`);

  await groupChatService.sendMessage(b.email, group._id.toString(), { content: 'Group hello' });
  assert.equal((await groupChatService.getMessages(a.email, group._id.toString()))[0].read, true);
  await assert.rejects(groupChatService.getMessages('stranger@test.local', group._id.toString()),
    /Không tìm thấy thành viên/);

  const countGroupListQueries = async () => {
    let count = 0;
    mongoose.set('debug', (collection, method) => {
      if (method === 'find' && ['groupbookingsessions', 'participantpayments', 'profilecards'].includes(collection)) count++;
    });
    try { await groupBooking.getMyGroups(a.email); } finally { mongoose.set('debug', false); }
    return count;
  };
  const oneGroupQueries = await countGroupListQueries();
  const moreGroups = await GroupBookingSession.create(Array.from({ length: 9 }, () => ({
    showtime, participants: [a._id, b._id], status: 'WAITING',
    expiresAt: new Date(Date.now() + 3600000),
  })));
  await ParticipantPayment.create(moreGroups.flatMap((item) => [a, b].map((person) => ({
    customer: person._id, groupBookingSession: item._id, amount: 120000,
  }))));
  const tenGroupQueries = await countGroupListQueries();
  assert.equal(tenGroupQueries, oneGroupQueries);
  t.diagnostic(`Group list queries (2/11 groups): ${oneGroupQueries}/${tenGroupQueries}`);

  await CineMeetReport.collection.insertMany(Array.from({ length: 20 }, () => ({
    _id: objectId(), reporter: a._id, reportedUser: b._id, targetType: 'USER',
    reason: 'SPAM', status: 'PENDING', createdAt: new Date(),
  })));
  let reportProfileQueries = 0;
  mongoose.set('debug', (collection, method) => {
    if (collection === 'profilecards' && method === 'find') reportProfileQueries++;
  });
  try { assert.equal((await cineMeetReportService.findAll()).length, 20); }
  finally { mongoose.set('debug', false); }
  assert.equal(reportProfileQueries, 1);
  t.diagnostic(`Report profile queries (20 reports): ${reportProfileQueries}`);

  const location = objectId();
  await mongoose.connection.db.collection('locations').insertOne({ _id: location,
    latitude: 10.85, longitude: 106.77, geocodeStatus: 'VERIFIED' });
  await Customer.updateOne({ _id: a._id }, { $set: { currentLocation: location } });
  const addCandidates = async (count, offset) => {
    const people = await Customer.create(Array.from({ length: count }, (_, i) => ({
      email: `candidate${offset + i}@test.local`, passwordHash: 'test', role: 'CUSTOMER',
      fullName: `Candidate ${offset + i}`, currentLocation: location,
    })));
    await ProfileCard.create(people.map((person) => ({ ownerCustomer: person._id,
      cineMeetEnabled: true })));
    return people;
  };
  const outsiders = await addCandidates(2, 0);
  await assert.rejects(groupChatService.getMessages(outsiders[0].email, group._id.toString()),
    /Bạn không thuộc nhóm/);
  const countDiscoverQueries = async () => {
    let count = 0;
    let locationQueries = 0;
    mongoose.set('debug', (collection, method) => {
      if (method === 'find' && ['users', 'profilecards', 'moviehistories'].includes(collection)) count++;
      if (collection === 'locations' && ['find', 'findOne'].includes(method)) locationQueries++;
    });
    try { await cineMeet.discover(a.email); } finally { mongoose.set('debug', false); }
    return { batchQueries: count, locationQueries };
  };
  const twoCandidateQueries = await countDiscoverQueries();
  await addCandidates(3, 2);
  const fiveCandidateQueries = await countDiscoverQueries();
  await addCandidates(15, 5);
  const twentyCandidateQueries = await countDiscoverQueries();
  t.diagnostic(`Discover queries (2/20 candidates): ${JSON.stringify(twoCandidateQueries)}/${JSON.stringify(twentyCandidateQueries)}`);
  assert.deepEqual(twentyCandidateQueries, twoCandidateQueries);
  await addCandidates(30, 20);
  const fiftyCandidateQueries = await countDiscoverQueries();
  assert.deepEqual(fiftyCandidateQueries, fiveCandidateQueries);
  t.diagnostic(`Discover queries (5/20/50): ${JSON.stringify(fiveCandidateQueries)}/${JSON.stringify(twentyCandidateQueries)}/${JSON.stringify(fiftyCandidateQueries)}`);

  const extraShowtimes = Array.from({ length: 19 }, () => ({ _id: objectId(), room, cinema, movie,
    basePrice: 120000, startTime: new Date(Date.now() + 3600000),
    endTime: new Date(Date.now() + 10800000), status: 'AVAILABLE' }));
  await mongoose.connection.db.collection('showtimes').insertMany(extraShowtimes);
  let relatedQueries = 0;
  mongoose.set('debug', (collection, method) => {
    if (method === 'distinct' && ['bookings', 'tickets', 'seatholds'].includes(collection)) relatedQueries++;
  });
  try {
    const showtimes = await showtimeService.getShowtimes({ status: 'AVAILABLE' });
    assert.equal(showtimes.length, 20);
  } finally { mongoose.set('debug', false); }
  assert.equal(relatedQueries, 3);
  t.diagnostic(`Showtime related-data queries (20 showtimes): ${relatedQueries}`);

  const preflight = await execFileAsync(process.execPath,
    ['scripts/cinemeet-index-preflight.js'], {
      cwd: process.cwd(), env: { ...process.env, MONGODB_URI: replica.getUri('cinemeet_test') },
    });
  assert.match(preflight.stdout, /Duplicate PROPOSED invitation groups: 0/);
  assert.match(preflight.stdout, /Duplicate active ticket seat groups: 0/);
  const migration = await execFileAsync(process.execPath,
    ['scripts/cinemeet-index-migrate.js', '--apply'], {
      cwd: process.cwd(), env: { ...process.env, MONGODB_URI: replica.getUri('cinemeet_test') },
    });
  assert.match(migration.stdout, /Indexes ready: tickets/);
  assert.ok((await Ticket.collection.indexes()).some((index) =>
    index.name === 'one_active_ticket_per_showtime_seat'));

  const cancelledGroup = await GroupBookingSession.create({ showtime,
    participants: [a._id, b._id], status: 'WAITING',
    expiresAt: new Date(Date.now() + 3600000) });
  await ParticipantPayment.create([a, b].map(person => ({ customer: person._id,
    groupBookingSession: cancelledGroup._id, amount: 120000 })));
  const cancelledSeat = objectId();
  await mongoose.connection.db.collection('seats').insertOne({ _id: cancelledSeat, room,
    rowLabel: 'B', columnNumber: 1, status: 'AVAILABLE' });
  await mongoose.connection.db.collection('seats').insertOne({ _id: objectId(), room,
    rowLabel: 'B', columnNumber: 2, status: 'AVAILABLE' });
  await groupBooking.selectSeat(a.email, cancelledGroup._id.toString(), cancelledSeat.toString());
  const cancelledUrl = await groupBooking.createVNPayUrl(a.email, cancelledGroup._id.toString(),
    { headers: {}, socket: { remoteAddress: '127.0.0.1' } });
  const failedCallback = signCallback({ ...Object.fromEntries(new URL(cancelledUrl).searchParams),
    vnp_ResponseCode: '24', vnp_TransactionStatus: '02' });
  await groupBooking.syncBookingPayment(await bookingService.handleVNPayReturn(failedCallback));
  assert.equal((await Payment.findOne({ transactionCode: failedCallback.vnp_TxnRef })).status,
    'FAILED');
  await groupBooking.cancelGroup(a.email, cancelledGroup._id.toString());
  assert.equal((await GroupBookingSession.findById(cancelledGroup._id)).status, 'CANCELLED');
  assert.equal((await ParticipantPayment.findOne({ groupBookingSession: cancelledGroup._id, customer: a._id })).status,
    'CANCELLED');
});
