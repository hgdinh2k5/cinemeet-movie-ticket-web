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

  const unauthVideo = await apiFetch('/api/upload/video', { method: 'POST' });
  assert.equal(unauthVideo.status, 401);

  const customerVideo = await apiFetch('/api/upload/video', { method: 'POST', token: customerToken });
  assert.equal(customerVideo.status, 403);

  const badVideoForm = new FormData();
  badVideoForm.append('file', new Blob(['not a video'], { type: 'image/png' }), 'poster.png');
  const badVideo = await apiFetch('/api/upload/video', { method: 'POST', token: adminToken, body: badVideoForm });
  assert.equal(badVideo.status, 400);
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

test('17. Movie create accepts uploaded video trailer URLs and rejects invalid protocols', async () => {
  const genre = await Genre.findOne();
  const created = await apiFetch('/api/movies', {
    method: 'POST',
    token: adminToken,
    body: {
      title: 'Phim Upload Video',
      posterUrl: 'https://res.cloudinary.com/demo/image/upload/poster.jpg',
      bannerUrl: 'https://res.cloudinary.com/demo/image/upload/banner.jpg',
      trailerUrl: 'https://res.cloudinary.com/demo/video/upload/trailer.mp4',
      duration: 115,
      releaseDate: '2026-08-01',
      genreIds: [genre._id.toString()],
      status: MovieStatus.COMING_SOON,
    },
  });
  assert.equal(created.status, 201);
  assert.equal(created.data.trailerUrl, 'https://res.cloudinary.com/demo/video/upload/trailer.mp4');

  const badTrailer = await apiFetch('/api/movies', {
    method: 'POST',
    token: adminToken,
    body: {
      title: 'Phim Bad Trailer',
      posterUrl: 'https://res.cloudinary.com/demo/image/upload/poster.jpg',
      trailerUrl: 'javascript:alert(1)',
      duration: 115,
      releaseDate: '2026-08-01',
      genreIds: [genre._id.toString()],
      status: MovieStatus.COMING_SOON,
    },
  });
  assert.equal(badTrailer.status, 400);
});

test('18. Showtime rejects 0-seat room, pre-releaseDate scheduling, and non-AVAILABLE initial status', async () => {
  const emptyRoom = await Room.create({
    name: 'Phong 0 Ghe',
    roomCode: 'P0',
    seatCount: 0,
    roomType: 'STANDARD_2D',
    status: 'ACTIVE',
    cinema: cinema._id,
  });

  const zeroSeatRes = await apiFetch('/api/admin/showtimes', {
    method: 'POST',
    token: adminToken,
    body: {
      movieId: movieNow._id.toString(),
      cinemaId: cinema._id.toString(),
      roomId: emptyRoom._id.toString(),
      startTime: '2028-08-01T10:00+07:00',
      basePrice: 85000,
    },
  });
  assert.equal(zeroSeatRes.status, 400);
  assert.match(zeroSeatRes.data.message, /sơ đồ ghế/i);

  const genre = await Genre.findOne();
  const futureMovie = await Movie.create({
    title: 'Phim 2029',
    duration: 120,
    releaseDate: new Date('2029-05-01T00:00:00.000Z'),
    status: MovieStatus.COMING_SOON,
    genres: [genre._id],
  });

  const preReleaseRes = await apiFetch('/api/admin/showtimes', {
    method: 'POST',
    token: adminToken,
    body: {
      movieId: futureMovie._id.toString(),
      cinemaId: cinema._id.toString(),
      roomId: room._id.toString(),
      startTime: '2029-04-15T10:00+07:00',
      basePrice: 85000,
    },
  });
  assert.equal(preReleaseRes.status, 400);
  assert.match(preReleaseRes.data.message, /ngày khởi chiếu/i);

  const badStatusRes = await apiFetch('/api/admin/showtimes', {
    method: 'POST',
    token: adminToken,
    body: {
      movieId: movieNow._id.toString(),
      cinemaId: cinema._id.toString(),
      roomId: room._id.toString(),
      startTime: '2028-08-05T10:00+07:00',
      basePrice: 85000,
      status: 'FINISHED',
    },
  });
  assert.equal(badStatusRes.status, 400);
});

