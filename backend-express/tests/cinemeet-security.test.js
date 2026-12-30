import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { io as connectSocket } from 'socket.io-client';
import app from '../src/app.js';
import { initSocket } from '../src/config/socket.js';
import Customer from '../src/models/Customer.js';
import Match from '../src/models/Match.js';
import GroupBookingSession from '../src/models/GroupBookingSession.js';

test('client payment aliases cannot set PAID and socket rooms require membership', async (t) => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'cinemeet-test-secret';
  const customerId = new mongoose.Types.ObjectId();
  const outsiderId = new mongoose.Types.ObjectId();
  const matchId = new mongoose.Types.ObjectId().toString();
  const groupId = new mongoose.Types.ObjectId().toString();
  const findOne = Customer.findOne;
  const matchExists = Match.exists;
  const groupExists = GroupBookingSession.exists;
  Customer.findOne = (filter) => ({ select: async () => ({
    _id: filter.email === 'test@example.com' ? customerId : outsiderId,
  }) });
  Match.exists = async (filter) => filter._id === matchId &&
    filter.$or.some((condition) => String(condition.customerA || condition.customerB) === String(customerId))
    ? { _id: matchId } : null;
  GroupBookingSession.exists = async (filter) => filter._id === groupId ? null : null;

  const server = http.createServer(app);
  const socketServer = initSocket(server);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  t.after(async () => {
    Customer.findOne = findOne;
    Match.exists = matchExists;
    GroupBookingSession.exists = groupExists;
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
    await new Promise((resolve) => socketServer.close(resolve));
    await new Promise((resolve) => server.close(resolve));
  });

  const token = jwt.sign({ sub: 'test@example.com', role: 'CUSTOMER' }, process.env.JWT_SECRET);
  const invalidCallback = await fetch(`${url}/api/cinemeet/group-bookings/vnpay-ipn?vnp_SecureHash=bad`);
  assert.equal(invalidCallback.status, 200);
  assert.equal((await invalidCallback.json()).RspCode, '97');
  for (const path of [`/api/cinemeet/groups/${groupId}/payment`,
    `/api/cinemeet/group-bookings/${groupId}/payment?status=PAID`]) {
    const response = await fetch(`${url}${path}`, { method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'PAID' }) });
    assert.equal(response.status, 404);
  }

  const anonymous = connectSocket(url, { transports: ['websocket'], reconnection: false });
  const authError = await new Promise((resolve) => anonymous.on('connect_error', resolve));
  assert.match(authError.message, /đăng nhập/);
  anonymous.disconnect();

  const socket = connectSocket(url, { transports: ['websocket'], reconnection: false,
    auth: { token } });
  await new Promise((resolve) => socket.on('connect', resolve));
  t.after(() => socket.disconnect());
  const join = (event, id) => new Promise((resolve) => socket.emit(event, id, resolve));
  assert.ok((await join('join_match', 'bad-id')).error);
  assert.ok((await join('join_group', groupId)).error);
  assert.deepEqual(await join('join_match', matchId), { ok: true });
  assert.deepEqual(await join('leave_match', matchId), { ok: true });

  const outsiderToken = jwt.sign({ sub: 'outsider@example.com', role: 'CUSTOMER' }, process.env.JWT_SECRET);
  const outsider = connectSocket(url, { transports: ['websocket'], reconnection: false,
    auth: { token: outsiderToken } });
  await new Promise((resolve) => outsider.on('connect', resolve));
  t.after(() => outsider.disconnect());
  const forbidden = await new Promise((resolve) => outsider.emit('join_match', matchId, resolve));
  assert.ok(forbidden.error);
});
