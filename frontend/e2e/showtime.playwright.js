import { test, expect } from '@playwright/test';

const API_BASE = 'http://localhost:8081/api';

function formatVietnamDate(date = new Date()) {
  const shifted = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  return shifted.toISOString().slice(0, 10);
}

function addDaysVietnam(days) {
  const d = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  return formatVietnamDate(d);
}

async function seedAdminSession(page) {
  await page.addInitScript(() => {
    window.sessionStorage.setItem('token', 'e2e-admin-token');
    window.sessionStorage.setItem(
      'user',
      JSON.stringify({
        id: '64b000000000000000000099',
        role: 'ADMIN',
        fullName: 'Quản Trị Viên E2E',
        email: 'admin@cinemeet.vn',
      })
    );
  });
}

function createMockFixtures() {
  const today = formatVietnamDate();
  const tomorrow = addDaysVietnam(1);

  const cinemas = [
    { id: 'cin-1', name: 'CineMeet Thủ Đức', status: 'ACTIVE' },
    { id: 'cin-2', name: 'CineMeet Gò Vấp', status: 'ACTIVE' },
    { id: 'cin-3', name: 'CineMeet Tạm Ngưng', status: 'INACTIVE' },
  ];

  const rooms = [
    { id: 'room-1', cinemaId: 'cin-1', roomCode: 'P01', name: 'Phòng 01 (2D)', status: 'ACTIVE', seatCount: 80 },
    { id: 'room-2', cinemaId: 'cin-1', roomCode: 'P02', name: 'Phòng 02 (IMAX)', status: 'ACTIVE', seatCount: 140 },
    { id: 'room-3', cinemaId: 'cin-1', roomCode: 'P03', name: 'Phòng Bảo Trì', status: 'MAINTENANCE', seatCount: 80 },
    { id: 'room-5', cinemaId: 'cin-1', roomCode: 'P05', name: 'Phòng 0 Ghế', status: 'ACTIVE', seatCount: 0 },
    { id: 'room-4', cinemaId: 'cin-2', roomCode: 'GV01', name: 'Phòng GV 01', status: 'ACTIVE', seatCount: 60 },
  ];

  const movies = [
    { id: 'mov-1', title: 'Dune: Hành Tinh Cát', duration: 150, status: 'NOW_SHOWING', releaseDate: today },
    { id: 'mov-2', title: 'Kung Fu Panda 4', duration: 94, status: 'COMING_SOON', releaseDate: tomorrow },
    { id: 'mov-3', title: 'Phim Đã Ngừng Chiếu', duration: 110, status: 'ENDED', releaseDate: today },
  ];

  const showtimes = [
    {
      id: 'st-1',
      movieId: 'mov-1',
      movieTitle: 'Dune: Hành Tinh Cát',
      movieDuration: 150,
      cinemaId: 'cin-1',
      cinemaName: 'CineMeet Thủ Đức',
      roomId: 'room-1',
      roomCode: 'P01',
      roomName: 'Phòng 01 (2D)',
      startTime: `${tomorrow}T14:00:00.000+07:00`,
      endTime: `${tomorrow}T16:45:00.000+07:00`,
      basePrice: 90000,
      status: 'AVAILABLE',
      locked: false,
    },
    {
      id: 'st-2',
      movieId: 'mov-2',
      movieTitle: 'Kung Fu Panda 4',
      movieDuration: 94,
      cinemaId: 'cin-2',
      cinemaName: 'CineMeet Gò Vấp',
      roomId: 'room-4',
      roomCode: 'GV01',
      roomName: 'Phòng GV 01',
      startTime: `${tomorrow}T18:00:00.000+07:00`,
      endTime: `${tomorrow}T19:49:00.000+07:00`,
      basePrice: 110000,
      status: 'SOLD_OUT',
      locked: true,
    },
    {
      id: 'st-3',
      movieId: 'mov-1',
      movieTitle: 'Dune: Hành Tinh Cát',
      movieDuration: 150,
      cinemaId: 'cin-1',
      cinemaName: 'CineMeet Thủ Đức',
      roomId: 'room-2',
      roomCode: 'P02',
      roomName: 'Phòng 02 (IMAX)',
      startTime: `${today}T20:00:00.000+07:00`,
      endTime: `${today}T22:45:00.000+07:00`,
      basePrice: 130000,
      status: 'CANCELLED',
      locked: true,
    },
  ];

  return { today, tomorrow, cinemas, rooms, movies, showtimes };
}