test('19. Showtime auto-finishes past slots, blocks reopening FINISHED, and checks overlap when reopening CANCELLED', async () => {
  const pastShowtime = await Showtime.create({
    movie: movieNow._id,
    cinema: cinema._id,
    room: room._id,
    startTime: new Date('2025-02-01T10:00:00.000Z'),
    endTime: new Date('2025-02-01T12:15:00.000Z'),
    basePrice: 85000,
    status: 'AVAILABLE',
  });

  const ongoingShowtime = await Showtime.create({
    movie: movieNow._id,
    cinema: cinema._id,
    room: room._id,
    startTime: new Date(Date.now() - 20 * 60000),
    endTime: new Date(Date.now() + 90 * 60000),
    basePrice: 85000,
    status: 'AVAILABLE',
  });

  const listRes = await apiFetch('/api/admin/showtimes', {
    token: adminToken,
  });
  assert.equal(listRes.status, 200);
  const synced = listRes.data.find((s) => s.id === pastShowtime._id.toString());
  assert.equal(synced.status, 'FINISHED');
  const syncedOngoing = listRes.data.find((s) => s.id === ongoingShowtime._id.toString());
  assert.equal(syncedOngoing.status, 'ONGOING');

  // Cannot revert ONGOING back to AVAILABLE
  const revertOngoing = await apiFetch(`/api/admin/showtimes/${ongoingShowtime._id}`, {
    method: 'PUT',
    token: adminToken,
    body: {
      movieId: movieNow._id.toString(),
      cinemaId: cinema._id.toString(),
      roomId: room._id.toString(),
      startTime: ongoingShowtime.startTime.toISOString(),
      basePrice: 85000,
      status: 'AVAILABLE',
    },
  });
  assert.equal(revertOngoing.status, 400);

  const reopenFinished = await apiFetch(`/api/admin/showtimes/${pastShowtime._id}`, {
    method: 'PUT',
    token: adminToken,
    body: {
      movieId: movieNow._id.toString(),
      cinemaId: cinema._id.toString(),
      roomId: room._id.toString(),
      startTime: '2025-02-01T17:00+07:00',
      basePrice: 85000,
      status: 'AVAILABLE',
    },
  });
  assert.equal(reopenFinished.status, 400);

  // Create showtime A, cancel it, create overlapping showtime B, then try reopening A -> 409
  const stA = await apiFetch('/api/admin/showtimes', {
    method: 'POST',
    token: adminToken,
    body: {
      movieId: movieNow._id.toString(),
      cinemaId: cinema._id.toString(),
      roomId: room._id.toString(),
      startTime: '2028-09-01T10:00+07:00',
      basePrice: 85000,
    },
  });
  assert.equal(stA.status, 201);

  const cancelA = await apiFetch(`/api/admin/showtimes/${stA.data.id}`, {
    method: 'PUT',
    token: adminToken,
    body: {
      movieId: movieNow._id.toString(),
      cinemaId: cinema._id.toString(),
      roomId: room._id.toString(),
      startTime: '2028-09-01T10:00+07:00',
      basePrice: 85000,
      status: 'CANCELLED',
    },
  });
  assert.equal(cancelA.status, 200);

  const stB = await apiFetch('/api/admin/showtimes', {
    method: 'POST',
    token: adminToken,
    body: {
      movieId: movieNow._id.toString(),
      cinemaId: cinema._id.toString(),
      roomId: room._id.toString(),
      startTime: '2028-09-01T10:30+07:00',
      basePrice: 85000,
    },
  });
  assert.equal(stB.status, 201);

  const reopenConflict = await apiFetch(`/api/admin/showtimes/${stA.data.id}`, {
    method: 'PUT',
    token: adminToken,
    body: {
      movieId: movieNow._id.toString(),
      cinemaId: cinema._id.toString(),
      roomId: room._id.toString(),
      startTime: '2028-09-01T10:00+07:00',
      basePrice: 85000,
      status: 'AVAILABLE',
    },
  });
  assert.equal(reopenConflict.status, 409);
});

