import 'dotenv/config';
import axios from 'axios';

const VIETNAM_TZ = 'Asia/Ho_Chi_Minh';
const ROOM_BUFFER_MINUTES = 15;
const DAY_OPEN_HOUR = '08:00:00';
const DAY_LAST_START_HOUR = '23:59:59';

const parseArgs = (argv) => {
  const opts = {
    api: process.env.API_BASE_URL || `http://localhost:${process.env.PORT || 8081}`,
    token: process.env.ADMIN_TOKEN || '',
    email: process.env.ADMIN_EMAIL || '',
    password: process.env.ADMIN_PASSWORD || '',
    date: '',
    price: 90000,
    perMovie: 1,
    includeComingSoon: false,
    allCinemas: false,
    force: false,
    dryRun: false,
  };

  for (const raw of argv) {
    if (raw === '--include-coming-soon') opts.includeComingSoon = true;
    else if (raw === '--all-cinemas') opts.allCinemas = true;
    else if (raw === '--force') opts.force = true;
    else if (raw === '--dry-run') opts.dryRun = true;
    else if (raw.startsWith('--api=')) opts.api = raw.slice('--api='.length).trim();
    else if (raw.startsWith('--token=')) opts.token = raw.slice('--token='.length).trim();
    else if (raw.startsWith('--email=')) opts.email = raw.slice('--email='.length).trim();
    else if (raw.startsWith('--password=')) opts.password = raw.slice('--password='.length);
    else if (raw.startsWith('--date=')) opts.date = raw.slice('--date='.length).trim();
    else if (raw.startsWith('--price=')) opts.price = Number(raw.slice('--price='.length));
    else if (raw.startsWith('--per-movie=')) opts.perMovie = Number(raw.slice('--per-movie='.length));
    else if (raw === '--help' || raw === '-h') opts.help = true;
  }

  return opts;
};

const getVietnamDateString = (dateObj = new Date()) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: VIETNAM_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(dateObj);

const getTomorrowVietnamDate = () => {
  const now = new Date();
  const todayStr = getVietnamDateString(now);
  const todayStart = new Date(`${todayStr}T00:00:00+07:00`);
  const tomorrow = new Date(todayStart.getTime() + 24 * 60 * 60 * 1000);
  return getVietnamDateString(tomorrow);
};