async function setupStatefulMockApi(page, fixtures) {
  const requests = {
    getShowtimes: [],
    nextSlot: [],
    creates: [],
    updates: [],
    deletes: [],
  };

  let showtimes = fixtures.showtimes.map((s) => ({ ...s }));
  let seq = 100;

  await page.route((url) => url.href.startsWith(API_BASE), async (route) => {
    const req = route.request();
    const method = req.method();
    const urlObj = new URL(req.url());
    const pathname = urlObj.pathname;
    const sp = urlObj.searchParams;

    const json = (data, status = 200) =>
      route.fulfill({
        status,
        contentType: 'application/json',
        body: JSON.stringify(data),
      });

    if (pathname === '/api/admin/cinemas' && method === 'GET') {
      return json(fixtures.cinemas);
    }
    if (pathname === '/api/admin/rooms' && method === 'GET') {
      return json(fixtures.rooms);
    }
    if (pathname === '/api/movies/search' && method === 'GET') {
      return json({ content: fixtures.movies, totalElements: fixtures.movies.length });
    }
    if (pathname === '/api/admin/showtimes/next-slot' && method === 'GET') {
      const params = Object.fromEntries(sp.entries());
      requests.nextSlot.push(params);
      const date = params.date || fixtures.tomorrow;
      const roomId = params.roomId;
      const excludeId = params.excludeId || null;
      const movie = fixtures.movies.find((m) => m.id === params.movieId);
      const totalMins = (movie?.duration || 120) + 15;

      // Compute non-overlapping slot from 08:00 on requested date
      let candidateMs = new Date(`${date}T08:00:00.000+07:00`).getTime();
      const sameRoom = showtimes
        .filter((s) => s.roomId === roomId && s.status !== 'CANCELLED' && s.id !== excludeId)
        .sort((a, b) => new Date(a.startTime) - new Date(b.startTime));
      for (const st of sameRoom) {
        const stStart = new Date(st.startTime).getTime();
        const stEnd = new Date(st.endTime).getTime();
        if (candidateMs < stEnd && candidateMs + totalMins * 60000 > stStart) {
          candidateMs = stEnd;
        }
      }
      return json({
        suggestedStartTime: new Date(candidateMs).toISOString(),
        suggestedEndTime: new Date(candidateMs + totalMins * 60000).toISOString(),
        bufferMinutes: 15,
      });
    }

    if (pathname === '/api/admin/showtimes' && method === 'GET') {
      const params = Object.fromEntries(sp.entries());
      requests.getShowtimes.push(params);
      let list = [...showtimes];
      if (params.movieId) list = list.filter((s) => s.movieId === params.movieId);
      if (params.cinemaId) list = list.filter((s) => s.cinemaId === params.cinemaId);
      if (params.roomId) list = list.filter((s) => s.roomId === params.roomId);
      if (params.status) list = list.filter((s) => s.status === params.status);
      if (params.fromDate) {
        const fromMs = new Date(`${params.fromDate}T00:00:00.000+07:00`).getTime();
        list = list.filter((s) => new Date(s.startTime).getTime() >= fromMs);
      }
      if (params.toDate) {
        const toMs = new Date(`${params.toDate}T23:59:59.999+07:00`).getTime();
        list = list.filter((s) => new Date(s.startTime).getTime() <= toMs);
      }
      if (params.search) {
        const kw = params.search.toLowerCase();
        list = list.filter((s) =>
          [s.movieTitle, s.cinemaName, s.roomName, s.roomCode].join(' ').toLowerCase().includes(kw)
        );
      }
      return json(list);
    }

    if (pathname === '/api/admin/showtimes/bulk/preview' && method === 'POST') {
      const body = req.postDataJSON();
      const movie = fixtures.movies.find((m) => m.id === body.movieId);
      const room = fixtures.rooms.find((r) => r.id === body.roomIds?.[0]);
      const validItems = [
        {
          movieId: movie?.id,
          movieTitle: movie?.title || 'Dune',
          cinemaId: body.cinemaId,
          roomId: room?.id,
          roomCode: room?.roomCode || 'P01',
          roomName: room?.name || 'Phòng 01',
          startTime: `${body.fromDate}T09:00:00.000+07:00`,
          endTime: `${body.fromDate}T11:45:00.000+07:00`,
          basePrice: body.basePrice,
        },
      ];
      const skippedItems = [
        {
          movieId: movie?.id,
          movieTitle: movie?.title || 'Dune',
          cinemaId: body.cinemaId,
          roomId: room?.id,
          roomCode: room?.roomCode || 'P01',
          roomName: room?.name || 'Phòng 01',
          startTime: `${body.fromDate}T14:00:00.000+07:00`,
          endTime: `${body.fromDate}T16:45:00.000+07:00`,
          basePrice: body.basePrice,
          reason: 'Trùng lịch phòng hoặc 15p dọn phòng (14:00–16:45)',
        },
      ];
      return json({
        summary: { total: 2, valid: 1, skipped: 1 },
        validItems,
        skippedItems,
      });
    }

    if (pathname === '/api/admin/showtimes/bulk' && method === 'POST') {
      const body = req.postDataJSON();
      const movie = fixtures.movies.find((m) => m.id === body.movieId);
      const cinema = fixtures.cinemas.find((c) => c.id === body.cinemaId);
      const room = fixtures.rooms.find((r) => r.id === body.roomIds?.[0]);
      const created = {
        id: `st-${++seq}`,
        movieId: movie.id,
        movieTitle: movie.title,
        movieDuration: movie.duration,
        cinemaId: cinema.id,
        cinemaName: cinema.name,
        roomId: room.id,
        roomCode: room.roomCode,
        roomName: room.name,
        startTime: `${body.fromDate}T09:00:00.000+07:00`,
        endTime: `${body.fromDate}T11:45:00.000+07:00`,
        basePrice: body.basePrice,
        seatSurcharges: body.seatSurcharges,
        status: 'AVAILABLE',
        locked: false,
      };
      showtimes.push(created);
      return json({ createdCount: 1, skippedCount: 1, createdIds: [created.id], skipped: [] }, 201);
    }

    if (pathname === '/api/admin/showtimes' && method === 'POST') {
      const body = req.postDataJSON();
      requests.creates.push(body);
      const start = new Date(body.startTime);
      if (start < new Date()) {
        return json({ message: 'Không thể tạo lịch chiếu trong quá khứ' }, 400);
      }
      const movie = fixtures.movies.find((m) => m.id === body.movieId);
      const cinema = fixtures.cinemas.find((c) => c.id === body.cinemaId);
      const room = fixtures.rooms.find((r) => r.id === body.roomId);
      if (!cinema || cinema.status !== 'ACTIVE') {
        return json({ message: 'Rạp chiếu không đang hoạt động' }, 400);
      }
      const end = new Date(start.getTime() + ((movie?.duration || 120) + 15) * 60000);
      const conflict = showtimes.find(
        (s) =>
          s.roomId === body.roomId &&
          s.status !== 'CANCELLED' &&
          new Date(s.startTime) < end &&
          new Date(s.endTime) > start
      );
      if (conflict) {
        return json(
          {
            message:
              'Phòng đã có lịch chiếu trùng hoặc trong 15 phút dọn phòng. Giờ trống tiếp theo: 16:45',
          },
          409
        );
      }
      const created = {
        id: `st-${++seq}`,
        movieId: movie.id,
        movieTitle: movie.title,
        movieDuration: movie.duration,
        cinemaId: cinema.id,
        cinemaName: cinema.name,
        roomId: room.id,
        roomCode: room.roomCode,
        roomName: room.name,
        startTime: start.toISOString(),
        endTime: end.toISOString(),
        basePrice: body.basePrice,
        status: body.status || 'AVAILABLE',
        locked: false,
      };
      showtimes.push(created);
      return json(created, 201);
    }

    if (pathname.startsWith('/api/admin/showtimes/') && method === 'PUT') {
      const id = pathname.split('/').pop();
      const body = req.postDataJSON();
      requests.updates.push({ id, body });
      const idx = showtimes.findIndex((s) => s.id === id);
      if (idx === -1) return json({ message: 'Không tìm thấy lịch chiếu' }, 404);
      const existing = showtimes[idx];
      const movie = fixtures.movies.find((m) => m.id === body.movieId) || {
        id: existing.movieId,
        title: existing.movieTitle,
        duration: existing.movieDuration,
      };
      const start = new Date(body.startTime);
      const end = new Date(start.getTime() + (movie.duration + 15) * 60000);
      showtimes[idx] = {
        ...existing,
        movieId: body.movieId,
        movieTitle: movie.title,
        movieDuration: movie.duration,
        cinemaId: body.cinemaId,
        roomId: body.roomId,
        startTime: existing.locked ? existing.startTime : start.toISOString(),
        endTime: existing.locked ? existing.endTime : end.toISOString(),
        basePrice: body.basePrice,
        status: body.status,
      };
      return json(showtimes[idx]);
    }

    if (pathname.startsWith('/api/admin/showtimes/') && method === 'DELETE') {
      const id = pathname.split('/').pop();
      requests.deletes.push(id);
      const idx = showtimes.findIndex((s) => s.id === id);
      if (idx === -1) return json({ message: 'Không tìm thấy lịch chiếu' }, 404);
      if (showtimes[idx].locked) {
        showtimes[idx] = { ...showtimes[idx], status: 'CANCELLED' };
      } else {
        showtimes.splice(idx, 1);
      }
      return route.fulfill({ status: 204, body: '' });
    }

    return route.fallback();
  });

  return { requests };
}

