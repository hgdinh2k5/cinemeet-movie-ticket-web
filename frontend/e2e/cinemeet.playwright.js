import { test, expect } from '@playwright/test';

const userId = '64b000000000000000000001';
const profileId = '64b000000000000000000002';

const mockCineMeet = async (page) => {
  await page.addInitScript(({ userId: id }) => {
    if (!sessionStorage.getItem('token')) sessionStorage.setItem('token', 'e2e-test-token');
    if (!sessionStorage.getItem('user')) sessionStorage.setItem('user', JSON.stringify({ id, role: 'CUSTOMER', fullName: 'Test user' }));
  }, { userId });
  await page.route((url) => url.hostname === 'localhost' && url.port === '8081' &&
    url.pathname.startsWith('/api/'), async (route) => {
    const { pathname } = new URL(route.request().url());
    let data = null;
    if (pathname === '/api/customers/me') data = { profileCard: { cineMeetEnabled: true },
      currentLocation: { city: 'TP.HCM', district: 'Thủ Đức' } };
    else if (pathname === '/api/cinemeet/location') data = { status: 'updated' };
    else if (pathname === '/api/cinemeet/discover') data = [{ customerId: profileId,
      name: 'Bạn cùng gu', age: 24, bio: 'Thích xem phim cuối tuần', avatar: null,
      distanceKm: 3, distanceLabel: '1–3 km', favoriteGenres: ['Hành động'], frequentCinemas: ['Rạp A'],
      compatibilityScore: 86 }];
    else if (pathname === '/api/cinemeet/matches' || pathname === '/api/cinemeet/likes' ||
      pathname === '/api/cinemeet/reports') data = [];
    return route.fulfill({ status: data === null ? 404 : 200, contentType: 'application/json',
      body: JSON.stringify(data ?? { message: 'Not mocked' }) });
  });
};

const waitForDiscover = async (page) => {
  await expect(page.getByTestId('cinemeet-toggle')).toBeVisible();

};

for (const width of [1440, 1024, 768, 430, 375, 320]) {
  test(`CineMeet Discover stays within ${width}px viewport`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await mockCineMeet(page);
    await page.goto('/cinemeet');
    await waitForDiscover(page);
    await expect(page.getByTestId(`cinemeet-profile-${profileId}`)).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    await page.screenshot({ path: testInfo.outputPath(`cinemeet-${width}.png`), fullPage: true });
  });
}

test('Profile matching does not request browser location', async ({ page }) => {
  const matchId = '64b000000000000000000003';
  let locationPosts = 0;
  await mockCineMeet(page);
  await page.addInitScript(() => Object.defineProperty(navigator, 'geolocation', {
    configurable: true, value: { getCurrentPosition: () => { throw new Error('not expected'); } },
  }));
  await page.route((url) => url.hostname === 'localhost' && url.port === '8081' &&
    url.pathname === '/api/cinemeet/matches', (route) => route.fulfill({ status: 200,
    contentType: 'application/json', body: JSON.stringify([{ matchId, status: 'ACTIVE',
      peer: { customerId: '64b000000000000000000022', name: 'Bạn B' } }]) }));
  await page.route((url) => url.hostname === 'localhost' && url.port === '8081' &&
    url.pathname === '/api/cinemeet/location', (route) => {
    locationPosts++;
    return route.fallback();
  });
  await page.goto('/cinemeet');
  await waitForDiscover(page);
  await expect(page.getByTestId(`cinemeet-profile-${profileId}`)).toBeVisible();
  await expect(page.getByTestId(`cinemeet-chat-${matchId}`)).toBeVisible();
  expect(locationPosts).toBe(0);
});

test('Discover failure shows a retry without asking for location', async ({ page }) => {
  await mockCineMeet(page);
  await page.route((url) => url.pathname === '/api/cinemeet/discover', route => route.fulfill({
    status: 503, contentType: 'application/json', body: JSON.stringify({ message: 'Không tải được hồ sơ' }),
  }));
  await page.goto('/cinemeet');
  await expect(page.getByText('Không tải được hồ sơ', { exact: true })).toBeVisible();
  await expect(page.getByTestId(`cinemeet-profile-${profileId}`)).toHaveCount(0);
});

