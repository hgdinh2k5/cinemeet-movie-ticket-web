import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import app from '../src/app.js';
import User from '../src/models/User.js';
import Admin from '../src/models/Admin.js';
import Customer from '../src/models/Customer.js';
import Cinema from '../src/models/Cinema.js';
import Room from '../src/models/Room.js';
import Seat from '../src/models/Seat.js';
import Genre from '../src/models/Genre.js';
import Movie from '../src/models/Movie.js';
import Showtime from '../src/models/Showtime.js';
import Booking from '../src/models/Booking.js';
import Ticket from '../src/models/Ticket.js';
import { generateToken } from '../src/utils/jwt.util.js';
import { parseVietnamDateTime } from '../src/utils/dateFilter.util.js';
import { AccountStatus, BookingStatus, MovieStatus, Role, TicketStatus } from '../src/constants/enums.js';

let mongoServer;
let httpServer;
let baseUrl;
let adminToken;
let customerToken;
let cinema;
let room;
let seatA1;
let seatA2;
let movieNow;
let movieEnded;
let customerUser;

const apiFetch = async (path, { method = 'GET', token, body, headers = {} } = {}) => {
  const reqHeaders = { ...headers };
  if (token) reqHeaders.Authorization = `Bearer ${token}`;
  let payload = body;
  if (body && !(body instanceof FormData) && typeof body === 'object') {
    reqHeaders['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: reqHeaders,
    body: payload,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: res.status, data: json };
};

test.before(async () => {
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-key-for-admin-critical-fixes-123456';
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  await User.syncIndexes();

  const admin = await Admin.create({
    email: 'admin@test.local',
    fullName: 'Test Admin',
    passwordHash: 'hash',
    role: Role.ADMIN,
    status: AccountStatus.ACTIVE,
  });
  customerUser = await Customer.create({
    email: 'user+special(1)@test.local',
    fullName: 'Nguyen Van A',
    phoneNumber: '0901234567',
    passwordHash: 'hash',
    role: Role.CUSTOMER,
    status: AccountStatus.ACTIVE,
  });
  adminToken = generateToken(admin);
  customerToken = generateToken(customerUser);

  cinema = await Cinema.create({
    name: 'CineMax Q1',
    city: 'TP.HCM',
    address: '123 Le Loi',
    status: 'ACTIVE',
  });
  room = await Room.create({
    name: 'Phong 1',
    roomCode: 'P1',
    seatCount: 10,
    roomType: 'STANDARD_2D',
    status: 'ACTIVE',
    cinema: cinema._id,
  });
  [seatA1, seatA2] = await Seat.create([
    { room: room._id, rowLabel: 'A', columnNumber: 1, seatType: 'STANDARD', status: 'AVAILABLE' },
    { room: room._id, rowLabel: 'A', columnNumber: 2, seatType: 'STANDARD', status: 'AVAILABLE' },
  ]);

  const genre = await Genre.create({ name: 'Action' });
  [movieNow, movieEnded] = await Movie.create([
    {
      title: 'Phim Dang Chieu',
      duration: 120,
      releaseDate: new Date('2026-05-01T00:00:00.000Z'),
      status: MovieStatus.NOW_SHOWING,
      genres: [genre._id],
    },
    {
      title: 'Phim Da Ngung',
      duration: 100,
      releaseDate: new Date('2025-01-01T00:00:00.000Z'),
      status: MovieStatus.ENDED,
      genres: [genre._id],
    },
  ]);

  httpServer = http.createServer(app);
  await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
  const { port } = httpServer.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

test.after(async () => {
  if (httpServer) await new Promise((resolve) => httpServer.close(resolve));
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

test('1. Security: /api/upload requires ADMIN and rejects non-image files', async () => {
  const unauth = await apiFetch('/api/upload', { method: 'POST' });
  assert.equal(unauth.status, 401);

  const asCustomer = await apiFetch('/api/upload', { method: 'POST', token: customerToken });
  assert.equal(asCustomer.status, 403);

  const form = new FormData();
  form.append('file', new Blob(['not an image'], { type: 'text/plain' }), 'evil.txt');
  const badFile = await apiFetch('/api/upload', { method: 'POST', token: adminToken, body: form });
  assert.equal(badFile.status, 400);
});

test('2. Security: /api/movies/search?adminContext=true only shows ENDED movies to ADMIN', async () => {
  const anon = await apiFetch('/api/movies/search?adminContext=true&size=20');
  assert.equal(anon.status, 200);
  assert.equal(anon.data.content.some((m) => m.status === MovieStatus.ENDED), false);

  const asCustomer = await apiFetch('/api/movies/search?adminContext=true&size=20', {
    token: customerToken,
  });
  assert.equal(asCustomer.status, 200);
  assert.equal(asCustomer.data.content.some((m) => m.status === MovieStatus.ENDED), false);

  const asAdmin = await apiFetch('/api/movies/search?adminContext=true&size=20', {
    token: adminToken,
  });
  assert.equal(asAdmin.status, 200);
  assert.equal(asAdmin.data.content.some((m) => m.status === MovieStatus.ENDED), true);
});

test('3. Employee: creating multiple employees without phoneNumber does not hit MongoDB E11000', async () => {
  const emp1 = await apiFetch('/api/admin/employees', {
    method: 'POST',
    token: adminToken,
    body: {
      email: 'staff1@test.local',
      fullName: 'Staff One',
      password: 'Password123',
      phoneNumber: null,
      role: Role.STAFF,
      cinemaId: cinema._id.toString(),
    },
  });
  assert.equal(emp1.status, 201);

  const emp2 = await apiFetch('/api/admin/employees', {
    method: 'POST',
    token: adminToken,
    body: {
      email: 'staff2@test.local',
      fullName: 'Staff Two',
      password: 'Password123',
      phoneNumber: '',
      role: Role.STAFF,
      cinemaId: cinema._id.toString(),
    },
  });
  assert.equal(emp2.status, 201);
});

test('4. Customer admin: special regex chars do not 500 and LOCKED/BLOCKED filter works', async () => {
  const special = await apiFetch('/api/admin/customers?search=user%2Bspecial(1)[test', {
    token: adminToken,
  });
  assert.equal(special.status, 200);
  assert.equal(Array.isArray(special.data), true);

  const blockRes = await apiFetch(`/api/admin/customers/${customerUser._id}/block`, {
    method: 'PUT',
    token: adminToken,
  });
  assert.equal(blockRes.status, 200);

  const byLocked = await apiFetch('/api/admin/customers?status=LOCKED', { token: adminToken });
  assert.equal(byLocked.status, 200);
  assert.equal(byLocked.data.length, 1);
  assert.equal(byLocked.data[0].status, AccountStatus.LOCKED);

  const byBlockedAlias = await apiFetch('/api/admin/customers?status=BLOCKED', { token: adminToken });
  assert.equal(byBlockedAlias.status, 200);
  assert.equal(byBlockedAlias.data.length, 1);
});

test('5. Timezone: Vietnam datetime parsing works for Showtime locked edits and Vouchers', async () => {
  const parsed = parseVietnamDateTime('2026-06-15T14:30');
  assert.equal(parsed.toISOString(), '2026-06-15T07:30:00.000Z');

  // Create a locked showtime with seconds in startTime
  const futureStart = new Date(Date.now() + 48 * 60 * 60 * 1000);
  futureStart.setSeconds(30, 500);
  const st = await Showtime.create({
    movie: movieNow._id,
    cinema: cinema._id,
    room: room._id,
    startTime: futureStart,
    endTime: new Date(futureStart.getTime() + 135 * 60 * 1000),
    basePrice: 85000,
    status: 'AVAILABLE',
  });
  await Booking.create({
    customer: customerUser._id,
    showtime: st._id,
    totalAmount: 170000,
    status: BookingStatus.CONFIRMED,
    bookingDate: new Date('2026-06-15T08:00:00.000Z'),
  });

  // Simulate frontend sending VN minute-precision datetime-local string
  const vnShifted = new Date(futureStart.getTime() + 7 * 60 * 60 * 1000);
  const vnInput = vnShifted.toISOString().slice(0, 16);

  const updateRes = await apiFetch(`/api/admin/showtimes/${st._id}`, {
    method: 'PUT',
    token: adminToken,
    body: {
      movieId: movieNow._id.toString(),
      cinemaId: cinema._id.toString(),
      roomId: room._id.toString(),
      startTime: vnInput,
      basePrice: 95000,
      status: 'AVAILABLE',
    },
  });
  assert.equal(updateRes.status, 200);
  assert.equal(updateRes.data.basePrice, 95000);

  // Voucher Vietnam time consistency
  const voucherRes = await apiFetch('/api/admin/vouchers', {
    method: 'POST',
    token: adminToken,
    body: {
      name: 'Summer Sale',
      code: 'SUMMER20',
      voucherType: 'PERCENT_DISCOUNT',
      discountPercent: 20,
      startTime: '2026-06-01T08:00',
      endTime: '2026-06-30T23:59',
    },
  });
  assert.equal(voucherRes.status, 200);
  assert.equal(voucherRes.data.startTime, '2026-06-01T01:00:00.000Z');
  assert.equal(voucherRes.data.endTime, '2026-06-30T16:59:00.000Z');
});

test('6. Admin Bookings API returns real MongoDB overview, by-movie, trend, and bookings list', async () => {
  const showtime = await Showtime.create({
    movie: movieNow._id,
    cinema: cinema._id,
    room: room._id,
    startTime: new Date('2026-05-10T12:00:00.000Z'), // 19:00 VN
    endTime: new Date('2026-05-10T14:15:00.000Z'),
    basePrice: 90000,
    status: 'AVAILABLE',
  });
  const booking = await Booking.create({
    customer: customerUser._id,
    showtime: showtime._id,
    totalAmount: 180000,
    status: BookingStatus.CONFIRMED,
    bookingDate: new Date('2026-05-10T05:00:00.000Z'), // 12:00 VN on 10/05/2026
  });
  await Ticket.create([
    {
      ticketCode: 'TK-1',
      confirmationCode: 'CNF-001',
      booking: booking._id,
      customer: customerUser._id,
      showtime: showtime._id,
      seat: seatA1._id,
      status: TicketStatus.CONFIRMED,
    },
    {
      ticketCode: 'TK-2',
      confirmationCode: 'CNF-001',
      booking: booking._id,
      customer: customerUser._id,
      showtime: showtime._id,
      seat: seatA2._id,
      status: TicketStatus.CONFIRMED,
    },
  ]);

  const forbidden = await apiFetch('/api/admin/bookings/overview?filterType=MONTH&year=2026&month=5', {
    token: customerToken,
  });
  assert.equal(forbidden.status, 403);

  const overview = await apiFetch('/api/admin/bookings/overview?filterType=MONTH&year=2026&month=5', {
    token: adminToken,
  });
  assert.equal(overview.status, 200);
  assert.equal(overview.data.totalTicketsSold, 2);
  assert.equal(overview.data.totalRevenue, 180000);
  assert.equal(overview.data.fillRate, 20); // 2 of 10 seats

  const byMovie = await apiFetch('/api/admin/bookings/by-movie?filterType=MONTH&year=2026&month=5', {
    token: adminToken,
  });
  assert.equal(byMovie.status, 200);
  assert.equal(byMovie.data.length, 1);
  assert.equal(byMovie.data[0].movieTitle, 'Phim Dang Chieu');
  assert.equal(byMovie.data[0].ticketCount, 2);

  const trend = await apiFetch('/api/admin/bookings/trend?filterType=MONTH&year=2026&month=5', {
    token: adminToken,
  });
  assert.equal(trend.status, 200);
  assert.equal(trend.data.length, 31);
  assert.equal(trend.data[9].label, '10');
  assert.equal(trend.data[9].ticketCount, 2);

  const list = await apiFetch('/api/admin/bookings?filterType=MONTH&year=2026&month=5', {
    token: adminToken,
  });
  assert.equal(list.status, 200);
  assert.equal(list.data.length, 1);
  assert.equal(list.data[0].bookingCode, 'CNF-001');
  assert.deepEqual(list.data[0].seatLabels, ['A1', 'A2']);
  assert.equal(list.data[0].createdAt, '2026-05-10T05:00:00.000Z');
});

test('7. Cinema delete prevents orphan data and allows deleting empty cinema', async () => {
  const blocked = await apiFetch(`/api/admin/cinemas/${cinema._id}`, {
    method: 'DELETE',
    token: adminToken,
  });
  assert.equal(blocked.status, 400);

  const emptyCinemaRes = await apiFetch('/api/admin/cinemas', {
    method: 'POST',
    token: adminToken,
    body: { name: 'Empty Cinema', city: 'HN', address: '1 Trang Tien', phoneNumber: '0241234567' },
  });
  assert.equal(emptyCinemaRes.status, 201);

  const deleted = await apiFetch(`/api/admin/cinemas/${emptyCinemaRes.data.id}`, {
    method: 'DELETE',
    token: adminToken,
  });
  assert.equal(deleted.status, 204);
});

test('8. Room with past showtimes locks layout changes to preserve ticket seat references', async () => {
  const pastRoomRes = await apiFetch('/api/admin/rooms', {
    method: 'POST',
    token: adminToken,
    body: {
      cinemaId: cinema._id.toString(),
      name: 'Phong Qua Khu',
      layoutPreset: 'STANDARD_8X10',
      roomType: 'STANDARD_2D',
      status: 'ACTIVE',
    },
  });
  assert.equal(pastRoomRes.status, 201);
  const pastRoomId = pastRoomRes.data.id;

  await Showtime.create({
    movie: movieNow._id,
    cinema: cinema._id,
    room: pastRoomId,
    startTime: new Date('2025-01-01T10:00:00.000Z'),
    endTime: new Date('2025-01-01T12:15:00.000Z'),
    basePrice: 80000,
    status: 'FINISHED',
  });

  const layoutChange = await apiFetch(`/api/admin/rooms/${pastRoomId}`, {
    method: 'PUT',
    token: adminToken,
    body: {
      cinemaId: cinema._id.toString(),
      name: 'Phong Qua Khu',
      layoutPreset: 'VIP_10X12',
      roomType: 'PREMIUM_3D',
      status: 'ACTIVE',
    },
  });
  assert.equal(layoutChange.status, 400);

  const renameOnly = await apiFetch(`/api/admin/rooms/${pastRoomId}`, {
    method: 'PUT',
    token: adminToken,
    body: {
      cinemaId: cinema._id.toString(),
      name: 'Phong Qua Khu Moi',
      layoutPreset: 'STANDARD_8X10',
      roomType: 'STANDARD_2D',
      status: 'MAINTENANCE',
    },
  });
  assert.equal(renameOnly.status, 200);
  assert.equal(renameOnly.data.hasShowtimes, true);
});

test('9. Movie search by invalid id returns 0 results and valid ObjectId matches exact movie', async () => {
  const invalid = await apiFetch('/api/movies/search?adminContext=true&id=not-an-object-id', {
    token: adminToken,
  });
  assert.equal(invalid.status, 200);
  assert.equal(invalid.data.content.length, 0);

  const valid = await apiFetch(`/api/movies/search?adminContext=true&id=${movieNow._id}`, {
    token: adminToken,
  });
  assert.equal(valid.status, 200);
  assert.equal(valid.data.content.length, 1);
  assert.equal(valid.data.content[0].id, movieNow._id.toString());
});

test('10. Dashboard validates CUSTOM dates and returns 12 calendar months for YEAR', async () => {
  const badCustom = await apiFetch('/api/admin/dashboard/overview?period=CUSTOM&fromDate=bad&toDate=2026-05-01', {
    token: adminToken,
  });
  assert.equal(badCustom.status, 400);

  const yearCharts = await apiFetch('/api/admin/dashboard/charts?period=YEAR', {
    token: adminToken,
  });
  assert.equal(yearCharts.status, 200);
  assert.equal(yearCharts.data.monthlyRevenue.length, 12);
  assert.equal(yearCharts.data.monthlyRevenue[0].month, 1);
  assert.equal(yearCharts.data.monthlyRevenue[11].month, 12);
});

test('11. Voucher blocks activating expired voucher and validates inputs', async () => {
  const badVoucher = await apiFetch('/api/admin/vouchers', {
    method: 'POST',
    token: adminToken,
    body: { name: '', code: 'BAD', voucherType: 'PERCENT_DISCOUNT', discountPercent: 200 },
  });
  assert.equal(badVoucher.status, 400);

  const expiredCreate = await apiFetch('/api/admin/vouchers', {
    method: 'POST',
    token: adminToken,
    body: {
      name: 'Expired Promo',
      code: 'OLD2020',
      voucherType: 'PERCENT_DISCOUNT',
      discountPercent: 10,
      startTime: '2020-01-01T00:00',
      endTime: '2020-01-02T00:00',
    },
  });
  assert.equal(expiredCreate.status, 200);

  const activateExpired = await apiFetch(`/api/admin/vouchers/${expiredCreate.data.id}/activate`, {
    method: 'PATCH',
    token: adminToken,
  });
  assert.equal(activateExpired.status, 400);
});

test('12. Combo returns empty array (200), validates price, and returns action on delete', async () => {
  const emptyList = await apiFetch('/api/combos', { token: adminToken });
  assert.equal(emptyList.status, 200);
  assert.deepEqual(emptyList.data, []);

  const invalidPrice = await apiFetch('/api/combos', {
    method: 'POST',
    token: adminToken,
    body: { name: 'Bad Combo', price: '' },
  });
  assert.equal(invalidPrice.status, 400);

  const created = await apiFetch('/api/combos', {
    method: 'POST',
    token: adminToken,
    body: { name: 'Combo Bap Nuoc', price: 75000, category: 'COMBO', size: 'M' },
  });
  assert.equal(created.status, 200);

  const delRes = await apiFetch(`/api/combos/${created.data.id}`, {
    method: 'DELETE',
    token: adminToken,
  });
  assert.equal(delRes.status, 200);
  assert.equal(delRes.data.action, 'DELETED');
});

test('13. Admin Bookings API handles QUARTER, YEAR, status filter, and empty periods', async () => {
  const emptyOverview = await apiFetch('/api/admin/bookings/overview?filterType=YEAR&year=2024', {
    token: adminToken,
  });
  assert.equal(emptyOverview.status, 200);
  assert.equal(emptyOverview.data.totalTicketsSold, 0);
  assert.equal(emptyOverview.data.totalRevenue, 0);
  assert.equal(emptyOverview.data.fillRate, 0);

  const quarterTrend = await apiFetch('/api/admin/bookings/trend?filterType=QUARTER&year=2026&quarter=2', {
    token: adminToken,
  });
  assert.equal(quarterTrend.status, 200);
  assert.equal(quarterTrend.data.length, 3);
  assert.equal(quarterTrend.data[0].label, 'Tháng 4');
  assert.equal(quarterTrend.data[1].label, 'Tháng 5');
  assert.equal(quarterTrend.data[1].ticketCount, 2);

  const yearTrend = await apiFetch('/api/admin/bookings/trend?filterType=YEAR&year=2026', {
    token: adminToken,
  });
  assert.equal(yearTrend.status, 200);
  assert.equal(yearTrend.data.length, 12);
  assert.equal(yearTrend.data[4].label, 'T5');
  assert.equal(yearTrend.data[4].ticketCount, 2);

  const cancelledOnly = await apiFetch('/api/admin/bookings?filterType=MONTH&year=2026&month=5&status=CANCELLED', {
    token: adminToken,
  });
  assert.equal(cancelledOnly.status, 200);
  assert.equal(cancelledOnly.data.length, 0);
});

test('14. Employee update clearing phoneNumber to null/empty succeeds and evicts dashboard cache', async () => {
  const beforeDash = await apiFetch('/api/admin/dashboard/overview?period=TODAY', {
    token: adminToken,
  });
  assert.equal(beforeDash.status, 200);
  const beforeEmployees = beforeDash.data.totalEmployees;

  const created = await apiFetch('/api/admin/employees', {
    method: 'POST',
    token: adminToken,
    body: {
      email: 'staff3@test.local',
      fullName: 'Staff Three',
      password: 'Password123',
      phoneNumber: '0988777666',
      role: Role.STAFF,
      cinemaId: cinema._id.toString(),
    },
  });
  assert.equal(created.status, 201);

  const afterCreateDash = await apiFetch('/api/admin/dashboard/overview?period=TODAY', {
    token: adminToken,
  });
  assert.equal(afterCreateDash.data.totalEmployees, beforeEmployees + 1);

  // Clearing phoneNumber via PUT should unset it without triggering E11000 against staff1/staff2
  const cleared = await apiFetch(`/api/admin/employees/${created.data.id}`, {
    method: 'PUT',
    token: adminToken,
    body: {
      email: 'staff3@test.local',
      fullName: 'Staff Three Updated',
      phoneNumber: null,
      role: Role.STAFF,
      cinemaId: cinema._id.toString(),
    },
  });
  assert.equal(cleared.status, 200);
  assert.equal(cleared.data.phoneNumber, null);

  const delEmp = await apiFetch(`/api/admin/employees/${created.data.id}`, {
    method: 'DELETE',
    token: adminToken,
  });
  assert.equal(delEmp.status, 204);

  const afterDeleteDash = await apiFetch('/api/admin/dashboard/overview?period=TODAY', {
    token: adminToken,
  });
  assert.equal(afterDeleteDash.data.totalEmployees, beforeEmployees);
});

test('15. Combo delete soft-deactivates when referenced in BookingCombo', async () => {
  const { default: BookingCombo } = await import('../src/models/BookingCombo.js');
  const created = await apiFetch('/api/combos', {
    method: 'POST',
    token: adminToken,
    body: { name: 'Ordered Combo', price: 99000, category: 'COMBO', size: 'L' },
  });
  assert.equal(created.status, 200);

  await BookingCombo.create({
    combo: created.data.id,
    quantity: 1,
    unitPrice: 99000,
    price: 99000,
    totalPrice: 99000,
    booking: new mongoose.Types.ObjectId(),
  });

  const delRes = await apiFetch(`/api/combos/${created.data.id}`, {
    method: 'DELETE',
    token: adminToken,
  });
  assert.equal(delRes.status, 200);
  assert.equal(delRes.data.action, 'DEACTIVATED');

  const fetched = await apiFetch(`/api/combos/${created.data.id}`, { token: adminToken });
  assert.equal(fetched.status, 200);
  assert.equal(fetched.data.isActive, false);
});

test('16. Showtime rejects past startTime (400) and overlapping slot (409)', async () => {
  const pastRes = await apiFetch('/api/admin/showtimes', {
    method: 'POST',
    token: adminToken,
    body: {
      movieId: movieNow._id.toString(),
      cinemaId: cinema._id.toString(),
      roomId: room._id.toString(),
      startTime: '2020-01-01T10:00+07:00',
      basePrice: 85000,
    },
  });
  assert.equal(pastRes.status, 400);

  const firstRes = await apiFetch('/api/admin/showtimes', {
    method: 'POST',
    token: adminToken,
    body: {
      movieId: movieNow._id.toString(),
      cinemaId: cinema._id.toString(),
      roomId: room._id.toString(),
      startTime: '2028-07-01T14:00+07:00',
      basePrice: 85000,
    },
  });
  assert.equal(firstRes.status, 201);

  // Overlaps within movie duration + 15m cleaning buffer (14:00 + 135m = 16:15)
  const overlapRes = await apiFetch('/api/admin/showtimes', {
    method: 'POST',
    token: adminToken,
    body: {
      movieId: movieNow._id.toString(),
      cinemaId: cinema._id.toString(),
      roomId: room._id.toString(),
      startTime: '2028-07-01T16:05+07:00',
      basePrice: 85000,
    },
  });
  assert.equal(overlapRes.status, 409);
});