test.describe('Showtime Management — Nghiệp vụ & Giao diện (Mocked Stateful)', () => {
  test('1. Chặn truy cập trái phép (chưa đăng nhập & CUSTOMER)', async ({ page }) => {
    await page.goto('/admin/showtimes');
    await expect(page).toHaveURL(/\/login/);

    await page.evaluate(() => {
      window.sessionStorage.setItem('token', 'cust-token');
      window.sessionStorage.setItem(
        'user',
        JSON.stringify({ id: 'u1', role: 'CUSTOMER', fullName: 'Khách' })
      );
    });
    await page.goto('/admin/showtimes');
    await expect(page).toHaveURL(/\/$/);
  });

  test('2. Đồng bộ bộ lọc FilterBar & toolbar phụ (ngày, rạp, phòng, phim, trạng thái, tìm kiếm, đặt lại)', async ({
    page,
  }) => {
    const fixtures = createMockFixtures();
    await seedAdminSession(page);
    const { requests } = await setupStatefulMockApi(page, fixtures);

    await page.goto('/admin/showtimes');
    await expect(page.getByRole('heading', { name: 'Quản lý Lịch chiếu' })).toBeVisible();

    // FilterBar inputs must accurately reflect what the API was queried with!
    const fromInput = page.locator('.shared-filter-dates input[type="date"]').nth(0);
    const toInput = page.locator('.shared-filter-dates input[type="date"]').nth(1);
    const firstQuery = requests.getShowtimes[0] || {};
    expect(await fromInput.inputValue()).toBe(firstQuery.fromDate || '');
    expect(await toInput.inputValue()).toBe(firstQuery.toDate || '');

    // Clicking "3 ngày tới" filters and updates stats + rows
    await page.getByRole('button', { name: '3 ngày tới' }).click();
    await expect(page.locator('.showtime-table tbody tr')).toHaveCount(3);
    await expect(page.locator('.showtime-stat').nth(0).locator('span')).toHaveText('3');
    await expect(page.locator('.showtime-stat').nth(1).locator('span')).toHaveText('1');
    await expect(page.locator('.showtime-stat').nth(2).locator('span')).toHaveText('0');
    await expect(page.locator('.showtime-stat').nth(3).locator('span')).toHaveText('1');
    await expect(page.locator('.showtime-stat').nth(4).locator('span')).toHaveText('1');

    // Filter by Cinema -> room dropdown narrows to that cinema's rooms
    const cinemaFilter = page.locator('.shared-filter-select').nth(0);
    await cinemaFilter.selectOption('cin-2');
    await expect(page.locator('.showtime-table tbody tr')).toHaveCount(1);
    await expect(page.locator('.showtime-table tbody')).toContainText('Kung Fu Panda 4');
    const roomFilterOptions = await page
      .locator('.showtime-toolbar select[name="roomId"] option')
      .allTextContents();
    expect(roomFilterOptions).toEqual(['Tất cả phòng', 'GV01 - Phòng GV 01']);

    // Also select movie filter and room filter, then click "Đặt lại" -> MUST reset ALL filters including roomId & movieId!
    await page.locator('.showtime-toolbar select[name="roomId"]').selectOption('room-4');
    await page.locator('.showtime-toolbar select[name="movieId"]').selectOption('mov-2');
    await page.getByRole('button', { name: 'Đặt lại' }).click();

    await expect(page.locator('.showtime-toolbar select[name="roomId"]')).toHaveValue('ALL');
    await expect(page.locator('.showtime-toolbar select[name="movieId"]')).toHaveValue('ALL');
    await expect(cinemaFilter).toHaveValue('ALL');

    // Invalid date range (fromDate > toDate) shows error toast
    await fromInput.fill(fixtures.tomorrow);
    await toInput.fill(fixtures.today);
    await expect(page.locator('.showtime-toast.error')).toContainText(
      'Ngày bắt đầu không được lớn hơn ngày kết thúc'
    );
  });

  test('3. Modal Thêm lịch chiếu: chỉ hiện phim chưa ngừng chiếu, rạp & phòng ACTIVE, tính giờ kết thúc +15p, gợi ý giờ, xử lý trùng lịch & quá khứ', async ({
    page,
  }) => {
    const fixtures = createMockFixtures();
    await seedAdminSession(page);
    const { requests } = await setupStatefulMockApi(page, fixtures);

    await page.goto('/admin/showtimes');
    await page.getByRole('button', { name: '+ Thêm lịch chiếu' }).click();

    const modal = page.locator('.showtime-modal');
    await expect(modal).toBeVisible();

    // Ended movie must NOT be selectable when creating
    const movieOptionTexts = await modal.locator('select[name="movieId"] option').allTextContents();
    expect(movieOptionTexts.some((t) => t.includes('Phim Đã Ngừng Chiếu'))).toBe(false);
    expect(movieOptionTexts.some((t) => t.includes('Dune: Hành Tinh Cát'))).toBe(true);

    // Inactive cinema must NOT be selectable when creating
    const cinemaOptionTexts = await modal
      .locator('select[name="cinemaId"] option')
      .allTextContents();
    expect(cinemaOptionTexts.some((t) => t.includes('CineMeet Tạm Ngưng'))).toBe(false);

    // Maintenance room AND 0-seat room must NOT be selectable when creating
    const roomOptionTexts = await modal.locator('select[name="roomId"] option').allTextContents();
    expect(roomOptionTexts.some((t) => t.includes('Phòng Bảo Trì'))).toBe(false);
    expect(roomOptionTexts.some((t) => t.includes('Phòng 0 Ghế'))).toBe(false);

    // Status on create must be locked to AVAILABLE (Đang mở bán)
    await expect(modal.locator('select[name="status"]')).toBeDisabled();
    await expect(modal.locator('select[name="status"]')).toHaveValue('AVAILABLE');

    // End time preview accurately calculates duration (150m) + 15m cleaning = +2h45m
    await modal.locator('select[name="movieId"]').selectOption('mov-1');
    await modal.locator('select[name="cinemaId"]').selectOption('cin-1');
    await modal.locator('select[name="roomId"]').selectOption('room-1');
    await modal.locator('input[name="startTime"]').fill(`${fixtures.tomorrow}T10:00`);
    await expect(modal.locator('.showtime-end-preview strong')).toContainText('12:45');
    await expect(modal.locator('.showtime-end-preview strong')).toContainText('+15p dọn phòng');

    // Changing movie updates preview immediately (94m + 15m = 1h49m -> 11:49)
    await modal.locator('select[name="movieId"]').selectOption('mov-2');
    await expect(modal.locator('.showtime-end-preview strong')).toContainText('11:49');

    // Past time -> error toast
    await modal.locator('input[name="startTime"]').fill('2020-01-01T10:00');
    await modal.locator('button[type="submit"]').click();
    await expect(page.locator('.showtime-toast.error')).toContainText(
      'Không thể tạo lịch chiếu trong quá khứ'
    );
    await expect(modal).toBeVisible();

    // After-midnight startTime (00:00 - 07:59) -> error toast
    await modal.locator('input[name="startTime"]').fill(`${fixtures.tomorrow}T02:00`);
    await modal.locator('button[type="submit"]').click();
    await expect(page.locator('.showtime-toast.error')).toContainText('00:00 – 07:59');

    // Verify default VIP +20k and Couple +40k surcharge preview
    await expect(modal.locator('input[name="vipSurcharge"]')).toHaveValue('20000');
    await expect(modal.locator('input[name="coupleSurcharge"]')).toHaveValue('40000');
    await expect(modal.locator('.showtime-price-preview')).toContainText('105.000');
    await expect(modal.locator('.showtime-price-preview')).toContainText('125.000');

    // Conflicting time with st-1 (14:00-16:45 on room-1) -> 409 conflict error toast
    await modal.locator('input[name="startTime"]').fill(`${fixtures.tomorrow}T15:00`);
    await modal.locator('button[type="submit"]').click();
    await expect(page.locator('.showtime-toast.error')).toContainText('trùng hoặc trong 15 phút');

    // Valid time -> creates successfully
    await modal.locator('input[name="startTime"]').fill(`${fixtures.tomorrow}T10:00`);
    await modal.locator('input[name="basePrice"]').fill('95000');
    await modal.locator('button[type="submit"]').click();
    await expect(page.locator('.showtime-toast.success')).toContainText('Tạo lịch chiếu thành công');
    await expect(modal).toBeHidden();
    expect(requests.creates.at(-1)).toMatchObject({
      movieId: 'mov-2',
      cinemaId: 'cin-1',
      roomId: 'room-1',
      startTime: `${fixtures.tomorrow}T10:00+07:00`,
      basePrice: 95000,
    });
  });

  test('4. Sửa & Xóa/Hủy lịch chiếu: phân biệt suất chưa có vé (unlocked) và suất đã có vé (locked)', async ({
    page,
  }) => {
    const fixtures = createMockFixtures();
    await seedAdminSession(page);
    const { requests } = await setupStatefulMockApi(page, fixtures);

    await page.goto('/admin/showtimes');
    // Show all dates so we see st-1, st-2, st-3
    await page.getByRole('button', { name: '3 ngày tới' }).click();
    await expect(page.locator('.showtime-table tbody tr')).toHaveCount(3);

    // 4a. Edit UNLOCKED showtime (st-1) -> all fields editable, Gợi ý passes excludeId
    const row1 = page.locator('.showtime-table tbody tr').filter({ hasText: 'Phòng 01 (2D)' });
    await row1.getByRole('button', { name: 'Sửa' }).click();
    const modal = page.locator('.showtime-modal');
    await expect(modal.locator('select[name="movieId"]')).toBeEnabled();
    await expect(modal.locator('input[name="startTime"]')).toBeEnabled();
    await modal.getByRole('button', { name: 'Gợi ý' }).click();
    await expect
      .poll(() => requests.nextSlot.at(-1)?.excludeId)
      .toBe('st-1');

    await modal.locator('input[name="basePrice"]').fill('105000');
    await modal.getByRole('button', { name: 'Lưu thay đổi' }).click();
    await expect(page.locator('.showtime-toast.success')).toContainText(
      'Cập nhật lịch chiếu thành công'
    );
    await expect(row1).toContainText('105.000');

    // 4b. Edit LOCKED showtime (st-2) -> core fields disabled + warning note + price/status editable
    const row2 = page.locator('.showtime-table tbody tr').filter({ hasText: 'Phòng GV 01' });
    await row2.getByRole('button', { name: 'Sửa' }).click();
    await expect(modal.locator('.showtime-form-note')).toContainText('đã có dữ liệu đặt vé');
    await expect(modal.locator('select[name="movieId"]')).toBeDisabled();
    await expect(modal.locator('select[name="cinemaId"]')).toBeDisabled();
    await expect(modal.locator('select[name="roomId"]')).toBeDisabled();
    await expect(modal.locator('input[name="startTime"]')).toBeDisabled();
    await expect(modal.getByRole('button', { name: 'Gợi ý' })).toHaveCount(0);
    await expect(modal.locator('input[name="basePrice"]')).toBeEnabled();
    await expect(modal.locator('select[name="status"]')).toBeEnabled();
    await modal.locator('input[name="basePrice"]').fill('125000');
    await modal.getByRole('button', { name: 'Lưu thay đổi' }).click();
    await expect(row2).toContainText('125.000');

    // 4c. Cancel LOCKED showtime (st-2) -> confirm dialog -> soft-cancelled to "Đã hủy"
    await row2.getByRole('button', { name: 'Hủy' }).click();
    await expect(page.locator('.ui-confirm-dialog')).toContainText('chuyển sang trạng thái Đã hủy');
    await page.locator('.ui-confirm-accept').click();
    await expect(page.locator('.showtime-toast.success')).toContainText('Đã hủy lịch chiếu');
    await expect(row2.locator('.showtime-status')).toContainText('Đã hủy');

    // Already-cancelled locked showtime (st-3) -> Hủy button should be disabled
    const row3 = page.locator('.showtime-table tbody tr').filter({ hasText: 'Phòng 02 (IMAX)' });
    await expect(row3.getByRole('button', { name: 'Hủy' })).toBeDisabled();

    // 4d. Delete UNLOCKED showtime (st-1) -> confirm dialog -> removed from table
    await row1.getByRole('button', { name: 'Xóa' }).click();
    await expect(page.locator('.ui-confirm-dialog')).toContainText('Bạn có chắc muốn xóa');
    await page.locator('.ui-confirm-accept').click();
    await expect(page.locator('.showtime-toast.success')).toContainText('Xóa lịch chiếu thành công');
    await expect(page.locator('.showtime-table tbody tr')).toHaveCount(2);
  });

  test('5. Kiểm tra giao diện, căn chỉnh nút, độ rộng toolbar & responsive (1440 / 1024 / 768 / 375)', async ({
    page,
  }, testInfo) => {
    const fixtures = createMockFixtures();
    await seedAdminSession(page);
    await setupStatefulMockApi(page, fixtures);

    for (const width of [1440, 1024, 768, 375]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/admin/showtimes');
      await expect(page.getByRole('heading', { name: 'Quản lý Lịch chiếu' })).toBeVisible();

      // No page-level horizontal overflow
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      );
      expect(overflow, `Page horizontal overflow at ${width}px`).toBeLessThanOrEqual(1);

      if (width === 1440) {
        // Toolbar with 2 selects should not leave 3 empty grid columns (>50% wasted space)
        const toolbarMetrics = await page.evaluate(() => {
          const toolbar = document.querySelector('.showtime-toolbar');
          const selects = Array.from(toolbar.querySelectorAll('select'));
          const toolbarRect = toolbar.getBoundingClientRect();
          const lastRight = selects[selects.length - 1].getBoundingClientRect().right;
          return {
            toolbarWidth: toolbarRect.width,
            usedWidth: lastRight - toolbarRect.left,
            count: selects.length,
          };
        });
        expect(toolbarMetrics.count).toBe(2);
        // Either cleanly 2 columns filling row or compact flex row without 5-col grid waste
        expect(toolbarMetrics.usedWidth / toolbarMetrics.toolbarWidth).toBeGreaterThan(0.5);

        await page.screenshot({
          path: testInfo.outputPath('showtimes-desktop-1440.png'),
          fullPage: true,
        });

        // Open modal and check alignment of Giờ bắt đầu input & Gợi ý button
        await page.getByRole('button', { name: '+ Thêm lịch chiếu' }).click();
        await expect(page.locator('.showtime-modal')).toBeVisible();
        const alignMetrics = await page.evaluate(() => {
          const modal = document.querySelector('.showtime-modal');
          const startInput = modal.querySelector('input[name="startTime"]');
          const suggestBtn = Array.from(modal.querySelectorAll('button')).find(
            (b) => b.textContent.trim() === 'Gợi ý'
          );
          const mRect = modal.getBoundingClientRect();
          const iRect = startInput.getBoundingClientRect();
          const bRect = suggestBtn.getBoundingClientRect();
          return {
            heightDiff: Math.abs(iRect.height - bRect.height),
            topDiff: Math.abs(iRect.top - bRect.top),
            btnInsideModal: bRect.right <= mRect.right,
            inputWidth: iRect.width,
          };
        });
        expect(alignMetrics.btnInsideModal).toBe(true);
        expect(alignMetrics.inputWidth).toBeGreaterThan(180);
        expect(alignMetrics.heightDiff).toBeLessThanOrEqual(2);
        expect(alignMetrics.topDiff).toBeLessThanOrEqual(2);

        await page.screenshot({
          path: testInfo.outputPath('showtimes-modal-1440.png'),
          fullPage: true,
        });
      }

      if (width === 375) {
        await page.screenshot({
          path: testInfo.outputPath('showtimes-mobile-375.png'),
          fullPage: true,
        });
      }
    }
  });

  test('7. Modal Xếp lịch hàng loạt: chọn phòng, xem trước xung đột và tạo hàng loạt', async ({
    page,
  }, testInfo) => {
    const fixtures = createMockFixtures();
    await seedAdminSession(page);
    await setupStatefulMockApi(page, fixtures);

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/admin/showtimes');
    await page.getByRole('button', { name: '+ Xếp lịch hàng loạt' }).click();

    const bulkModal = page.locator('.bulk-showtime-modal');
    await expect(bulkModal).toBeVisible();

    await bulkModal.getByRole('button', { name: 'Xem trước lịch' }).click();
    await expect(bulkModal.locator('.bulk-preview-box')).toBeVisible();
    await expect(bulkModal.locator('.bulk-preview-summary')).toContainText('Hợp lệ: 1');
    await expect(bulkModal.locator('.bulk-preview-summary')).toContainText('Bỏ qua: 1');
    await expect(bulkModal.locator('.bulk-preview-list')).toContainText('Trùng lịch phòng');

    await page.screenshot({
      path: testInfo.outputPath('showtimes-bulk-modal-1440.png'),
      fullPage: true,
    });

    await bulkModal.getByRole('button', { name: 'Tạo 1 suất chiếu' }).click();
    await expect(page.locator('.showtime-toast.success')).toContainText('Đã tạo 1 suất chiếu');
    await expect(bulkModal).toBeHidden();
  });
});

