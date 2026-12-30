import 'dotenv/config';
import mongoose from 'mongoose';
import Cinema from '../models/Cinema.js';
import Room from '../models/Room.js';
import Seat from '../models/Seat.js';
import Movie from '../models/Movie.js';
import Showtime from '../models/Showtime.js';
import { CinemaStatus, RoomStatus, RoomType, SeatStatus, MovieStatus, ShowtimeStatus } from '../constants/enums.js';

// Các địa chỉ là dữ liệu mẫu cho môi trường phát triển.
const branches = [
  ['CineMeet Bình Thạnh', '208 Nguyễn Hữu Cảnh, phường 22, Bình Thạnh, TP. Hồ Chí Minh'],
  ['CineMeet Tân Bình', '130 Cộng Hòa, phường 4, Tân Bình, TP. Hồ Chí Minh'],
  ['CineMeet Phú Nhuận', '123 Phan Xích Long, phường 2, Phú Nhuận, TP. Hồ Chí Minh'],
  ['CineMeet Bình Tân', '1 Đường số 17A, Bình Trị Đông B, Bình Tân, TP. Hồ Chí Minh'],
  ['CineMeet Quận 3', '45 Nguyễn Thị Minh Khai, phường Bến Nghé, Quận 3, TP. Hồ Chí Minh'],
  ['CineMeet Quận 5', '1 Sư Vạn Hạnh, phường 12, Quận 5, TP. Hồ Chí Minh'],
];
const layouts = [
  { name: 'Tiêu chuẩn', preset: 'STANDARD_8X10', type: RoomType.STANDARD_2D, rows: 8, cols: 10 },
  { name: 'VIP', preset: 'VIP_10X12', type: RoomType.PREMIUM_3D, rows: 10, cols: 12 },
  { name: 'IMAX', preset: 'IMAX_12X14', type: RoomType.IMAX, rows: 12, cols: 14 },
  { name: 'Sweetbox', preset: 'STANDARD_8X10', type: RoomType.COUPLE_ROOM, rows: 8, cols: 10 },
];
function layoutSeats(layout) {
  const seats = [];
  for (let r = 0; r < layout.rows; r++) {
    const row = String.fromCharCode(65 + r);
    for (let col = 1; col <= layout.cols; col++) {
      const aisle = col === Math.floor(layout.cols / 2);
      const type = aisle ? 'AISLE' : r === layout.rows - 1 ? 'COUPLE'
        : r >= 2 && r < layout.rows - 2 && col > 2 && col < layout.cols - 1 ? 'VIP' : 'STANDARD';
      seats.push({ row, col, type, seatCode: aisle ? '' : row + col });
    }
  }
  return seats;
}
const MIN = 60000, DAY = 86400000, CLEAN = 15 * MIN;
const vnDate = d => new Date(+d + 7 * 3600000).toISOString().slice(0, 10);

async function main() {
  if (!process.env.MONGODB_URI) throw new Error('Thiếu cấu hình MongoDB');
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
  const movies = await Movie.find({ status: { $in: [MovieStatus.NOW_SHOWING, MovieStatus.COMING_SOON] }, duration: { $gt: 0 } })
    .sort({ title: 1, _id: 1 }).lean();
  const results = [];
  for (let b = 0; b < branches.length; b++) {
    const [name, address] = branches[b];
    const cinema = await Cinema.findOneAndUpdate({ name }, {
      $setOnInsert: { name, address, city: 'TP. Hồ Chí Minh', status: CinemaStatus.ACTIVE },
    }, { upsert: true, returnDocument: 'after', runValidators: true });
    if (cinema.status !== CinemaStatus.ACTIVE) {
      console.warn('Bỏ qua rạp không hoạt động:', name);
      continue;
    }
    const rooms = [];
    for (let r = 0; r < layouts.length; r++) {
      const layout = layouts[r], seats = layoutSeats(layout);
      const sellable = seats.filter(s => s.type !== 'AISLE');
      const roomCode = 'CM-' + String(b + 1).padStart(2, '0') + '-P0' + (r + 1);
      const room = await Room.findOneAndUpdate({ cinema: cinema._id, roomCode }, { $setOnInsert: {
        cinema: cinema._id, roomCode, name: 'Phòng ' + (r + 1) + ' ' + layout.name,
        layoutPreset: layout.preset, roomType: layout.type, status: RoomStatus.ACTIVE,
        seats, seatCount: sellable.length,
      } }, { upsert: true, returnDocument: 'after', runValidators: true });
      if (room.status !== RoomStatus.ACTIVE) continue;
      // Mirror the stored layout into Seat documents used by booking.
      const physical = room.seats.filter(s => s.type !== 'AISLE');
      if (physical.length) await Seat.bulkWrite(physical.map(s => ({ updateOne: {
        filter: { room: room._id, rowLabel: s.row, columnNumber: s.col },
        update: { $setOnInsert: { seatType: s.type, status: SeatStatus.AVAILABLE } }, upsert: true,
      } })));
      rooms.push(room);
    }
    if (!rooms.length) continue;
    const now = new Date();
    const midnight = +new Date(vnDate(now) + 'T00:00:00+07:00');
    const horizon = midnight + 90 * DAY;
    const shows = await Showtime.find({ room: { $in: rooms.map(r => r._id) },
      status: { $ne: ShowtimeStatus.CANCELLED }, startTime: { $lt: new Date(horizon) },
      endTime: { $gt: new Date(+now - CLEAN) } }).lean();
    const occupied = new Map(rooms.map(r => [String(r._id), []]));
    for (const s of shows) occupied.get(String(s.room))?.push([+s.startTime, +s.endTime + CLEAN]);
    const covered = new Set(shows.filter(s => s.status === ShowtimeStatus.AVAILABLE && +s.startTime > +now).map(s => String(s.movie)));
    const additions = [];
    for (let i = 0; i < movies.length; i++) {
      const movie = movies[i];
      if (covered.has(String(movie._id))) continue;
      let placed = false;
      for (let day = 0; day < 90 && !placed; day++) {
        const dayStart = midnight + day * DAY;
        if (movie.releaseDate && vnDate(movie.releaseDate) > vnDate(new Date(dayStart))) continue;
        for (let r = 0; r < rooms.length && !placed; r++) {
          const room = rooms[(i + day + r) % rooms.length];
          const intervals = occupied.get(String(room._id));
          for (let h = 0; h < 5; h++) {
            const hour = [8, 11, 14, 17, 20][(i + h) % 5];
            const start = dayStart + hour * 60 * MIN;
            const end = start + (movie.duration + 15) * MIN;
            if (start <= +now || end > dayStart + DAY || intervals.some(([a, z]) => start < z && end > a)) continue;
            additions.push({ movie: movie._id, cinema: cinema._id, room: room._id,
              startTime: new Date(start), endTime: new Date(end), status: ShowtimeStatus.AVAILABLE,
              basePrice: { STANDARD_2D: 75000, PREMIUM_3D: 95000, IMAX: 130000, COUPLE_ROOM: 110000 }[room.roomType] || 75000 });
            intervals.push([start, end + CLEAN]);
            placed = true;
            break;
          }
        }
      }
      if (placed) covered.add(String(movie._id));
    }
    if (additions.length) await Showtime.insertMany(additions);
    results.push({ Rạp: name, Phòng: rooms.length, 'Suất mới': additions.length, 'Phim có lịch': covered.size });
  }
  console.table(results);
}
main().catch(error => { console.error('Không thể thêm địa điểm:', error.message); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());