const formatVietnamTime = (dateObj) =>
  new Intl.DateTimeFormat('vi-VN', {
    timeZone: VIETNAM_TZ,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(dateObj);

const printHelp = () => {
  console.log(`
Cách chạy:
  node src/scripts/addTomorrowShowtimesViaApi.js --email=admin@example.com --password=YourPassword

Tùy chọn:
  --api=URL              Base URL backend (mặc định: http://localhost:${process.env.PORT || 8081} hoặc API_BASE_URL)
  --token=JWT            Dùng sẵn Admin JWT token (hoặc biến môi trường ADMIN_TOKEN)
  --email=EMAIL          Email tài khoản ADMIN (hoặc biến môi trường ADMIN_EMAIL)
  --password=PASSWORD    Mật khẩu tài khoản ADMIN (hoặc biến môi trường ADMIN_PASSWORD)
  --date=YYYY-MM-DD      Ngày tạo suất chiếu (mặc định: ngày mai theo giờ Việt Nam)
  --price=NUMBER         Giá vé cơ bản VNĐ (mặc định: 90000)
  --per-movie=N          Số suất/phim (mặc định: 1; nếu kèm --all-cinemas là số suất/phim/rạp)
  --include-coming-soon  Bao gồm cả phim COMING_SOON (mặc định chỉ NOW_SHOWING)
  --all-cinemas          Tạo suất cho từng phim ở TẤT CẢ rạp đang ACTIVE (mặc định chia đều qua các phòng)
  --force                Tạo thêm kể cả khi phim đã có suất AVAILABLE trong ngày đó
  --dry-run              Chỉ xem trước lịch sẽ tạo, KHÔNG gọi POST tạo thật
`);
};

const findNextSlotInRoom = (occupiedSlots, dateStr, durationMinutes) => {
  const dayOpenMs = new Date(`${dateStr}T${DAY_OPEN_HOUR}+07:00`).getTime();
  const minStartMs = Math.max(dayOpenMs, Date.now() + 60_000);
  const maxStartMs = new Date(`${dateStr}T${DAY_LAST_START_HOUR}+07:00`).getTime();
  const slotMs = (durationMinutes + ROOM_BUFFER_MINUTES) * 60_000;

  const sorted = [...occupiedSlots].sort((a, b) => a.startMs - b.startMs);
  let candidateStart = minStartMs;

  for (const st of sorted) {
    const candidateEnd = candidateStart + slotMs;
    if (candidateStart < st.endMs && candidateEnd > st.startMs) {
      candidateStart = st.endMs;
    }
  }

  if (candidateStart > maxStartMs) return null;
  return {
    startMs: candidateStart,
    endMs: candidateStart + slotMs,
  };
};

const main = async () => {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    return;
  }

  const baseURL = opts.api.replace(/\/+$/, '');
  const targetDate = opts.date || getTomorrowVietnamDate();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) {
    throw new Error(`Ngày không hợp lệ (${targetDate}). Định dạng đúng: YYYY-MM-DD`);
  }
  if (!Number.isFinite(opts.price) || opts.price <= 0) {
    throw new Error('Giá vé (--price) phải lớn hơn 0');
  }
  if (!Number.isInteger(opts.perMovie) || opts.perMovie < 1) {
    throw new Error('Số suất/phim (--per-movie) phải là số nguyên >= 1');
  }

  const api = axios.create({
    baseURL,
    timeout: 15_000,
    headers: { 'Content-Type': 'application/json' },
  });

  // 1. Lấy Admin JWT Token
  let token = opts.token;
  if (!token) {
    if (!opts.email || !opts.password) {
      printHelp();
      throw new Error('Thiếu thông tin xác thực ADMIN (--token hoặc --email & --password).');
    }
    const { data: auth } = await api.post('/api/auth/login', {
      email: opts.email,
      password: opts.password,
    });
    if (auth.role !== 'ADMIN') {
      throw new Error(`Tài khoản ${auth.email} có role=${auth.role}, yêu cầu role=ADMIN.`);
    }
    token = auth.token;
    console.log(`Đã đăng nhập ADMIN: ${auth.email}`);
  }
  api.defaults.headers.common.Authorization = `Bearer ${token}`;

  // 2. Lấy danh sách phim (chỉ NOW_SHOWING, thêm COMING_SOON nếu bật flag)
  const [{ data: nowShowing }, comingSoonRes] = await Promise.all([
    api.get('/api/movies', { params: { status: 'NOW_SHOWING' } }),
    opts.includeComingSoon
      ? api.get('/api/movies', { params: { status: 'COMING_SOON' } })
      : Promise.resolve({ data: [] }),
  ]);
  const allMovies = [...(nowShowing || []), ...(comingSoonRes.data || [])];
  const validMovies = allMovies.filter((m) => Number(m.duration) > 0);
  const invalidMovies = allMovies.filter((m) => !(Number(m.duration) > 0));

  if (validMovies.length === 0) {
    console.log('Không có phim hợp lệ (có duration > 0) để tạo suất chiếu.');
    return;
  }

  // 3. Lấy rạp & phòng đang ACTIVE
  const { data: cinemas } = await api.get('/api/admin/cinemas');
  const activeCinemas = (cinemas || []).filter((c) => c.status === 'ACTIVE');
  if (activeCinemas.length === 0) {
    throw new Error('Không có rạp nào đang ở trạng thái ACTIVE.');
  }

  const roomsByCinema = new Map();
  const allActiveRooms = [];
  for (const cinema of activeCinemas) {
    const { data: rooms } = await api.get(`/api/admin/cinemas/${cinema.id}/rooms`);
    const activeRooms = (rooms || []).filter((r) => r.status === 'ACTIVE');
    if (activeRooms.length > 0) {
      roomsByCinema.set(cinema.id, activeRooms);
      for (const room of activeRooms) {
        allActiveRooms.push({ cinema, room });
      }
    }
  }
  if (allActiveRooms.length === 0) {
    throw new Error('Không có phòng chiếu nào đang ở trạng thái ACTIVE.');
  }

  // 4. Lấy các suất chiếu hiện có trong ngày đích để tránh trùng lịch & tránh tạo trùng
  const { data: existingShowtimes } = await api.get('/api/admin/showtimes', {
    params: { date: targetDate },
  });

  const occupiedByRoom = new Map();
  const existingCountByMovie = new Map();
  const existingCountByMovieCinema = new Map();

  for (const st of existingShowtimes || []) {
    if (st.status === 'CANCELLED') continue;
    const roomId = st.roomId;
    if (roomId) {
      const list = occupiedByRoom.get(roomId) || [];
      list.push({
        startMs: new Date(st.startTime).getTime(),
        endMs: new Date(st.endTime).getTime(),
      });
      occupiedByRoom.set(roomId, list);
    }
    if (st.status === 'AVAILABLE' && st.movieId) {
      existingCountByMovie.set(st.movieId, (existingCountByMovie.get(st.movieId) || 0) + 1);
      if (st.cinemaId) {
        const key = `${st.movieId}::${st.cinemaId}`;
        existingCountByMovieCinema.set(key, (existingCountByMovieCinema.get(key) || 0) + 1);
      }
    }
  }

  console.log(
    `\nKế hoạch tạo suất chiếu ngày ${targetDate} | API: ${baseURL} | Phim hợp lệ: ${validMovies.length} | Rạp ACTIVE: ${roomsByCinema.size} | Phòng ACTIVE: ${allActiveRooms.length} | Giá vé: ${opts.price.toLocaleString('vi-VN')} VNĐ | Chế độ: ${opts.dryRun ? 'DRY-RUN (chỉ xem trước)' : 'GHI THẬT QUA API'}`
  );
  if (invalidMovies.length > 0) {
    console.warn(
      `Bỏ qua ${invalidMovies.length} phim chưa có thời lượng hợp lệ: ${invalidMovies.map((m) => m.title).join(', ')}`
    );
  }

  let createdCount = 0;
  let skippedCount = 0;
  let failedCount = 0;
  let roomCursor = 0;

  const tryCreateInPool = async (movie, roomPool, cinemaIdForLog = null) => {
    for (let attempt = 0; attempt < roomPool.length; attempt += 1) {
      const idx = (roomCursor + attempt) % roomPool.length;
      const { cinema, room } = roomPool[idx];
      const occupied = occupiedByRoom.get(room.id) || [];
      const slot = findNextSlotInRoom(occupied, targetDate, Number(movie.duration));
      if (!slot) continue;

      const startIso = new Date(slot.startMs).toISOString();
      const payload = {
        movieId: movie.id,
        cinemaId: cinema.id,
        roomId: room.id,
        startTime: startIso,
        basePrice: opts.price,
        status: 'AVAILABLE',
      };

      const label = `[${targetDate} ${formatVietnamTime(new Date(slot.startMs))}] ${movie.title} | ${cinema.name} - ${room.name}`;

      if (opts.dryRun) {
        console.log(`  [DRY-RUN] ${label}`);
        occupied.push(slot);
        occupiedByRoom.set(room.id, occupied);
        roomCursor = (idx + 1) % roomPool.length;
        createdCount += 1;
        return true;
      }

      try {
        await api.post('/api/admin/showtimes', payload);
        console.log(`  [OK] ${label}`);
        occupied.push(slot);
        occupiedByRoom.set(room.id, occupied);
        roomCursor = (idx + 1) % roomPool.length;
        createdCount += 1;
        return true;
      } catch (err) {
        const status = err.response?.status;
        const msg = err.response?.data?.message || err.message;
        if (status === 409) {
          // Phòng vừa có lịch trùng ở server -> đồng bộ slot trống kế tiếp từ API rồi thử tiếp
          try {
            const { data: next } = await api.get('/api/admin/showtimes/next-slot', {
              params: { roomId: room.id, date: targetDate, movieId: movie.id },
            });
            const retryStart = new Date(next.suggestedStartTime).getTime();
            const retryEnd = new Date(next.suggestedEndTime).getTime();
            const maxStartMs = new Date(`${targetDate}T${DAY_LAST_START_HOUR}+07:00`).getTime();
            if (retryStart <= maxStartMs) {
              await api.post('/api/admin/showtimes', {
                ...payload,
                startTime: next.suggestedStartTime,
              });
              console.log(`  [OK-RETRY] [${targetDate} ${formatVietnamTime(new Date(retryStart))}] ${movie.title} | ${cinema.name} - ${room.name}`);
              occupied.push({ startMs: retryStart, endMs: retryEnd });
              occupiedByRoom.set(room.id, occupied);
              roomCursor = (idx + 1) % roomPool.length;
              createdCount += 1;
              return true;
            }
          } catch (retryErr) {
            console.error(`  [FAIL] ${label} -> ${retryErr.response?.data?.message || retryErr.message}`);
            failedCount += 1;
            return false;
          }
          continue;
        }
        console.error(`  [FAIL] ${label} -> (${status || 'ERR'}) ${msg}`);
        failedCount += 1;
        return false;
      }
    }

    console.warn(
      `  [SKIP] Hết khung giờ trống ngày ${targetDate} cho phim "${movie.title}"${cinemaIdForLog ? ` tại rạp ${cinemaIdForLog}` : ''}.`
    );
    skippedCount += 1;
    return false;
  };

  // 5. Tạo suất chiếu
  for (const movie of validMovies) {
    if (opts.allCinemas) {
      for (const cinema of activeCinemas) {
        const rooms = roomsByCinema.get(cinema.id);
        if (!rooms || rooms.length === 0) continue;
        const pool = rooms.map((room) => ({ cinema, room }));
        const key = `${movie.id}::${cinema.id}`;
        const existing = existingCountByMovieCinema.get(key) || 0;
        const needed = opts.force ? opts.perMovie : Math.max(0, opts.perMovie - existing);
        if (needed === 0) {
          console.log(`  [SKIP] "${movie.title}" tại ${cinema.name} đã có ${existing} suất AVAILABLE.`);
          skippedCount += 1;
          continue;
        }
        for (let i = 0; i < needed; i += 1) {
          await tryCreateInPool(movie, pool, cinema.name);
        }
      }
    } else {
      const existing = existingCountByMovie.get(movie.id) || 0;
      const needed = opts.force ? opts.perMovie : Math.max(0, opts.perMovie - existing);
      if (needed === 0) {
        console.log(`  [SKIP] "${movie.title}" đã có ${existing} suất AVAILABLE ngày ${targetDate}.`);
        skippedCount += 1;
        continue;
      }
      for (let i = 0; i < needed; i += 1) {
        await tryCreateInPool(movie, allActiveRooms);
      }
    }
  }

  console.log(
    `\n=== HOÀN TẤT === ${opts.dryRun ? 'Dự kiến tạo' : 'Đã tạo'}: ${createdCount} | Bỏ qua: ${skippedCount} | Lỗi: ${failedCount}`
  );
};

main().catch((err) => {
  console.error('\nLỗi chạy script:', err.response?.data?.message || err.message);
  process.exit(1);
});