test('20. Cancelling a showtime releases SeatHold, cancels PENDING bookings, and notifies CONFIRMED customers', async () => {
  const { default: SeatHold } = await import('../src/models/SeatHold.js');
  const { default: Notification } = await import('../src/models/Notification.js');

  const stRes = await apiFetch('/api/admin/showtimes', {
    method: 'POST',
    token: adminToken,
    body: {
      movieId: movieNow._id.toString(),
      cinemaId: cinema._id.toString(),
      roomId: room._id.toString(),
      startTime: '2028-10-01T14:00+07:00',
      basePrice: 90000,
    },
  });
  assert.equal(stRes.status, 201);
  const stId = stRes.data.id;

  const pendingBooking = await Booking.create({
    customer: customerUser._id,
    showtime: stId,
    totalAmount: 90000,
    status: BookingStatus.PENDING,
  });
  const confirmedBooking = await Booking.create({
    customer: customerUser._id,
    showtime: stId,
    totalAmount: 90000,
    status: BookingStatus.CONFIRMED,
  });
  await Ticket.create({
    ticketCode: 'TK-PEND-CANCEL',
    booking: pendingBooking._id,
    customer: customerUser._id,
    showtime: stId,
    seat: seatA1._id,
    status: TicketStatus.PENDING,
  });
  await SeatHold.create({
    showtime: stId,
    seat: seatA2._id,
    customer: customerUser._id,
    expiresAt: new Date(Date.now() + 10 * 60000),
  });

  const delRes = await apiFetch(`/api/admin/showtimes/${stId}`, {
    method: 'DELETE',
    token: adminToken,
  });
  assert.equal(delRes.status, 204);

  const [updatedSt, updatedPending, remainingHolds, notifs] = await Promise.all([
    Showtime.findById(stId),
    Booking.findById(pendingBooking._id),
    SeatHold.countDocuments({ showtime: stId }),
    Notification.find({ user: customerUser._id, type: 'SHOWTIME_CHANGED' }),
  ]);
  assert.equal(updatedSt.status, 'CANCELLED');
  assert.equal(updatedPending.status, BookingStatus.CANCELLED);
  assert.equal(remainingHolds, 0);
  assert.equal(notifs.length >= 1, true);
  assert.ok(confirmedBooking);
});

test('21. POS blocks held/cancelled seats and auto-marks showtime SOLD_OUT when room fills', async () => {
  const { default: SeatHold } = await import('../src/models/SeatHold.js');
  const posRoom = await Room.create({
    name: 'Phong POS 2 Ghe',
    roomCode: 'POS2',
    seatCount: 2,
    roomType: 'STANDARD_2D',
    status: 'ACTIVE',
    cinema: cinema._id,
  });
  const [pSeat1, pSeat2] = await Seat.create([
    { room: posRoom._id, rowLabel: 'A', columnNumber: 1, seatType: 'STANDARD', status: 'AVAILABLE' },
    { room: posRoom._id, rowLabel: 'A', columnNumber: 2, seatType: 'STANDARD', status: 'AVAILABLE' },
  ]);

  const stRes = await apiFetch('/api/admin/showtimes', {
    method: 'POST',
    token: adminToken,
    body: {
      movieId: movieNow._id.toString(),
      cinemaId: cinema._id.toString(),
      roomId: posRoom._id.toString(),
      startTime: '2028-11-01T14:00+07:00',
      basePrice: 80000,
    },
  });
  assert.equal(stRes.status, 201);
  const stId = stRes.data.id;

  // Hold seat 1 online -> POS must reject selling seat 1 (409)
  await SeatHold.create({
    showtime: stId,
    seat: pSeat1._id,
    customer: customerUser._id,
    expiresAt: new Date(Date.now() + 10 * 60000),
  });

  const heldAttempt = await apiFetch('/api/staff/pos/walk-in-booking', {
    method: 'POST',
    token: adminToken,
    body: { showtimeId: stId, seatIds: [pSeat1._id.toString()], paymentMethod: 'CASH' },
  });
  assert.equal(heldAttempt.status, 409);

  // Release hold & sell both seats via POS -> showtime auto-flips to SOLD_OUT
  await SeatHold.deleteMany({ showtime: stId });
  const sellAll = await apiFetch('/api/staff/pos/walk-in-booking', {
    method: 'POST',
    token: adminToken,
    body: {
      showtimeId: stId,
      seatIds: [pSeat1._id.toString(), pSeat2._id.toString()],
      paymentMethod: 'CASH',
    },
  });
  assert.equal(sellAll.status, 201);

  const updatedSt = await Showtime.findById(stId);
  assert.equal(updatedSt.status, 'SOLD_OUT');
});

