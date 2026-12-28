import 'dotenv/config';
import mongoose from 'mongoose';
import Movie from '../models/Movie.js';
import Cinema from '../models/Cinema.js';
import Room from '../models/Room.js';
import Showtime from '../models/Showtime.js';
import { CinemaStatus, MovieStatus, RoomStatus, ShowtimeStatus } from '../constants/enums.js';

const MINUTE = 60000;
const DAY = 86400000;
const CLEANING = 15 * MINUTE;
const TARGET = 5;
const HORIZON = 60;
const HOURS = [8, 11, 14, 17, 20];
const vnDate = date => new Date(date.getTime() + 7 * 3600000).toISOString().slice(0, 10);

async function main() {
  if (!process.env.MONGODB_URI) throw new Error('Thiếu cấu hình kết nối MongoDB');
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
  const now = new Date();
  const midnight = new Date(vnDate(now) + 'T00:00:00+07:00').getTime();
  const horizon = new Date(midnight + HORIZON * DAY);
  const [allMovies, cinemas] = await Promise.all([
    Movie.find({ status: { $ne: MovieStatus.ENDED } }).sort({ title: 1, _id: 1 }).lean(),
    Cinema.find({ status: CinemaStatus.ACTIVE }).lean(),
  ]);
  const rooms = await Room.find({ cinema: { $in: cinemas.map(c => c._id) }, status: RoomStatus.ACTIVE })
    .sort({ cinema: 1, roomCode: 1, _id: 1 }).lean();
  if (!rooms.length) throw new Error('Không có phòng hoạt động tại rạp hoạt động');
  const movies = allMovies.filter(m => Number.isFinite(m.duration) && m.duration > 0);
  const skipped = allMovies.filter(m => !Number.isFinite(m.duration) || m.duration <= 0);
  if (!movies.length) throw new Error('Không có phim có thời lượng hợp lệ');

  // Existing shows are retained. Treat their end time conservatively as film end.
  const existing = await Showtime.find({
    room: { $in: rooms.map(r => r._id) },
    status: { $ne: ShowtimeStatus.CANCELLED },
    startTime: { $lt: horizon },
    endTime: { $gt: new Date(now.getTime() - CLEANING) },
  }).select('room movie startTime endTime status').lean();
  const occupied = new Map(rooms.map(r => [String(r._id), []]));
  const counts = new Map(movies.map(m => [String(m._id), 0]));
  for (const s of existing) {
    occupied.get(String(s.room))?.push({ start: +s.startTime, end: +s.endTime + CLEANING });
    if (s.status === ShowtimeStatus.AVAILABLE && +s.startTime > +now && counts.has(String(s.movie))) {
      counts.set(String(s.movie), counts.get(String(s.movie)) + 1);
    }
  }

  const additions = [];
  const prices = { STANDARD_2D: 75000, PREMIUM_3D: 95000, IMAX: 130000, COUPLE_ROOM: 110000 };
  for (let day = 0; day < HORIZON; day++) {
    for (let i = 0; i < movies.length; i++) {
      const movie = movies[(i + day) % movies.length];
      const id = String(movie._id);
      if (counts.get(id) >= TARGET) continue;
      const dayStart = midnight + day * DAY;
      if (movie.releaseDate && vnDate(new Date(movie.releaseDate)) > vnDate(new Date(dayStart))) continue;
      let placed = false;
      for (let offset = 0; offset < rooms.length && !placed; offset++) {
        const room = rooms[(i + day + offset) % rooms.length];
        const intervals = occupied.get(String(room._id));
        for (let h = 0; h < HOURS.length; h++) {
          const start = dayStart + HOURS[(h + i + day) % HOURS.length] * 60 * MINUTE;
          const end = start + (movie.duration + 15) * MINUTE;
          if (start <= +now || end > dayStart + DAY) continue;
          if (intervals.some(s => start < s.end && end > s.start)) continue;
          additions.push({ movie: movie._id, cinema: room.cinema, room: room._id,
            startTime: new Date(start), endTime: new Date(end),
            basePrice: prices[room.roomType] || 75000, status: ShowtimeStatus.AVAILABLE });
          intervals.push({ start, end: end + CLEANING });
          counts.set(id, counts.get(id) + 1);
          placed = true;
          break;
        }
      }
    }
  }
  const incomplete = movies.filter(m => counts.get(String(m._id)) < TARGET);
  console.table(movies.map(m => ({ Phim: m.title, 'Suất khả dụng dự kiến': counts.get(String(m._id)) })));
  console.log('Phim đã ngừng chiếu hoặc thiếu thời lượng hợp lệ không được xếp lịch:', skipped.length + await Movie.countDocuments({ status: MovieStatus.ENDED }));
  if (incomplete.length) console.warn('Chưa đủ 5 suất cho:', incomplete.map(m => m.title).join(', '));
  if (process.argv.includes('--dry-run')) {
    console.log('Dry-run, số suất sẽ thêm:', additions.length);
    return;
  }
  if (additions.length) await Showtime.insertMany(additions, { ordered: true });
  console.log('Đã thêm', additions.length, 'suất chiếu. Giữ nguyên lịch cũ.');
}

main().catch(error => { console.error('Không thể thêm lịch chiếu:', error.message); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());

