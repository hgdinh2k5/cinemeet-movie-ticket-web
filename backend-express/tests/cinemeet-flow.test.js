import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { io as connectSocket } from 'socket.io-client';
import app from '../src/app.js';
import { initSocket } from '../src/config/socket.js';
import Customer from '../src/models/Customer.js';
import ProfileCard from '../src/models/ProfileCard.js';
import Ticket from '../src/models/Ticket.js';
import Payment from '../src/models/Payment.js';
import { hmacSHA512 } from '../src/services/vnpay.service.js';

const id = () => new mongoose.Types.ObjectId();
const sign = params => ({ ...params, vnp_SecureHash: hmacSHA512(process.env.VNPAY_HASH_SECRET,
  Object.keys(params).sort().map(key => `${key}=${encodeURIComponent(String(params[key])).replace(/%20/g, '+')}`).join('&')) });

test('HTTP + realtime: two logins discover, match, chat, invite, pay separately and see their own tickets', async t => {
  const oldEnv = { ...process.env };
  Object.assign(process.env, { JWT_SECRET: 'isolated-flow-test', JWT_EXPIRES_IN: '1h',
    VNPAY_TMN_CODE: 'TESTCODE', VNPAY_HASH_SECRET: 'isolated-flow-payment',
    VNPAY_RETURN_URL: 'http://localhost:8081/api/bookings/vnpay-return' });
  const replica = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const server = http.createServer(app);
  const realtime = initSocket(server);
  const sockets = [];
  t.after(async () => {
    sockets.forEach(socket => socket.disconnect());
    await new Promise(resolve => realtime.close(resolve));
    server.closeAllConnections();
    if (server.listening) await new Promise(resolve => server.close(resolve));
    await mongoose.disconnect(); await replica.stop();
    for (const key of ['JWT_SECRET', 'JWT_EXPIRES_IN', 'VNPAY_TMN_CODE', 'VNPAY_HASH_SECRET', 'VNPAY_RETURN_URL']) {
      if (oldEnv[key] === undefined) delete process.env[key]; else process.env[key] = oldEnv[key];
    }
  });
  await mongoose.connect(replica.getUri('cinemeet_http_flow_test'));
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  const origin = `http://127.0.0.1:${server.address().port}`;
  const call = async (token, path, method = 'GET', body, expected = 200) => {
    const response = await fetch(`${origin}/api${path}`, { method, redirect: 'manual', signal: AbortSignal.timeout(5000),
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}) });
    const text = await response.text();
    assert.equal(response.status, expected, `${method} ${path}: ${text}`);
    return expected === 302 ? response.headers.get('location') : JSON.parse(text);
  };
  const passwordHash = await bcrypt.hash('TestPassword123', 4);
  const [a, b, outsider] = await Customer.create(['a', 'b', 'outsider'].map(name => ({
    email: `${name}@test.local`, fullName: name, passwordHash, role: 'CUSTOMER',
  })));
  for (const person of [a, b]) {
    const profile = await ProfileCard.create({ ownerCustomer: person._id, cineMeetEnabled: true });
    person.profileCard = profile._id; await person.save();
  }
  await Ticket.init();
  const room = id(), movie = id(), cinema = id(), showtime = id();
  await mongoose.connection.db.collection('rooms').insertOne({ _id: room, name: 'Phòng 1' });
  await mongoose.connection.db.collection('movies').insertOne({ _id: movie, title: 'Phim kiểm tra' });
  await mongoose.connection.db.collection('cinemas').insertOne({ _id: cinema, name: 'Rạp kiểm tra' });
  await mongoose.connection.db.collection('showtimes').insertOne({ _id: showtime, room, movie, cinema,
    basePrice: 120000, status: 'AVAILABLE', startTime: new Date(Date.now() + 3600000) });
  const seats = [1, 2, 3, 4].map(columnNumber => ({ _id: id(), room, columnNumber, rowLabel: 'A', status: 'AVAILABLE' }));
  await mongoose.connection.db.collection('seats').insertMany(seats);
  const login = person => call(null, '/auth/login', 'POST', { email: person.email, password: 'TestPassword123' });
  const tokenA = (await login(a)).token, tokenB = (await login(b)).token, tokenC = (await login(outsider)).token;
  assert.ok(tokenA && tokenB && tokenC);
  await call(null, '/cinemeet/discover', 'GET', null, 401);
  assert.deepEqual((await call(tokenA, '/cinemeet/discover')).map(p => p.customerId), [b.id]);
  await call(tokenA, '/customers/me', 'PUT', { profileCard: { cineMeetEnabled: false } });
  assert.deepEqual(await call(tokenB, '/cinemeet/discover'), []);
  await call(tokenA, '/customers/me', 'PUT', { profileCard: { cineMeetEnabled: true } });
  await call(tokenA, '/cinemeet/swipe/left', 'POST', { targetCustomerId: b.id }, 201);
  assert.equal((await call(tokenA, '/cinemeet/discover'))[0].customerId, b.id);
  await call(tokenA, '/cinemeet/swipe/right', 'POST', { targetCustomerId: b.id }, 201);
  const mutual = await call(tokenB, '/cinemeet/swipe/right', 'POST', { targetCustomerId: a.id }, 201);
  assert.equal(mutual.matched, true);
  const matchId = mutual.matchId;
  assert.equal((await call(tokenA, '/cinemeet/matches'))[0].matchId, matchId);
  const socket = connectSocket(origin, { transports: ['websocket'], auth: { token: tokenB }, autoConnect: false });
  sockets.push(socket); const connected = once(socket, 'connect'); socket.connect(); await connected;
  assert.deepEqual(await socket.timeout(3000).emitWithAck('join_match', matchId), { ok: true });
  const event = once(socket, 'cinemeet_event', { signal: AbortSignal.timeout(5000) });
  await call(tokenA, `/cinemeet/matches/${matchId}/messages`, 'POST', { content: 'Hẹn bạn ở rạp' }, 201);
  assert.equal((await event)[0].payload.content, 'Hẹn bạn ở rạp');
  assert.equal((await call(tokenB, `/cinemeet/matches/${matchId}/messages`))[0].content, 'Hẹn bạn ở rạp');
  await call(tokenC, `/cinemeet/matches/${matchId}/messages`, 'GET', null, 403);
  const invitation = await call(tokenA, `/cinemeet/matches/${matchId}/movie-dates`, 'POST',
    { movieId: movie.toString(), showtimeId: showtime.toString() }, 201);
  const accepted = await call(tokenB, `/cinemeet/matches/${matchId}/movie-dates/${invitation.id}/respond?accept=true`, 'PUT');
  const groupId = accepted.groupBookingSessionId;
  assert.ok(groupId);
  await call(tokenA, `/cinemeet/group-bookings/${groupId}/seats/${seats[0]._id}`, 'POST');
  const urlA = (await call(tokenA, `/cinemeet/group-bookings/${groupId}/payment/vnpay-url`, 'POST')).url;
  await call(tokenB, `/cinemeet/group-bookings/${groupId}/seats/${seats[1]._id}`, 'POST');
  const urlB = (await call(tokenB, `/cinemeet/group-bookings/${groupId}/payment/vnpay-url`, 'POST')).url;
  const settle = async (url, token, seatLabel) => {
    const params = new URL(url).searchParams;
    const callback = sign({ vnp_TxnRef: params.get('vnp_TxnRef'), vnp_Amount: params.get('vnp_Amount'),
      vnp_TmnCode: params.get('vnp_TmnCode'), vnp_ResponseCode: '00', vnp_TransactionStatus: '00',
      vnp_TransactionNo: `TEST-${params.get('vnp_TxnRef')}` });
    const location = await call(null, `/bookings/vnpay-return?${new URLSearchParams(callback)}`, 'GET', null, 302);
    assert.equal(new URL(location).searchParams.get('source'), 'cinemeet');
    const bookingId = new URL(location).searchParams.get('bookingId');
    const detail = await call(token, `/customer/bookings/${bookingId}`);
    assert.equal(detail.status, 'CONFIRMED'); assert.deepEqual(detail.seatLabels, [seatLabel]);
    assert.equal(detail.totalAmount, 120000);
    return bookingId;
  };
  const bookingA = await settle(urlA, tokenA, 'A1');
  await call(tokenB, `/customer/bookings/${bookingA}`, 'GET', null, 403);
  let group = await call(tokenB, `/cinemeet/group-bookings/${groupId}`);
  assert.equal(group.members.find(member => member.customerId === a.id).status, 'PAID');
  assert.equal(group.members.find(member => member.customerId === b.id).status, 'UNPAID');
  await settle(urlB, tokenB, 'A2');
  group = await call(tokenA, `/cinemeet/group-bookings/${groupId}`);
  assert.equal(group.status, 'COMPLETED');
  assert.equal(await Payment.countDocuments({ status: 'PAID' }), 2);
  assert.equal((await call(tokenA, '/customer/bookings/my')).length, 1);
  assert.equal((await call(tokenB, '/customer/bookings/my')).length, 1);
  await call(tokenA, `/cinemeet/matches/${matchId}/close`, 'POST');
  assert.equal((await call(tokenB, '/cinemeet/matches')).length, 0);
  await call(tokenB, `/cinemeet/matches/${matchId}/messages`, 'POST', { content: 'Không còn gửi được' }, 409);
});