test('toggling CineMeet sends no Profile address', async ({ page }) => {
  let sentPayload;
  await mockCineMeet(page);
  await page.route((url) => url.hostname === 'localhost' && url.port === '8081' &&
    url.pathname === '/api/customers/me', (route) => {
    if (route.request().method() === 'PUT') {
      sentPayload = route.request().postDataJSON();
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
        profileCard: { cineMeetEnabled: false, age: 24 },
        currentLocation: { address: 'Địa chỉ hồ sơ' },
      }) });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
      profileCard: { cineMeetEnabled: true, age: 24 },
      currentLocation: { address: 'Địa chỉ hồ sơ' },
    }) });
  });
  await page.goto('/cinemeet');
  await page.getByTestId('cinemeet-toggle').click();
  await expect(page.getByText('CineMeet đang tắt')).toBeVisible();
  expect(sentPayload).toEqual({ profileCard: { cineMeetEnabled: false } });
});

test('two customers can match, chat, invite, choose seats and open mock payment', async ({ page }) => {
  const aId = userId;
  const bId = profileId;
  const matchId = '64b000000000000000000003';
  const invitationId = '64b000000000000000000004';
  const groupId = '64b000000000000000000005';
  const showtimeId = '64b000000000000000000006';
  const movieId = '64b000000000000000000007';
  const cinemaId = '64b000000000000000000010';
  const seatA = '64b000000000000000000008';
  const seatB = '64b000000000000000000009';
  const startTime = new Date(Date.now() + 3600000).toISOString();
  let current = 'A';
  let likedA = false;
  let likedB = false;
  let invitation = null;
  let group = null;
  const messages = [];
  const json = (route, data, status = 200) => route.fulfill({ status, contentType: 'application/json',
    body: JSON.stringify(data) });
  await mockCineMeet(page);
  await page.route((url) => url.hostname === 'localhost' && url.port === '8081' &&
    url.pathname.startsWith('/api/cinemeet/'), async (route) => {
    const { pathname, searchParams } = new URL(route.request().url());
    const method = route.request().method();
    const me = current === 'A' ? aId : bId;
    const peer = current === 'A' ? bId : aId;
    if (pathname === '/api/cinemeet/discover') return json(route,
      likedA && likedB || (current === 'A' ? likedA : likedB) ? [] : [{
        customerId: peer, name: current === 'A' ? 'Bạn B' : 'Bạn A', age: 24,
        distanceKm: 2, favoriteGenres: ['Hành động'], frequentCinemas: ['Rạp A'],
        compatibilityScore: 86,
      }]);
    if (pathname === '/api/cinemeet/swipe/right' && method === 'POST') {
      if (current === 'A') likedA = true; else likedB = true;
      return json(route, { matched: likedA && likedB, matchId,
        conversationId: 'test-conversation', message: 'Đã kết nối' });
    }
    if (pathname === '/api/cinemeet/matches') return json(route, likedA && likedB ? [{
      matchId, status: 'ACTIVE', peer: { customerId: peer, name: current === 'A' ? 'Bạn B' : 'Bạn A' },
    }] : []);
    if (pathname === `/api/cinemeet/matches/${matchId}/messages`) {
      if (method === 'GET') return json(route, messages);
      const content = route.request().postDataJSON().content;
      const message = { id: `64b0000000000000000000${String(messages.length + 10).padStart(2, '0')}`,
        matchId, senderId: me, senderName: current === 'A' ? 'Bạn A' : 'Bạn B',
        content, sentAt: new Date().toISOString() };
      messages.push(message);
      return json(route, message, 201);
    }
    if (pathname === '/api/cinemeet/showtimes') return json(route, [{ id: showtimeId, movieId, cinemaId,
      movieTitle: 'Phim thử nghiệm', cinemaName: 'Rạp A', startTime }]);
    if (pathname === `/api/cinemeet/matches/${matchId}/movie-dates`) {
      if (method === 'GET') return json(route, invitation ? [invitation] : []);
      invitation = { id: invitationId, matchId, proposerId: me, status: 'PROPOSED',
        movieTitle: 'Phim thử nghiệm', cinemaName: 'Rạp A', startTime,
        proposedAt: new Date().toISOString() };
      return json(route, invitation, 201);
    }
    if (pathname === `/api/cinemeet/matches/${matchId}/movie-dates/${invitationId}/respond`) {
      if (searchParams.get('accept') === 'true') {
        invitation.status = 'ACCEPTED';
        group = { id: groupId, matchId, status: 'WAITING', movieTitle: 'Phim thử nghiệm',
          cinemaName: 'Rạp A', startTime, createdAt: new Date().toISOString(), members: [
            { customerId: aId, displayName: 'Bạn A', seatId: null, status: 'UNPAID', amount: 120000 },
            { customerId: bId, displayName: 'Bạn B', seatId: null, status: 'UNPAID', amount: 120000 },
          ] };
      } else invitation.status = 'REJECTED';
      return json(route, invitation);
    }
    if (pathname === `/api/cinemeet/matches/${matchId}/movie-dates/${invitationId}/cancel`) {
      invitation.status = 'CANCELLED';
      return json(route, invitation);
    }
    if (pathname === `/api/cinemeet/group-bookings/match/${matchId}`) return json(route, group);
    if (pathname === `/api/cinemeet/group-bookings/${groupId}/seats`) return json(route, {
      availableSeats: [{ id: seatA, label: 'A1', seatType: 'STANDARD',
        available: !group?.members.some((member) => member.seatId === seatA) },
      { id: seatB, label: 'A2', seatType: 'STANDARD',
        available: !group?.members.some((member) => member.seatId === seatB) }],
    });
    if (pathname.startsWith(`/api/cinemeet/group-bookings/${groupId}/seats/`) && method === 'POST') {
      const member = group.members.find((item) => item.customerId === me);
      member.seatId = pathname.split('/').at(-1);
      member.seatLabel = member.seatId === seatA ? 'A1' : 'A2';
      group.status = 'PROCESSING';
      return json(route, group);
    }
    if (pathname === `/api/cinemeet/group-bookings/${groupId}/payment/vnpay-url`) {
      return json(route, { url: `${new URL(page.url()).origin}/payment/result?status=success&bookingId=64b000000000000000000090&source=cinemeet` });
    }
    return route.fallback();
  });

  await page.goto('/cinemeet');
  await waitForDiscover(page);
  await page.getByTestId(`cinemeet-like-${bId}`).click();
  current = 'B';
  await page.evaluate((id) => sessionStorage.setItem('user', JSON.stringify({ id, role: 'CUSTOMER', fullName: 'Bạn B' })), bId);
  await page.reload();
  await waitForDiscover(page);
  await page.getByTestId(`cinemeet-like-${aId}`).click();
  await page.getByTestId('cinemeet-match-popup').getByRole('button', { name: 'Bắt đầu trò chuyện' }).click();
  await page.getByTestId('cinemeet-message-input').fill('Chào bạn A');
  await page.getByTestId('cinemeet-message-send').click();
  await expect(page.getByText('Chào bạn A')).toBeVisible();
  await page.getByRole('button', { name: 'Đóng cuộc trò chuyện' }).click();

  current = 'A';
  await page.evaluate((id) => sessionStorage.setItem('user', JSON.stringify({ id, role: 'CUSTOMER', fullName: 'Bạn A' })), aId);
  await page.reload();
  await waitForDiscover(page);
  await page.getByTestId(`cinemeet-chat-${matchId}`).click();
  await expect(page.getByText('Chào bạn A')).toBeVisible();
  await page.getByRole('button', { name: 'Rủ đi xem phim' }).click();
  await page.getByTestId(`cinemeet-cinema-${cinemaId}`).click();
  await page.getByTestId(`cinemeet-movie-${movieId}`).click();
  await expect(page.getByTestId('cinemeet-invitation-submit')).toBeDisabled();
  await page.getByTestId(`cinemeet-showtime-${showtimeId}`).click();
  await page.getByTestId('cinemeet-invitation-submit').click();
  await expect(page.getByText('Đang chờ phản hồi')).toBeVisible();
  await page.getByRole('button', { name: 'Hủy lời mời' }).click();
  await expect(page.getByText('Đã hủy')).toBeVisible();
  await page.getByRole('button', { name: 'Rủ đi xem phim' }).click();
  await page.getByTestId(`cinemeet-cinema-${cinemaId}`).click();
  await page.getByTestId(`cinemeet-movie-${movieId}`).click();
  await expect(page.getByTestId('cinemeet-invitation-submit')).toBeDisabled();
  await page.getByTestId(`cinemeet-showtime-${showtimeId}`).click();
  await page.getByTestId('cinemeet-invitation-submit').click();
  await expect(page.getByText('Đang chờ phản hồi')).toBeVisible();
  await page.getByRole('button', { name: 'Đóng cuộc trò chuyện' }).click();

  current = 'B';
  await page.evaluate((id) => sessionStorage.setItem('user', JSON.stringify({ id, role: 'CUSTOMER', fullName: 'Bạn B' })), bId);
  await page.reload();
  await waitForDiscover(page);
  await page.getByTestId(`cinemeet-chat-${matchId}`).click();
  await page.getByRole('button', { name: 'Đồng ý cùng xem' }).click();
  await expect(page.getByText('Cùng phim. Cạnh nhau.')).toBeVisible();
  await page.getByTestId(`cinemeet-seat-${seatB}`).click();
  await expect(page.locator('.cm-member-seat.is-mine strong').filter({ hasText: 'A2' })).toBeVisible();
  await page.getByRole('button', { name: 'Đóng cuộc trò chuyện' }).click();

  current = 'A';
  await page.evaluate((id) => sessionStorage.setItem('user', JSON.stringify({ id, role: 'CUSTOMER', fullName: 'Bạn A' })), aId);
  await page.reload();
  await waitForDiscover(page);
  await page.getByTestId(`cinemeet-chat-${matchId}`).click();
  await page.getByTestId(`cinemeet-seat-${seatA}`).click();
  await page.getByTestId('cinemeet-group-pay').click();
  await expect(page).toHaveURL(/\/payment\/result\?status=success/);
});