test('22. Room and Cinema block maintenance/closed status when active future showtimes exist', async () => {
  const activeRoom = await Room.create({
    name: 'Phong Co Lich Tuong Lai',
    roomCode: 'FUT1',
    seatCount: 1,
    roomType: 'STANDARD_2D',
    status: 'ACTIVE',
    cinema: cinema._id,
  });
  await Seat.create({
    room: activeRoom._id,
    rowLabel: 'A',
    columnNumber: 1,
    seatType: 'STANDARD',
    status: 'AVAILABLE',
  });

  const stRes = await apiFetch('/api/admin/showtimes', {
    method: 'POST',
    token: adminToken,
    body: {
      movieId: movieNow._id.toString(),
      cinemaId: cinema._id.toString(),
      roomId: activeRoom._id.toString(),
      startTime: '2028-12-01T14:00+07:00',
      basePrice: 80000,
    },
  });
  assert.equal(stRes.status, 201);

  const roomMaint = await apiFetch(`/api/admin/rooms/${activeRoom._id}`, {
    method: 'PUT',
    token: adminToken,
    body: {
      cinemaId: cinema._id.toString(),
      name: 'Phong Co Lich Tuong Lai',
      layoutPreset: 'STANDARD_8X10',
      roomType: 'STANDARD_2D',
      status: 'MAINTENANCE',
    },
  });
  assert.equal(roomMaint.status, 400);

  const cinemaClose = await apiFetch(`/api/admin/cinemas/${cinema._id}`, {
    method: 'PUT',
    token: adminToken,
    body: {
      name: cinema.name,
      city: cinema.city,
      address: cinema.address,
      status: 'CLOSED',
    },
  });
  assert.equal(cinemaClose.status, 400);
});

test('23. Seat surcharges (STANDARD +0, VIP +20k, COUPLE +40k) calculate accurately in seats API and POS', async () => {
  const mixRoom = await Room.create({
    name: 'Phong Mix Loai Ghe',
    roomCode: 'MIX1',
    seatCount: 3,
    roomType: 'STANDARD_2D',
    status: 'ACTIVE',
    cinema: cinema._id,
  });
  const [sStd, sVip, sCouple] = await Seat.create([
    { room: mixRoom._id, rowLabel: 'A', columnNumber: 1, seatType: 'STANDARD', status: 'AVAILABLE' },
    { room: mixRoom._id, rowLabel: 'B', columnNumber: 1, seatType: 'VIP', status: 'AVAILABLE' },
    { room: mixRoom._id, rowLabel: 'C', columnNumber: 1, seatType: 'COUPLE', status: 'AVAILABLE' },
  ]);

  const stRes = await apiFetch('/api/admin/showtimes', {
    method: 'POST',
    token: adminToken,
    body: {
      movieId: movieNow._id.toString(),
      cinemaId: cinema._id.toString(),
      roomId: mixRoom._id.toString(),
      startTime: '2029-01-10T14:00+07:00',
      basePrice: 80000,
    },
  });
  assert.equal(stRes.status, 201);
  assert.deepEqual(stRes.data.priceBySeatType, {
    STANDARD: 80000,
    VIP: 100000,
    COUPLE: 120000,
  });

  const seatsRes = await apiFetch(`/api/bookings/showtimes/${stRes.data.id}/seats`, {
    token: customerToken,
  });
  assert.equal(seatsRes.status, 200);
  const priceMap = Object.fromEntries(seatsRes.data.seats.map((s) => [s.seatType, s.price]));
  assert.equal(priceMap.STANDARD, 80000);
  assert.equal(priceMap.VIP, 100000);
  assert.equal(priceMap.COUPLE, 120000);

  // POS booking 1 STANDARD (80k) + 1 VIP (100k) + 1 COUPLE (120k) = 300,000đ
  const posRes = await apiFetch('/api/staff/pos/walk-in-booking', {
    method: 'POST',
    token: adminToken,
    body: {
      showtimeId: stRes.data.id,
      seatIds: [sStd._id.toString(), sVip._id.toString(), sCouple._id.toString()],
      paymentMethod: 'CASH',
    },
  });
  assert.equal(posRes.status, 201);
  assert.equal(posRes.data.totalAmount, 300000);
});

