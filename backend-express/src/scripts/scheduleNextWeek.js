import 'dotenv/config';
import mongoose from 'mongoose';
import Movie from '../models/Movie.js';
import Cinema from '../models/Cinema.js';
import Room from '../models/Room.js';
import Showtime from '../models/Showtime.js';
import { CinemaStatus, MovieStatus, RoomStatus, ShowtimeStatus } from '../constants/enums.js';

const MINUTE = 60000;
const DAY = 24 * 60 * MINUTE;
const CLEANING = 15 * MINUTE;
const HOURS = [8, 11, 14, 17, 20];
const PRICES = { STANDARD_2D: 75000, PREMIUM_3D: 95000, IMAX: 130000, COUPLE_ROOM: 110000 };
const vnDate = date => new Date(+date + 7 * 60 * MINUTE).toISOString().slice(0, 10);

async function main() {
  if (!process.env.MONGODB_URI) throw new Error('Thiếu MONGODB_URI');
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 15000 });
  const now = new Date();
  const startDay = +new Date(vnDate(now) + 'T00:00:00+07:00');
  const weekday = new Date(vnDate(now) + 'T12:00:00Z').getUTCDay();
  const days = (7 - weekday) % 7 + 8;
  const until = new Date(startDay + days * DAY);
  const cinemas = await Cinema.find({ status: CinemaStatus.ACTIVE }).select('_id').lean();
  const rooms = await Room.find({ cinema: { $in: cinemas.map(c => c._id) }, status: RoomStatus.ACTIVE })
    .sort({ cinema: 1, roomCode: 1, _id: 1 }).lean();
  const movies = (await Movie.find({ status: { $ne: MovieStatus.ENDED } }).sort({ title: 1, _id: 1 }).lean())
    .filter(m => Number.isFinite(m.duration) && m.duration > 0);
  if (!rooms.length || !movies.length) throw new Error('Không có phòng hoạt động hoặc phim có thời lượng hợp lệ');
  const existing = await Showtime.find({
    room: { $in: rooms.map(r => r._id) },
    status: { $ne: ShowtimeStatus.CANCELLED },
    startTime: { $lt: until },
    endTime: { $gt: new Date(+now - CLEANING) },
  }).select('room startTime endTime').lean();
  const occupied = new Map(rooms.map(r => [String(r._id), []]));
  for (const show of existing) {
    occupied.get(String(show.room))?.push({ start: +show.startTime, end: +show.endTime + CLEANING });
  }
  const additions = [];
  for (let day = 0; day < days; day++) {
    const dayStart = startDay + day * DAY;
    const eligible = movies.filter(m => !m.releaseDate || vnDate(new Date(m.releaseDate)) <= vnDate(dayStart));
    if (!eligible.length) continue;
    for (let r = 0; r < rooms.length; r++) {
      const room = rooms[r];
      const intervals = occupied.get(String(room._id));
      for (let h = 0; h < HOURS.length; h++) {
        const start = dayStart + HOURS[h] * 60 * MINUTE;
        if (start <= +now) continue;
        for (let offset = 0; offset < eligible.length; offset++) {
          const movie = eligible[(day + r + h + offset) % eligible.length];
          const end = start + (movie.duration + 15) * MINUTE;
          if (end + CLEANING > dayStart + DAY || intervals.some(s => start < s.end && end + CLEANING > s.start)) continue;
          additions.push({ movie: movie._id, cinema: room.cinema, room: room._id,
            startTime: new Date(start), endTime: new Date(end),
            basePrice: PRICES[room.roomType] || 75000, status: ShowtimeStatus.AVAILABLE });
          intervals.push({ start, end: end + CLEANING });
          break;
        }
      }
    }
  }
  console.log('Lịch từ', vnDate(now), 'đến', vnDate(+until - 1), '| Phòng:', rooms.length, '| Suất mới:', additions.length);
  if (process.argv.includes('--dry-run')) return;
  if (additions.length) await Showtime.insertMany(additions, { ordered: true });
  console.log('Đã thêm', additions.length, 'suất. Giữ nguyên lịch cũ.');
}

main().catch(error => {
  console.error('Không tạo được lịch. Kiểm tra kết nối MongoDB và dữ liệu phim/phòng.', error.name);
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());