test('mobile seat map scrolls inside the chat dialog', async ({ page }, testInfo) => {
  const matchId = '64b000000000000000000003';
  const groupId = '64b000000000000000000004';
  await page.setViewportSize({ width: 320, height: 700 });
  await mockCineMeet(page);
  await page.route((url) => url.hostname === 'localhost' && url.port === '8081' &&
    url.pathname.startsWith('/api/cinemeet/'), async (route) => {
    const path = new URL(route.request().url()).pathname;
    let data;
    if (path === '/api/cinemeet/matches') data = [{ matchId,
      peer: { customerId: profileId, name: 'Bạn B' }, status: 'ACTIVE' }];
    else if (path === `/api/cinemeet/matches/${matchId}/messages` ||
      path === `/api/cinemeet/matches/${matchId}/movie-dates`) data = [];
    else if (path === `/api/cinemeet/group-bookings/match/${matchId}`) data = {
      id: groupId, matchId, status: 'WAITING', movieTitle: 'Phim thử nghiệm',
      createdAt: new Date().toISOString(), members: [
        { customerId: userId, displayName: 'Bạn A', status: 'UNPAID' },
        { customerId: profileId, displayName: 'Bạn B', status: 'UNPAID' },
      ],
    };
    else if (path === `/api/cinemeet/group-bookings/${groupId}/seats`) data = {
      availableSeats: Array.from({ length: 20 }, (_, i) => ({
        id: `64b0000000000000000000${String(i + 10).padStart(2, '0')}`,
        label: `A${i + 1}`, seatType: 'STANDARD', available: true,
      })),
    };
    else return route.fallback();
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) });
  });
  await page.goto('/cinemeet');
  await page.getByTestId(`cinemeet-chat-${matchId}`).click();
  await page.getByRole('button', { name: 'Buổi xem', exact: true }).click();
  await expect(page.locator('.cinemeet-seat-map .cinemeet-seat')).toHaveCount(20);
  const dialogBox = await page.getByTestId('cinemeet-chat-panel').boundingBox();
  expect(dialogBox.x).toBeGreaterThanOrEqual(0);
  expect(dialogBox.y).toBeGreaterThanOrEqual(0);
  expect(dialogBox.x + dialogBox.width).toBeLessThanOrEqual(320);
  expect(dialogBox.y + dialogBox.height).toBeLessThanOrEqual(700);
  const horizontal = await page.evaluate(() => {
    const picker = document.querySelector('.cm-seat-map-scroll');
    const before = document.documentElement.scrollWidth - window.innerWidth;
    picker.scrollLeft = 180;
    return { before, pickerLeft: picker.scrollLeft, scrollable: picker.scrollWidth > picker.clientWidth };
  });
  expect(horizontal.before).toBeLessThanOrEqual(1);
  expect(horizontal.scrollable).toBe(true);
  expect(horizontal.pickerLeft).toBeGreaterThan(0);
  await page.getByTestId('cinemeet-group-pay').scrollIntoViewIfNeeded();
  await expect(page.getByTestId('cinemeet-group-pay')).toBeInViewport();
  await expect(page.getByRole('button', { name: 'Đóng cuộc trò chuyện' })).toBeInViewport();
  await page.screenshot({ path: testInfo.outputPath('cinemeet-seat-dialog-320.png') });
  await page.screenshot({ path: testInfo.outputPath('cinemeet-seat-map-320.png'), fullPage: true });
});