test.describe('Showtime Management — Live Backend E2E (MongoDB thật)', () => {
  test('6. Luồng thật end-to-end: Đăng nhập Admin -> Tạo lịch chiếu -> Kiểm tra trùng 409 -> Gợi ý giờ -> Sửa -> Xóa sạch', async ({
    page,
  }) => {
    const testDate = addDaysVietnam(25);
    const createdIds = [];

    // Login via real UI
    await page.goto('/login');
    await page.fill('input[type="email"], input[name="email"]', 'admin@cinemeet.vn');
    await page.fill('input[type="password"], input[name="password"]', '123456');
    await page.click('button[type="submit"]');
    await expect(page).not.toHaveURL(/\/login/, { timeout: 10000 });

    const token = await page.evaluate(
      () => window.sessionStorage.getItem('token') || window.localStorage.getItem('token')
    );
    expect(token).toBeTruthy();

    try {
      await page.goto('/admin/showtimes');
      await expect(page.getByRole('heading', { name: 'Quản lý Lịch chiếu' })).toBeVisible();

      // Filter date range to testDate so table shows our newly created test showtime cleanly
      const fromInput = page.locator('.shared-filter-dates input[type="date"]').nth(0);
      const toInput = page.locator('.shared-filter-dates input[type="date"]').nth(1);
      await fromInput.fill(testDate);
      await toInput.fill(testDate);
      await page.waitForTimeout(500);

      // Intercept POST /api/admin/showtimes to capture real created ID for guaranteed cleanup
      page.on('response', async (res) => {
        if (
          res.url().includes('/api/admin/showtimes') &&
          res.request().method() === 'POST' &&
          res.status() === 201
        ) {
          try {
            const data = await res.json();
            if (data?.id) createdIds.push(data.id);
          } catch {
            // ignore
          }
        }
      });

      // 1) Open Create Modal & pick a room, then filter toolbar to that room for isolated assertions
      await page.getByRole('button', { name: '+ Thêm lịch chiếu' }).click();
      const modal = page.locator('.showtime-modal');
      await expect(modal).toBeVisible();
      await expect(modal.locator('select[name="movieId"]')).not.toHaveValue('', { timeout: 10000 });
      await expect(modal.locator('select[name="roomId"]')).not.toHaveValue('', { timeout: 10000 });

      const chosenMovieText = await modal
        .locator('select[name="movieId"] option:checked')
        .textContent();
      const chosenRoomVal = await modal.locator('select[name="roomId"]').inputValue();
      const chosenCinemaVal = await modal.locator('select[name="cinemaId"]').inputValue();
      expect(chosenRoomVal).toBeTruthy();

      await modal.locator('input[name="startTime"]').fill(`${testDate}T10:00`);
      await modal.locator('input[name="basePrice"]').fill('99000');
      await modal.getByRole('button', { name: 'Tạo lịch chiếu' }).click();

      await expect(page.locator('.showtime-toast.success')).toContainText('Tạo lịch chiếu thành công');
      await expect(modal).toBeHidden();

      // Narrow view to the exact room we created in so existing seeded showtimes in other rooms don't interfere
      await page.locator('.showtime-toolbar select[name="roomId"]').selectOption(chosenRoomVal);
      const createdRow1 = page.locator('.showtime-table tbody tr').filter({ hasText: '99.000' });
      await expect(createdRow1).toHaveCount(1);

      // 2) Try creating an overlapping showtime at 10:30 same room -> real backend 409
      await page.getByRole('button', { name: '+ Thêm lịch chiếu' }).click();
      await modal.locator('select[name="cinemaId"]').selectOption(chosenCinemaVal);
      await modal.locator('select[name="roomId"]').selectOption(chosenRoomVal);
      await modal.locator('input[name="startTime"]').fill(`${testDate}T10:30`);
      await modal.getByRole('button', { name: 'Tạo lịch chiếu' }).click();
      await expect(page.locator('.showtime-toast.error')).toContainText('15 phút dọn phòng');

      // 3) Click "Gợi ý" -> suggests a valid non-overlapping time after first showtime -> submit succeeds!
      await modal.getByRole('button', { name: 'Gợi ý' }).click();
      await expect
        .poll(async () => await modal.locator('input[name="startTime"]').inputValue())
        .not.toBe(`${testDate}T10:30`);
      await modal.locator('input[name="basePrice"]').fill('109000');
      await modal.getByRole('button', { name: 'Tạo lịch chiếu' }).click();
      await expect(page.locator('.showtime-toast.success')).toContainText('Tạo lịch chiếu thành công');
      await expect(
        page.locator('.showtime-table tbody tr').filter({ hasText: '109.000' })
      ).toHaveCount(1);

      // 4) Edit first created showtime's price (99.000 -> 115.000)
      await createdRow1.getByRole('button', { name: 'Sửa' }).click();
      await modal.locator('input[name="basePrice"]').fill('115000');
      await modal.getByRole('button', { name: 'Lưu thay đổi' }).click();
      await expect(page.locator('.showtime-toast.success')).toContainText(
        'Cập nhật lịch chiếu thành công'
      );
      await expect(
        page.locator('.showtime-table tbody tr').filter({ hasText: '115.000' })
      ).toHaveCount(1);

      // 5) Delete both created showtimes via UI
      for (const priceLabel of ['115.000', '109.000']) {
        const targetRow = page.locator('.showtime-table tbody tr').filter({ hasText: priceLabel }).first();
        await targetRow.getByRole('button', { name: 'Xóa' }).click();
        await page.locator('.ui-confirm-accept').click();
        await expect(page.locator('.showtime-toast.success')).toContainText(
          'Xóa lịch chiếu thành công'
        );
        await expect(
          page.locator('.showtime-table tbody tr').filter({ hasText: priceLabel })
        ).toHaveCount(0);
      }
      expect(chosenMovieText).toBeTruthy();
    } finally {
      // Safety cleanup via API in case any assertion failed mid-test
      for (const id of createdIds) {
        await page.request.delete(`${API_BASE}/admin/showtimes/${id}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
      }
    }
  });
});