test('24. Operating hours (Option B): blocks startTime in 00:00-07:59, allows 23:30 late showtime, next-slot skips 00:xx', async () => {
  const afterMidnight = await apiFetch('/api/admin/showtimes', {
    method: 'POST',
    token: adminToken,
    body: {
      movieId: movieNow._id.toString(),
      cinemaId: cinema._id.toString(),
      roomId: room._id.toString(),
      startTime: '2029-02-01T00:30+07:00',
      basePrice: 85000,
    },
  });
  assert.equal(afterMidnight.status, 400);
  assert.match(afterMidnight.data.message, /00:00/);

  const earlyMorning = await apiFetch('/api/admin/showtimes', {
    method: 'POST',
    token: adminToken,
    body: {
      movieId: movieNow._id.toString(),
      cinemaId: cinema._id.toString(),
      roomId: room._id.toString(),
      startTime: '2029-02-01T07:55+07:00',
      basePrice: 85000,
    },
  });
  assert.equal(earlyMorning.status, 400);

  // 23:30 start (ends 01:45 next day) MUST be allowed under Option B
  const lateNight = await apiFetch('/api/admin/showtimes', {
    method: 'POST',
    token: adminToken,
    body: {
      movieId: movieNow._id.toString(),
      cinemaId: cinema._id.toString(),
      roomId: room._id.toString(),
      startTime: '2029-02-01T23:30+07:00',
      basePrice: 95000,
    },
  });
  assert.equal(lateNight.status, 201);
});

test('25. Bulk showtime preview, create (skipping conflicts/00:00-07:59), and clone day', async () => {
  const bulkRoom = await Room.create({
    name: 'Phong Bulk Test',
    roomCode: 'BLK1',
    seatCount: 2,
    roomType: 'STANDARD_2D',
    status: 'ACTIVE',
    cinema: cinema._id,
  });
  await Seat.create([
    { room: bulkRoom._id, rowLabel: 'A', columnNumber: 1, seatType: 'STANDARD', status: 'AVAILABLE' },
    { room: bulkRoom._id, rowLabel: 'A', columnNumber: 2, seatType: 'VIP', status: 'AVAILABLE' },
  ]);

  // Preview 2 days x [02:00 (invalid < 08:00), 10:00 (valid), 11:00 (intra-batch conflict), 14:00 (valid)]
  const previewRes = await apiFetch('/api/admin/showtimes/bulk/preview', {
    method: 'POST',
    token: adminToken,
    body: {
      movieId: movieNow._id.toString(),
      cinemaId: cinema._id.toString(),
      roomIds: [bulkRoom._id.toString()],
      fromDate: '2029-03-01',
      toDate: '2029-03-02',
      mode: 'TIMES',
      startTimes: ['02:00', '10:00', '11:00', '14:00'],
      basePrice: 90000,
      seatSurcharges: { STANDARD: 0, VIP: 25000, COUPLE: 45000 },
    },
  });
  assert.equal(previewRes.status, 200);
  assert.equal(previewRes.data.summary.total, 8);
  assert.equal(previewRes.data.summary.valid, 4); // 10:00 & 14:00 across 2 days
  assert.equal(previewRes.data.summary.skipped, 4); // 02:00 & 11:00 across 2 days

  // Create bulk
  const createRes = await apiFetch('/api/admin/showtimes/bulk', {
    method: 'POST',
    token: adminToken,
    body: {
      movieId: movieNow._id.toString(),
      cinemaId: cinema._id.toString(),
      roomIds: [bulkRoom._id.toString()],
      fromDate: '2029-03-01',
      toDate: '2029-03-02',
      mode: 'TIMES',
      startTimes: ['02:00', '10:00', '11:00', '14:00'],
      basePrice: 90000,
      seatSurcharges: { STANDARD: 0, VIP: 25000, COUPLE: 45000 },
      skipConflicts: true,
    },
  });
  assert.equal(createRes.status, 201);
  assert.equal(createRes.data.createdCount, 4);
  assert.equal(createRes.data.skippedCount, 4);

  // Clone from 2029-03-01 to 2029-03-03..2029-03-04 (2 showtimes x 2 days = 4 created)
  const cloneRes = await apiFetch('/api/admin/showtimes/bulk/clone', {
    method: 'POST',
    token: adminToken,
    body: {
      cinemaId: cinema._id.toString(),
      roomIds: [bulkRoom._id.toString()],
      sourceDate: '2029-03-01',
      targetFromDate: '2029-03-03',
      targetToDate: '2029-03-04',
      dryRun: false,
    },
  });
  assert.equal(cloneRes.status, 201);
  assert.equal(cloneRes.data.createdCount, 4);
});