test('two tabs keep separate customer sessions', async ({ page, context }) => {
  await mockCineMeet(page);
  await page.goto('/cinemeet');
  await waitForDiscover(page);
  const other = await context.newPage();
  await other.addInitScript(() => {
    sessionStorage.setItem('token', 'second-tab-token');
    sessionStorage.setItem('user', JSON.stringify({ id: '64b000000000000000000099', role: 'CUSTOMER', fullName: 'Tài khoản B' }));
  });
  await mockCineMeet(other);
  const headers = [];
  other.on('request', request => {
    if (new URL(request.url()).pathname === '/api/cinemeet/discover') headers.push(request.headers().authorization);
  });
  await other.goto('/cinemeet');
  await expect(other.getByTestId(`cinemeet-profile-${profileId}`)).toBeVisible();
  await page.reload();
  await expect(page.getByTestId(`cinemeet-profile-${profileId}`)).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(sessionStorage.getItem('user')).id)).toBe(userId);
  expect(await other.evaluate(() => JSON.parse(sessionStorage.getItem('user')).fullName)).toBe('Tài khoản B');
  expect(headers.length).toBeGreaterThan(0);
  expect([...new Set(headers)]).toEqual(['Bearer second-tab-token']);
  expect(await page.evaluate(() => localStorage.getItem('token'))).toBeNull();
});

for (const action of ['close', 'block']) {
  test(`${action} match uses the themed confirmation dialog`, async ({ page }) => {
    const matchId = '64b000000000000000000003';
    let active = true;
    let mutations = 0;
    let nativeDialogs = 0;
    page.on('dialog', dialog => { nativeDialogs++; dialog.dismiss(); });
    await mockCineMeet(page);
    await page.route(url => url.pathname === '/api/cinemeet/matches', route => route.fulfill({
      contentType: 'application/json', body: JSON.stringify(active ? [{ matchId, status: 'ACTIVE', peer: { customerId: profileId, name: 'Bạn B' } }] : []),
    }));
    await page.route(url => url.pathname === `/api/cinemeet/matches/${matchId}/${action}`, route => {
      mutations++; active = false;
      return route.fulfill({ contentType: 'application/json', body: '{}' });
    });
    await page.goto('/cinemeet');
    await page.getByTestId(`cinemeet-${action}-${matchId}`).click();
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toBeVisible();
    expect(mutations).toBe(0);
    await dialog.getByRole('button', { name: action === 'close' ? 'Kết thúc kết nối' : 'Chặn người này', exact: true }).click();
    await expect(page.getByTestId(`cinemeet-match-${matchId}`)).toHaveCount(0);
    expect(mutations).toBe(1);
    expect(nativeDialogs).toBe(0);
  });
}

test('curtain toggles slowly without collapsing the stage or crashing', async ({ page }) => {
  await mockCineMeet(page);
  let enabled = true;
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route(url => url.pathname === '/api/customers/me', route => {
    if (route.request().method() === 'PUT') enabled = route.request().postDataJSON().profileCard.cineMeetEnabled;
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ profileCard: { cineMeetEnabled: enabled } }) });
  });
  await page.goto('/cinemeet');
  await expect(page.getByTestId(`cinemeet-profile-${profileId}`)).toBeVisible();
  const stage = page.locator('.cinemeet-stage');
  const before = await stage.boundingBox();
  await page.getByTestId('cinemeet-toggle').click();
  await expect(page.locator('.cm-theatre-curtain')).toHaveClass(/is-closed/);
  const duration = await page.locator('.cm-theatre-left').evaluate(el => getComputedStyle(el).transitionDuration);
  expect(parseFloat(duration)).toBeGreaterThanOrEqual(1);
  expect((await stage.boundingBox()).height).toBeGreaterThanOrEqual(before.height - 1);
  await expect(page.getByTestId('cinemeet-toggle')).toBeEnabled();
  await page.getByTestId('cinemeet-toggle').click();
  await expect(page.locator('.cm-theatre-curtain')).toHaveClass(/is-open/);
  await expect(page.getByTestId(`cinemeet-profile-${profileId}`)).toBeVisible();
  expect(errors).toEqual([]);
});