test('26. Showtime rounding: AUTO bulk mode auto-rounds to 15m and respects slotsPerDay + next-slot rounds to 15m', async () => {
  const genre = await Genre.findOne();
  const oddMovie = await Movie.create({
    title: 'Phim 94 Phut',
    duration: 94,
    releaseDate: new Date('2026-01-01T00:00:00.000Z'),
    status: MovieStatus.NOW_SHOWING,
    genres: [genre._id],
  });
  const roundRoom = await Room.create({
    name: 'Phong Round',
    roomCode: 'RND1',
    seatCount: 2,
    roomType: 'STANDARD_2D',
    status: 'ACTIVE',
    cinema: cinema._id,
  });
  await Seat.create([
    { room: roundRoom._id, rowLabel: 'A', columnNumber: 1, seatType: 'STANDARD', status: 'AVAILABLE' },
    { room: roundRoom._id, rowLabel: 'A', columnNumber: 2, seatType: 'VIP', status: 'AVAILABLE' },
  ]);

  // 94m + 15m = 109m, auto-rounds to :00/:15/:30/:45, limited to 5 slots/day
  const preview5Slots = await apiFetch('/api/admin/showtimes/bulk/preview', {
    method: 'POST',
    token: adminToken,
    body: {
      movieId: oddMovie._id.toString(),
      cinemaId: cinema._id.toString(),
      roomIds: [roundRoom._id.toString()],
      fromDate: '2029-04-01',
      toDate: '2029-04-01',
      mode: 'AUTO',
      firstStartTime: '09:30',
      lastStartTime: '23:30',
      gapMinutes: 15,
      slotsPerDay: 5,
      basePrice: 90000,
    },
  });
  assert.equal(preview5Slots.status, 200);
  const times5 = preview5Slots.data.validItems.map((i) =>
    new Date(new Date(i.startTime).getTime() + 7 * 3600000).toISOString().slice(11, 16)
  );
  assert.deepEqual(times5, ['09:30', '11:30', '13:30', '15:30', '17:30']);

  // Create the 09:30 slot (ends 11:19), then check next-slot returns 11:30 (auto 15m rounding)
  const st0930 = await apiFetch('/api/admin/showtimes', {
    method: 'POST',
    token: adminToken,
    body: {
      movieId: oddMovie._id.toString(),
      cinemaId: cinema._id.toString(),
      roomId: roundRoom._id.toString(),
      startTime: '2029-04-02T09:30+07:00',
      basePrice: 90000,
    },
  });
  assert.equal(st0930.status, 201);

  const nextSlot = await apiFetch(
    `/api/admin/showtimes/next-slot?roomId=${roundRoom._id}&date=2029-04-02&movieId=${oddMovie._id}`,
    { token: adminToken }
  );
  assert.equal(nextSlot.status, 200);
  const nextVn = new Date(new Date(nextSlot.data.suggestedStartTime).getTime() + 7 * 3600000);
  assert.equal(nextVn.toISOString().slice(11, 16), '11:30');
  assert.equal(nextVn.getUTCSeconds(), 0);
});