test('confirmed individual payment fits mobile and shows the verified seat', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await mockCineMeet(page);
  const bookingId = '64b000000000000000000090';
  await page.route(url => url.pathname === `/api/customer/bookings/${bookingId}`, route => route.fulfill({
    contentType: 'application/json', body: JSON.stringify({ bookingId, groupBookingSessionId: 'group', status: 'CONFIRMED',
      paymentStatus: 'PAID', movieTitle: 'Phim thử nghiệm', cinemaName: 'Rạp kiểm tra', seatLabels: ['A1'], totalAmount: 120000 }),
  }));
  await page.goto(`/payment/result?status=success&bookingId=${bookingId}&source=cinemeet`);
  await expect(page.getByRole('heading', { name: 'Thanh toán thành công!' })).toBeVisible();
  await expect(page.getByText('A1', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
});

for (const width of [375, 1440]) {
  test(`cinema-first invitations filter movies and showtimes at ${width}px`, async ({ page }, testInfo) => {
    const matchId = '64b000000000000000000003';
    const cinemaA = '64b000000000000000000011';
    const cinemaB = '64b000000000000000000012';
    const movieA = '64b000000000000000000021';
    const movieB = '64b000000000000000000022';
    const movieC = '64b000000000000000000023';
    const slotA = '64b000000000000000000031';
    const slotB = '64b000000000000000000032';
    const first = new Date(Date.now() + 86400000); first.setUTCHours(5, 0, 0, 0);
    await page.setViewportSize({ width, height: 900 });
    await mockCineMeet(page);
    await page.route(url => url.pathname.startsWith('/api/cinemeet/'), route => {
      const path = new URL(route.request().url()).pathname;
      const json = data => route.fulfill({ contentType: 'application/json', body: JSON.stringify(data) });
      if (path === '/api/cinemeet/matches') return json([{ matchId, status: 'ACTIVE', peer: { customerId: profileId, name: 'Bạn B' } }]);
      if (path === `/api/cinemeet/matches/${matchId}/messages` || path === `/api/cinemeet/matches/${matchId}/movie-dates`) return json([]);
      if (path === `/api/cinemeet/group-bookings/match/${matchId}`) return json(null);
      if (path === '/api/cinemeet/showtimes') return json([
        { id: slotA, cinemaId: cinemaA, cinemaName: 'CINEMAX Thủ Đức', movieId: movieA, movieTitle: 'Phim A', movieDuration: 120, roomName: 'Phòng 1', startTime: first.toISOString(), basePrice: 120000 },
        { id: slotB, cinemaId: cinemaA, cinemaName: 'CINEMAX Thủ Đức', movieId: movieA, movieTitle: 'Phim A', movieDuration: 120, roomName: 'Phòng 2', startTime: new Date(first.getTime() + 3600000).toISOString(), basePrice: 150000 },
        { id: '64b000000000000000000033', cinemaId: cinemaA, cinemaName: 'CINEMAX Thủ Đức', movieId: movieB, movieTitle: 'Phim B', startTime: first.toISOString() },
        { id: '64b000000000000000000034', cinemaId: cinemaB, cinemaName: 'CINEMAX Gò Vấp', movieId: movieC, movieTitle: 'Phim C', startTime: first.toISOString() },
      ]);
      return route.fallback();
    });
    await page.goto('/cinemeet');
    await page.getByTestId(`cinemeet-chat-${matchId}`).click();
    await page.getByRole('button', { name: 'Rủ đi xem phim' }).click();
    await expect(page.getByRole('heading', { name: 'Chọn rạp', exact: true })).toBeVisible();
    await page.getByTestId(`cinemeet-cinema-${cinemaA}`).click();
    await expect(page.getByTestId(`cinemeet-movie-${movieA}`)).toHaveCount(1);
    await expect(page.getByTestId(`cinemeet-movie-${movieC}`)).toHaveCount(0);
    await page.getByTestId(`cinemeet-movie-${movieA}`).click();
    await expect(page.getByTestId('cinemeet-showtime-select').getByRole('radio')).toHaveCount(2);
    await expect(page.getByTestId('cinemeet-invitation-submit')).toBeDisabled();
    await page.getByTestId(`cinemeet-showtime-${slotB}`).click();
    await expect(page.getByTestId('cinemeet-invitation-submit')).toBeEnabled();
    await page.getByTestId('cinemeet-invitation-submit').scrollIntoViewIfNeeded();
    await expect(page.getByTestId('cinemeet-invitation-submit')).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    await page.getByTestId('cinemeet-chat-panel').screenshot({ path: testInfo.outputPath(`cinemeet-cinema-first-${width}.png`) });
  });
}
