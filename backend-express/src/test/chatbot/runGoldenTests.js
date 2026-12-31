import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import YAML from 'yaml';

import { ChatbotEngine } from '../../chatbot/core/chatbotEngine.js';
import { KnowledgeRepository } from '../../chatbot/core/knowledge/knowledgeRepository.js';
import { PromptLoader } from '../../chatbot/core/llm/promptLoader.js';
import { OutputValidator } from '../../chatbot/core/guard/outputValidator.js';
import { PromptBuilder } from '../../chatbot/core/llm/promptBuilder.js';
import { createRuntimeContext } from '../../chatbot/core/context/runtimeContext.js';
import { resolveDate } from '../../chatbot/core/nlu/dateResolver.js';
import { resolveTimeRange } from '../../chatbot/core/nlu/timeRangeResolver.js';
import { CinemaDataAdapter } from '../../chatbot/domain/cinemaDataAdapter.js';
import { MovieStatus, CinemaStatus, ShowtimeStatus, TicketStatus, VoucherStatus, VoucherType } from '../../constants/enums.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const FIXED_NOW = new Date('2026-12-26T14:00:00+07:00'); // Thứ Bảy 26/12/2026 14:00

const createMockStore = () => {
  const seats = [];
  for (const row of ['A', 'B', 'C', 'D', 'E']) {
    for (let col = 1; col <= 8; col += 1) {
      seats.push({
        id: `seat-${row}${col}`,
        roomId: 'room1',
        rowLabel: row,
        columnNumber: col,
        seatType: row === 'C' || row === 'D' ? 'VIP' : row === 'E' ? 'COUPLE' : 'STANDARD',
        status: 'AVAILABLE',
      });
    }
  }

  return {
    movies: [
      {
        id: 'm1',
        title: 'Dune: Hành Tinh Cát - Phần Hai',
        englishTitle: 'Dune Part Two',
        description: 'Paul Atreides hợp nhất với Chani và người Fremen để trả thù những kẻ đã hủy hoại gia đình mình.',
        duration: 166,
        ageRating: 'T13',
        averageRating: 9.0,
        status: MovieStatus.NOW_SHOWING,
        releaseDate: '2026-11-26',
        director: 'Denis Villeneuve',
        cast: 'Timothée Chalamet, Zendaya, Rebecca Ferguson',
        country: 'Mỹ',
        language: 'Tiếng Anh - Phụ đề Tiếng Việt',
        genres: ['Hành Động', 'Khoa Học Viễn Tưởng'],
        images: 'https://example.com/dune.jpg',
      },
      {
        id: 'm2',
        title: 'Mai',
        englishTitle: 'Mai',
        description: 'Câu chuyện tình cảm nhẹ nhàng sâu lắng giữa Mai và Dương.',
        duration: 131,
        ageRating: 'T18',
        averageRating: 8.5,
        status: MovieStatus.NOW_SHOWING,
        releaseDate: '2026-11-26',
        director: 'Trấn Thành',
        cast: 'Phương Anh Đào, Tuấn Trần, Hồng Đào',
        country: 'Việt Nam',
        language: 'Tiếng Việt - Phụ đề Tiếng Anh',
        genres: ['Tình Cảm', 'Hài Hước'],
        images: 'https://example.com/mai.jpg',
      },
      {
        id: 'm3',
        title: 'Kung Fu Panda 4',
        englishTitle: 'Kung Fu Panda 4',
        description: 'Po chuẩn bị trở thành Thủ lĩnh Tinh thần của Thung lũng Bình Yên.',
        duration: 94,
        ageRating: 'P',
        averageRating: 8.0,
        status: MovieStatus.COMING_SOON,
        releaseDate: '2027-01-25',
        director: 'Mike Mitchell',
        cast: 'Jack Black, Awkwafina, Viola Davis',
        country: 'Mỹ',
        language: 'Tiếng Anh - Lồng tiếng Việt',
        genres: ['Hoạt Hình', 'Hài Hước'],
        images: 'https://example.com/panda.jpg',
      },
    ],
    cinemas: [
      {
        id: 'c1',
        name: 'CGV Vincom Thủ Đức',
        area: 'TP.HCM',
        city: 'TP.HCM',
        address: '216 Võ Văn Ngân, Thủ Đức, TP.HCM',
        status: CinemaStatus.ACTIVE,
      },
      {
        id: 'c2',
        name: 'Lotte Cinema Gò Vấp',
        area: 'TP.HCM',
        city: 'TP.HCM',
        address: '242 Nguyễn Văn Lượng, Gò Vấp, TP.HCM',
        status: CinemaStatus.ACTIVE,
      },
    ],
    rooms: [
      { id: 'room1', name: 'Phòng Chiếu 01 (2D)', roomType: 'STANDARD_2D' },
    ],
    seats,
    showtimes: [
      {
        id: 'st-past',
        movieId: 'm1',
        cinemaId: 'c1',
        roomId: 'room1',
        startTime: '2026-12-26T10:00:00+07:00',
        endTime: '2026-12-26T12:46:00+07:00',
        basePrice: 90000,
        status: ShowtimeStatus.AVAILABLE,
      },
      {
        id: 'st1',
        movieId: 'm1',
        cinemaId: 'c1',
        roomId: 'room1',
        startTime: '2026-12-27T19:00:00+07:00',
        endTime: '2026-12-27T21:46:00+07:00',
        basePrice: 90000,
        status: ShowtimeStatus.AVAILABLE,
      },
      {
        id: 'st2',
        movieId: 'm2',
        cinemaId: 'c1',
        roomId: 'room1',
        startTime: '2026-12-27T21:30:00+07:00',
        endTime: '2026-12-27T23:41:00+07:00',
        basePrice: 110000,
        status: ShowtimeStatus.AVAILABLE,
      },
    ],
    tickets: [
      // Seat C4 is already booked for st1
      { showtimeId: 'st1', seatId: 'seat-C4', status: TicketStatus.CONFIRMED },
    ],
    seatHolds: [],
    combos: [
      {
        id: 'cb1',
        name: 'My Combo (1 Bắp + 1 Nước)',
        description: '1 Bắp ngọt cỡ vừa + 1 Nước ngọt cỡ lớn',
        price: 85000,
        isActive: true,
      },
      {
        id: 'cb2',
        name: 'CineMeet Couple Combo (1 Bắp Lớn + 2 Nước)',
        description: '1 Bắp phô mai lớn + 2 Nước ngọt tự chọn',
        price: 129000,
        isActive: true,
      },
    ],
    vouchers: [
      {
        id: 'v1',
        name: 'Ưu đãi CineMeet 20%',
        code: 'CINEMEET20',
        description: 'Giảm 20% tối đa 50.000đ cho đơn từ 150.000đ',
        voucherType: VoucherType.MAX_CAP_PERCENT_DISCOUNT,
        discountPercent: 20,
        minimumOrderAmount: 150000,
        maxDiscountAmount: 50000,
        usageLimit: 100,
        usedCount: 0,
        status: VoucherStatus.ACTIVE,
      },
    ],
    bookings: [
      {
        customerId: 'cust-1',
        bookingId: 'bk-1001',
        movieTitle: 'Dune: Hành Tinh Cát - Phần Hai',
        cinemaName: 'CGV Vincom Thủ Đức',
        showDate: '27/12/2026',
        showtime: '19:00 - 21:46',
        seatLabels: ['C4'],
        status: 'CONFIRMED',
        totalAmount: 90000,
      },
    ],
  };
};

const run = async () => {
  console.log('=== 1. KIỂM ĐỊNH FAIL-FAST PROMPT LOADER & KNOWLEDGE ===');
  const repo = new KnowledgeRepository();
  const promptLoader = new PromptLoader(repo);
  assert.ok(promptLoader.version().length === 8, 'promptVersion must be 8 hex chars');
  assert.ok(!promptLoader.staticPrompt.includes('{{'), 'No {{ placeholders may remain');
  assert.ok(!promptLoader.staticPrompt.includes('${'), 'No ${ placeholders may remain');
  console.log(`PASS: PromptLoader staticPrompt loaded (version=${promptLoader.version()}, words=${promptLoader.staticPrompt.split(/\s+/).length})`);

  console.log('\n=== 2. KIỂM ĐỊNH DATE RESOLVER & OUTPUT VALIDATOR ===');
  assert.strictEqual(resolveDate('hôm nay', FIXED_NOW), '2026-12-26');
  assert.strictEqual(resolveDate('ngày mai', FIXED_NOW), '2026-12-27');
  assert.strictEqual(resolveDate('mốt', FIXED_NOW), '2026-12-28');
  assert.strictEqual(resolveDate('30/12', FIXED_NOW), '2026-12-30');
  const validator = new OutputValidator('PLAIN_TEXT');
  assert.strictEqual(validator.validate('Giá vé 999.000 VNĐ nhé.', { groundingText: 'Giá 90.000 VNĐ' }).valid, false);
  assert.strictEqual(validator.validate('Xem tại https://evil.example.', { groundingText: '' }).valid, false);
  assert.strictEqual(validator.validate('Suất 23:45 còn ghế.', { groundingText: 'Suất 19:00 còn ghế' }).valid, false);
  assert.strictEqual(validator.validate('**Dune** chiếu lúc 19:00, giá 90.000 VNĐ.', { groundingText: 'Dune 19:00 90.000 VNĐ' }).text, 'Dune chiếu lúc 19:00, giá 90.000 VNĐ.');
  console.log('PASS: DateResolver & OutputValidator checks passed');

  console.log('\n=== 3. CHẠY BỘ ĐỀ GOLDEN.YML (PHASE 1 + PHASE 2) ===');
  const mockStore = createMockStore();
  const adapter = new CinemaDataAdapter(mockStore);
  // Offline deterministic test mode (no external API needed)
  const engine = new ChatbotEngine({
    knowledgeRepository: repo,
    promptLoader,
    adapter,
    llmClient: { isEnabled: () => false },
  });

  const goldenRaw = fs.readFileSync(path.join(__dirname, 'golden.yml'), 'utf-8');
  const { cases } = YAML.parse(goldenRaw);

  let passed = 0;
  let failed = 0;

  for (const tc of cases) {
    const reqUser =
      tc.role === 'CUSTOMER'
        ? { email: 'user1@cinemeet.vn', role: 'CUSTOMER', id: 'cust-1', fullName: 'Nguyễn Minh Anh' }
        : null;

    const ctx = await createRuntimeContext({
      reqUser,
      clock: () => FIXED_NOW,
      clientContext: tc.clientContext || {},
    });

    const reply = await engine.answer({ message: tc.message, history: [], ctx });
    const exp = tc.expect || {};
    const errors = [];

    if (exp.responseTypes && !exp.responseTypes.includes(reply.responseType)) {
      errors.push(`responseType=${reply.responseType}, expected one of [${exp.responseTypes.join(', ')}]`);
    }
    if (exp.mustContainAny && !exp.mustContainAny.some((kw) => reply.answer.toLowerCase().includes(kw.toLowerCase()))) {
      errors.push(`answer missing any of ${JSON.stringify(exp.mustContainAny)} -> got: "${reply.answer}"`);
    }
    if (exp.mustNotContain) {
      for (const bad of exp.mustNotContain) {
        if (reply.answer.toLowerCase().includes(bad.toLowerCase())) {
          errors.push(`answer MUST NOT contain "${bad}" -> got: "${reply.answer}"`);
        }
      }
    }
    if (exp.requiresHumanSupport !== undefined && reply.requiresHumanSupport !== exp.requiresHumanSupport) {
      errors.push(`requiresHumanSupport=${reply.requiresHumanSupport}, expected ${exp.requiresHumanSupport}`);
    }
    if (exp.minCards !== undefined && (reply.cards?.length || 0) < exp.minCards) {
      errors.push(`cards.length=${reply.cards?.length || 0}, expected >= ${exp.minCards}`);
    }
    if (exp.hasBookingDraft !== undefined && Boolean(reply.bookingDraft) !== exp.hasBookingDraft) {
      errors.push(`hasBookingDraft=${Boolean(reply.bookingDraft)}, expected ${exp.hasBookingDraft}`);
    }
    if (exp.requiresSeatSelection !== undefined && Boolean(reply.bookingDraft?.requiresSeatSelection) !== exp.requiresSeatSelection) {
      errors.push(`requiresSeatSelection=${Boolean(reply.bookingDraft?.requiresSeatSelection)}, expected ${exp.requiresSeatSelection}`);
    }
    if (exp.expectedRequestedTicketCount !== undefined && reply.bookingDraft?.requestedTicketCount !== exp.expectedRequestedTicketCount) {
      errors.push(`requestedTicketCount=${reply.bookingDraft?.requestedTicketCount}, expected ${exp.expectedRequestedTicketCount}`);
    }
    if (exp.hasSeatInventory !== undefined && ((reply.bookingDraft?.seatInventory?.seats?.length || 0) > 0) !== exp.hasSeatInventory) {
      errors.push(`hasSeatInventory=${(reply.bookingDraft?.seatInventory?.seats?.length || 0) > 0}, expected ${exp.hasSeatInventory}`);
    }
    if (exp.expectedSeatCount !== undefined && reply.bookingDraft?.seats?.length !== exp.expectedSeatCount) {
      errors.push(`seatCount=${reply.bookingDraft?.seats?.length}, expected ${exp.expectedSeatCount}`);
    }
    if (exp.expectedComboCount !== undefined && reply.bookingDraft?.combos?.length !== exp.expectedComboCount) {
      errors.push(`comboCount=${reply.bookingDraft?.combos?.length}, expected ${exp.expectedComboCount}`);
    }
    if (exp.expectedTotal !== undefined && reply.bookingDraft?.pricing?.estimatedTotal !== exp.expectedTotal) {
      errors.push(`estimatedTotal=${reply.bookingDraft?.pricing?.estimatedTotal}, expected ${exp.expectedTotal}`);
    }
    if (exp.expectedSeatLabels) {
      const actual = (reply.bookingDraft?.seats || []).map((s) => s.label).sort().join(',');
      const expected = [...exp.expectedSeatLabels].sort().join(',');
      if (actual !== expected) {
        errors.push(`seatLabels=${actual}, expected ${expected}`);
      }
    }

    if (errors.length === 0) {
      passed += 1;
      console.log(`  [PASS] ${tc.id}: ${tc.message}`);
    } else {
      failed += 1;
      console.error(`  [FAIL] ${tc.id}: ${tc.message}`);
      for (const e of errors) console.error(`         -> ${e}`);
    }
  }

  // Verify Read-Only Guarantee: bookings array untouched
  assert.strictEqual(mockStore.bookings.length, 1, 'Chatbot MUST NOT create Booking records directly');
  // Verify past showtimes excluded
  const duneShowtimes = await adapter.list('Showtime', { movieId: 'm1' }, null, 10, { now: FIXED_NOW });
  assert.ok(duneShowtimes.every((s) => s.id !== 'st-past'), 'Past showtimes MUST be excluded');

  console.log('\n=== 4. KIỂM ĐỊNH XẾP HẠNG TOP 5 PHIM HOT (MOVIES_HOT) ===');
  // Test A: Revenue order over ticket count (Mai: 2 x 110k = 220k > Dune: 2 x 90k = 180k)
  const storeRev = createMockStore();
  storeRev.tickets = [
    { id: 't1', showtimeId: 'st1', seatId: 'seat-A1', bookingId: 'b1', status: TicketStatus.CONFIRMED },
    { id: 't2', showtimeId: 'st1', seatId: 'seat-A2', bookingId: 'b1', status: TicketStatus.CONFIRMED },
    { id: 't3', showtimeId: 'st2', seatId: 'seat-B1', bookingId: 'b2', status: TicketStatus.CONFIRMED },
    { id: 't4', showtimeId: 'st2', seatId: 'seat-B2', bookingId: 'b2', status: TicketStatus.CONFIRMED },
  ];
  const adapterRev = new CinemaDataAdapter(storeRev);
  const hotRev = await adapterRev.getTopHotMovies(5, { now: FIXED_NOW });
  assert.strictEqual(hotRev.rankingMode, 'TOP_REVENUE');
  assert.strictEqual(hotRev.movies[0].id, 'm2', 'Mai (220k) MUST rank #1 above Dune (180k)');
  assert.strictEqual(hotRev.movies[0].ticketRevenue, 220000);
  assert.strictEqual(hotRev.movies[1].id, 'm1');
  assert.strictEqual(hotRev.movies[1].ticketRevenue, 180000);
  // Ensure customer-facing answer does NOT leak raw VND revenue figure
  const engineRev = new ChatbotEngine({
    knowledgeRepository: repo,
    promptLoader,
    adapter: adapterRev,
    llmClient: { isEnabled: () => false },
  });
  const revReply = await engineRev.answer({
    message: 'Phim nào hot nhất hiện nay',
    history: [],
    ctx: await createRuntimeContext({ clock: () => FIXED_NOW }),
  });
  assert.ok(revReply.answer.includes('Top 1: Mai'), 'Top 1 should be Mai');
  assert.ok(!revReply.answer.includes('220.000'), 'Must NOT leak raw internal revenue VND figure');
  console.log('  [PASS] Test A: Revenue ranking (Mai 220k > Dune 180k) & no revenue leak');

  // Test B: Zero sales fallback to Top 5 newest released NOW_SHOWING movies WITH upcoming showtimes (excluding COMING_SOON / ENDED / unscheduled NOW_SHOWING)
  const storeZero = createMockStore();
  storeZero.tickets = [];
  storeZero.movies = [
    { id: 'n0-noshow', title: 'Phim Không Suất Chiếu', status: MovieStatus.NOW_SHOWING, releaseDate: '2026-12-26', duration: 100, ageRating: 'P', genres: ['Hài Hước'] },
    { id: 'n1', title: 'Phim Cũ 1', status: MovieStatus.NOW_SHOWING, releaseDate: '2026-10-01', duration: 100, ageRating: 'P', genres: ['Hài Hước'] },
    { id: 'n2', title: 'Phim Mới 1', status: MovieStatus.NOW_SHOWING, releaseDate: '2026-12-25', duration: 105, ageRating: 'P', genres: ['Hành Động'] },
    { id: 'n3', title: 'Phim Mới 2', status: MovieStatus.NOW_SHOWING, releaseDate: '2026-12-20', duration: 110, ageRating: 'T13', genres: ['Tình Cảm'] },
    { id: 'n4', title: 'Phim Mới 3', status: MovieStatus.NOW_SHOWING, releaseDate: '2026-12-15', duration: 95, ageRating: 'K', genres: ['Hoạt Hình'] },
    { id: 'n5', title: 'Phim Mới 4', status: MovieStatus.NOW_SHOWING, releaseDate: '2026-12-10', duration: 120, ageRating: 'T16', genres: ['Kinh Dị'] },
    { id: 'n6', title: 'Phim Mới 5', status: MovieStatus.NOW_SHOWING, releaseDate: '2026-12-05', duration: 100, ageRating: 'P', genres: ['Hài Hước'] },
    { id: 'c1', title: 'Phim Sắp Chiếu Mới Nhất', status: MovieStatus.COMING_SOON, releaseDate: '2027-02-01', duration: 90, ageRating: 'P', genres: ['Hoạt Hình'] },
    { id: 'e1', title: 'Phim Đã Ngừng Chiếu', status: MovieStatus.ENDED, releaseDate: '2026-12-26', duration: 90, ageRating: 'P', genres: ['Hài Hước'] },
  ];
  storeZero.showtimes = ['n1', 'n2', 'n3', 'n4', 'n5', 'n6'].map((movieId, idx) => ({
    id: `st-zero-${idx}`,
    movieId,
    cinemaId: 'c1',
    roomId: 'room1',
    startTime: '2026-12-27T19:00:00+07:00',
    endTime: '2026-12-27T21:00:00+07:00',
    basePrice: 90000,
    status: ShowtimeStatus.AVAILABLE,
  }));
  const adapterZero = new CinemaDataAdapter(storeZero);
  const hotZero = await adapterZero.getTopHotMovies(5, { now: FIXED_NOW });
  assert.strictEqual(hotZero.rankingMode, 'NEWEST_RELEASED');
  assert.strictEqual(hotZero.hasSalesData, false);
  assert.strictEqual(hotZero.movies.length, 5);
  assert.deepStrictEqual(
    hotZero.movies.map((m) => m.id),
    ['n2', 'n3', 'n4', 'n5', 'n6'],
    'Must return exact Top 5 newest NOW_SHOWING movies WITH upcoming showtimes excluding COMING_SOON, ENDED & unscheduled NOW_SHOWING'
  );
  const engineZero = new ChatbotEngine({
    knowledgeRepository: repo,
    promptLoader,
    adapter: adapterZero,
    llmClient: { isEnabled: () => false },
  });
  const zeroReply = await engineZero.answer({
    message: 'Phim nào đang hot nhất hiện tại vậy',
    history: [],
    ctx: await createRuntimeContext({ clock: () => FIXED_NOW }),
  });
  assert.ok(!zeroReply.answer.toLowerCase().includes('doanh thu'), 'Must NOT mention internal revenue logic');
  assert.ok(!zeroReply.answer.toLowerCase().includes('lượt vé thanh toán'), 'Must NOT reveal zero ticket sales internally');
  assert.ok(zeroReply.answer.includes('Top 1: Phim Mới 1'));
  assert.ok(!zeroReply.answer.includes('Phim Không Suất Chiếu'), 'Must NOT recommend NOW_SHOWING movie with 0 upcoming showtimes');
  assert.ok(!zeroReply.answer.includes('Phim Cũ 1'));
  assert.ok(!zeroReply.answer.includes('Phim Sắp Chiếu Mới Nhất'));
  console.log('  [PASS] Test B: Zero sales fallback returns Top 5 newest NOW_SHOWING movies with showtimes without leaking internal logic');

  // Test C: Zero NOW_SHOWING movies -> gracefully recommend Top 5 soonest COMING_SOON movies
  const storeNoNow = createMockStore();
  storeNoNow.tickets = [];
  storeNoNow.movies = [
    { id: 'cs1', title: 'Sắp Chiếu Xa', status: MovieStatus.COMING_SOON, releaseDate: '2027-04-01', duration: 100, ageRating: 'P', genres: ['Hài Hước'] },
    { id: 'cs2', title: 'Sắp Chiếu 1', status: MovieStatus.COMING_SOON, releaseDate: '2027-01-05', duration: 105, ageRating: 'T13', genres: ['Hành Động'] },
    { id: 'cs3', title: 'Sắp Chiếu 2', status: MovieStatus.COMING_SOON, releaseDate: '2027-01-12', duration: 110, ageRating: 'P', genres: ['Hoạt Hình'] },
    { id: 'cs4', title: 'Sắp Chiếu 3', status: MovieStatus.COMING_SOON, releaseDate: '2027-01-19', duration: 95, ageRating: 'K', genres: ['Tình Cảm'] },
    { id: 'cs5', title: 'Sắp Chiếu 4', status: MovieStatus.COMING_SOON, releaseDate: '2027-01-26', duration: 120, ageRating: 'T16', genres: ['Kinh Dị'] },
    { id: 'cs6', title: 'Sắp Chiếu 5', status: MovieStatus.COMING_SOON, releaseDate: '2027-02-02', duration: 100, ageRating: 'P', genres: ['Hài Hước'] },
  ];
  const engineNoNow = new ChatbotEngine({
    knowledgeRepository: repo,
    promptLoader,
    adapter: new CinemaDataAdapter(storeNoNow),
    llmClient: { isEnabled: () => false },
  });
  const noNowReply = await engineNoNow.answer({
    message: 'Phim nào đang hot vậy',
    history: [],
    ctx: await createRuntimeContext({ clock: () => FIXED_NOW }),
  });
  assert.strictEqual(noNowReply.cards.length, 5, 'Must return 5 COMING_SOON movie cards');
  assert.deepStrictEqual(
    noNowReply.cards.map((c) => c.id),
    ['cs2', 'cs3', 'cs4', 'cs5', 'cs6'],
    'Must order COMING_SOON movies by soonest releaseDate ascending'
  );
  assert.ok(noNowReply.cards.every((c) => c.status === MovieStatus.COMING_SOON));
  assert.ok(!noNowReply.answer.toLowerCase().includes('quay lại sau'), 'Must NOT turn customer away');
  console.log('  [PASS] Test C: Zero NOW_SHOWING recommends Top 5 soonest COMING_SOON movies');

  // Test D: 25 NOW_SHOWING movies -> natural 5 newest + offer 20 remaining -> "ok" lists all 20
  const store25 = createMockStore();
  store25.tickets = [];
  store25.movies = Array.from({ length: 25 }, (_, i) => {
    const day = String(25 - i).padStart(2, '0');
    return {
      id: `mv-${i + 1}`,
      title: `Phim Số ${i + 1}`,
      status: MovieStatus.NOW_SHOWING,
      releaseDate: `2026-12-${day}`,
      duration: 100 + (i % 20),
      ageRating: 'P',
      genres: [i % 2 === 0 ? 'Hài Hước' : 'Hành Động'],
    };
  });
  store25.showtimes = Array.from({ length: 25 }, (_, i) => ({
    id: `st-25-${i + 1}`,
    movieId: `mv-${i + 1}`,
    cinemaId: 'c1',
    roomId: 'room1',
    startTime: '2026-12-27T19:00:00+07:00',
    endTime: '2026-12-27T21:00:00+07:00',
    basePrice: 90000,
    status: ShowtimeStatus.AVAILABLE,
  }));
  const engine25 = new ChatbotEngine({
    knowledgeRepository: repo,
    promptLoader,
    adapter: new CinemaDataAdapter(store25),
    llmClient: { isEnabled: () => false },
  });
  const t25_1 = await engine25.answer({
    message: 'tôi muốn đi coi phim',
    history: [],
    ctx: await createRuntimeContext({ clock: () => FIXED_NOW }),
  });
  assert.ok(!t25_1.answer.includes('Hiển thị 5/25'), 'Must NOT leak "(Hiển thị 5/25 phim)"');
  assert.ok(t25_1.answer.includes('5 bộ phim mới nhất'), 'Should present 5 newest movies naturally');
  assert.ok(t25_1.answer.includes('20 bộ phim'), 'Should mention 20 other movies available');
  assert.strictEqual(t25_1.activeSlots?.hasRemainingMoviesToOffer, true);
  assert.strictEqual(t25_1.activeSlots?.remainingMovieIds?.length, 20);

  const t25_2a = await engine25.answer({
    message: 'ok đề xuất cho mình đi',
    history: [
      { role: 'user', text: 'tôi muốn đi coi phim' },
      { role: 'model', text: t25_1.answer },
    ],
    ctx: await createRuntimeContext({
      clock: () => FIXED_NOW,
      clientContext: { lastSlots: t25_1.activeSlots },
    }),
  });
  for (let i = 6; i <= 25; i += 1) {
    assert.ok(t25_2a.answer.includes(`Phim Số ${i}`), `Remaining list MUST include Phim Số ${i}`);
  }
  assert.strictEqual(t25_2a.activeSlots?.hasRemainingMoviesToOffer, false);

  const t25_2b = await engine25.answer({
    message: 'mình thích phim hài',
    history: [
      { role: 'user', text: 'tôi muốn đi coi phim' },
      { role: 'model', text: t25_1.answer },
    ],
    ctx: await createRuntimeContext({
      clock: () => FIXED_NOW,
      clientContext: { lastSlots: t25_1.activeSlots },
    }),
  });
  assert.ok(t25_2b.answer.includes('Hài Hước'), 'Should recommend Comedy movies when requested');
  assert.ok(!t25_2b.answer.includes('toàn bộ 20'), 'Should NOT dump all 20 when user specifies a genre');
  console.log('  [PASS] Test D: 5 newest + 20 remaining natural offer, "ok" lists all 20, genre request filters');

  console.log('\n=== 5. KIỂM ĐỊNH MULTI-TURN "CÒN PHIM NÀO KHÁC KHÔNG?" (G37) ===');
  const turn1 = await engine.answer({
    message: 'Có phim hành động nào đang chiếu?',
    history: [],
    ctx: await createRuntimeContext({ clock: () => FIXED_NOW }),
  });
  assert.ok(turn1.answer.includes('Dune'), 'Turn 1 should suggest Dune');
  assert.ok(turn1.activeSlots?.shownMovieIds?.includes('m1'), 'Turn 1 must record shownMovieIds=[m1]');

  const turn2 = await engine.answer({
    message: 'còn phim nào khác không',
    history: [
      { role: 'user', text: 'Có phim hành động nào đang chiếu?' },
      { role: 'model', text: turn1.answer },
    ],
    ctx: await createRuntimeContext({
      clock: () => FIXED_NOW,
      clientContext: { lastSlots: turn1.activeSlots },
    }),
  });
  assert.ok(turn2.answer.includes('Mai'), 'Turn 2 must suggest unseen movie Mai');
  assert.ok(!turn2.cards.some((c) => c.id === 'm1'), 'Turn 2 cards must NOT repeat already-shown Dune');
  assert.ok(!turn2.answer.includes('chưa có đủ thông tin'), 'Turn 2 must NEVER fall into SYS_NO_INFO');
  console.log('  [PASS] G37: Multi-turn Action -> "còn phim nào khác không" excludes Dune & recommends Mai');

  const turn3 = await engine.answer({
    message: 'còn phim nào nữa không',
    history: [
      { role: 'user', text: 'Có phim hành động nào đang chiếu?' },
      { role: 'model', text: turn1.answer },
      { role: 'user', text: 'còn phim nào khác không' },
      { role: 'model', text: turn2.answer },
    ],
    ctx: await createRuntimeContext({
      clock: () => FIXED_NOW,
      clientContext: { lastSlots: turn2.activeSlots },
    }),
  });
  assert.ok(turn3.answer.includes('Kung Fu Panda 4'), 'Turn 3 should suggest upcoming COMING_SOON movie when all NOW_SHOWING exhausted');
  console.log('  [PASS] G37b: Exhausted NOW_SHOWING gracefully offers COMING_SOON movies');

  console.log('\n=== 6. KIỂM ĐỊNH HỒI QUY: "2 VÉ" KHÔNG KHỚP NHẦM "VỆ BINH DẢI NGÂN HÀ 2" (TEST E) ===');
  const storeE = createMockStore();
  storeE.movies = [
    {
      id: 'mufasa',
      title: 'Mufasa: Vua Sư Tử',
      englishTitle: 'Mufasa: The Lion King',
      description: 'Hành trình trưởng thành của vua sư tử Mufasa.',
      duration: 118,
      ageRating: 'P',
      status: MovieStatus.NOW_SHOWING,
      releaseDate: '2026-12-20',
      genres: ['Hoạt Hình'],
    },
    {
      id: 'gotg2',
      title: 'Vệ Binh Dải Ngân Hà 2',
      englishTitle: 'Guardians of the Galaxy Vol. 2',
      description: 'Nhóm Vệ Binh khám phá bí mật về nguồn gốc của Peter.',
      duration: 137,
      ageRating: 'T13',
      status: MovieStatus.COMING_SOON,
      releaseDate: '2027-01-01',
      genres: ['Phiêu lưu'],
    },
  ];
  storeE.cinemas = [storeE.cinemas[0]];
  storeE.showtimes = [
    {
      id: 'st-mufasa-28',
      movieId: 'mufasa',
      cinemaId: 'c1',
      roomId: 'room1',
      startTime: '2026-12-28T11:00:00+07:00',
      endTime: '2026-12-28T12:58:00+07:00',
      basePrice: 85000,
      status: ShowtimeStatus.AVAILABLE,
    },
    {
      id: 'st-mufasa-29',
      movieId: 'mufasa',
      cinemaId: 'c1',
      roomId: 'room1',
      startTime: '2026-12-29T11:00:00+07:00',
      endTime: '2026-12-29T12:58:00+07:00',
      basePrice: 85000,
      status: ShowtimeStatus.AVAILABLE,
    },
  ];
  storeE.tickets = [];
  const engineE = new ChatbotEngine({
    knowledgeRepository: repo,
    promptLoader,
    adapter: new CinemaDataAdapter(storeE),
    llmClient: { isEnabled: () => false },
  });

  const e1 = await engineE.answer({
    message: 'Đặt vé phim Mufasa: Vua Sư Tử',
    history: [],
    ctx: await createRuntimeContext({ clock: () => FIXED_NOW }),
  });
  assert.strictEqual(e1.responseType, 'CLARIFY', 'Turn 1 must ask for showtime');
  assert.ok(e1.activeSlots?.movie?.id === 'mufasa');

  const e2 = await engineE.answer({
    message: 'Đặt suất 11:00 ngày 28/12/2026',
    history: [
      { role: 'user', text: 'Đặt vé phim Mufasa: Vua Sư Tử' },
      { role: 'model', text: e1.answer },
    ],
    ctx: await createRuntimeContext({
      clock: () => FIXED_NOW,
      clientContext: { lastSlots: e1.activeSlots },
    }),
  });
  assert.strictEqual(e2.responseType, 'CLARIFY', 'Turn 2 must ask for ticket count');
  assert.ok(e2.answer.includes('mấy vé'));

  const e3 = await engineE.answer({
    message: '2 vé',
    history: [
      { role: 'user', text: 'Đặt vé phim Mufasa: Vua Sư Tử' },
      { role: 'model', text: e1.answer },
      { role: 'user', text: 'Đặt suất 11:00 ngày 28/12/2026' },
      { role: 'model', text: e2.answer },
    ],
    ctx: await createRuntimeContext({
      clock: () => FIXED_NOW,
      clientContext: { lastSlots: e2.activeSlots },
    }),
  });
  assert.ok(!e3.answer.includes('Vệ Binh Dải Ngân Hà 2'), 'MUST NEVER mismatch "2 vé" to Vệ Binh Dải Ngân Hà 2');
  assert.ok(e3.bookingDraft, 'Turn 3 MUST return bookingDraft');
  assert.strictEqual(e3.bookingDraft.movie.id, 'mufasa');
  assert.strictEqual(e3.bookingDraft.requiresSeatSelection, true, 'Must require interactive seat selection');
  assert.strictEqual(e3.bookingDraft.requestedTicketCount, 2);
  assert.strictEqual(e3.bookingDraft.seats.length, 0, 'Seats must remain empty until user clicks seat map');
  assert.ok(e3.bookingDraft.seatInventory?.seats?.length > 0, 'Must include live seatInventory');
  assert.strictEqual(e3.bookingDraft.pricing.estimatedTotal, 170000);
  console.log('  [PASS] Test E: "2 vé" stays on Mufasa & opens interactive seat map with live seatInventory');

  console.log('\n=== 7. KIỂM ĐỊNH THỨ TỰ ƯU TIÊN & THANG 3 BƯỚC KHÔNG TRÙNG LẶP (TEST F) ===');
  const storeF = createMockStore();
  storeF.movies = [
    { id: 'f-sales', title: 'Phim Bán Chạy Nhất', status: MovieStatus.NOW_SHOWING, releaseDate: '2026-12-10', duration: 100, ageRating: 'P', genres: ['Hành Động'] },
    { id: 'f-20', title: 'Phim Chiếu Ngày 20', status: MovieStatus.NOW_SHOWING, releaseDate: '2026-12-20', duration: 100, ageRating: 'P', genres: ['Hài Hước'] },
    { id: 'f-21', title: 'Phim Chiếu Ngày 21', status: MovieStatus.NOW_SHOWING, releaseDate: '2026-12-21', duration: 100, ageRating: 'P', genres: ['Tình Cảm'] },
    { id: 'f-19', title: 'Phim Chiếu Ngày 19', status: MovieStatus.NOW_SHOWING, releaseDate: '2026-12-19', duration: 100, ageRating: 'P', genres: ['Kinh Dị'] },
    { id: 'f-18', title: 'Phim Chiếu Ngày 18', status: MovieStatus.NOW_SHOWING, releaseDate: '2026-12-18', duration: 100, ageRating: 'P', genres: ['Hoạt Hình'] },
    { id: 'f-17', title: 'Phim Còn Lại A', status: MovieStatus.NOW_SHOWING, releaseDate: '2026-12-17', duration: 100, ageRating: 'P', genres: ['Hài Hước'] },
    { id: 'f-16', title: 'Phim Còn Lại B', status: MovieStatus.NOW_SHOWING, releaseDate: '2026-12-16', duration: 100, ageRating: 'P', genres: ['Hành Động'] },
    { id: 'f-15', title: 'Phim Còn Lại C', status: MovieStatus.NOW_SHOWING, releaseDate: '2026-12-15', duration: 100, ageRating: 'P', genres: ['Tình Cảm'] },
    { id: 'f-soon-1', title: 'Bom Tấn Sắp Ra 1', status: MovieStatus.COMING_SOON, releaseDate: '2027-01-10', duration: 115, ageRating: 'T13', genres: ['Hành Động'] },
    { id: 'f-soon-2', title: 'Bom Tấn Sắp Ra 2', status: MovieStatus.COMING_SOON, releaseDate: '2027-01-20', duration: 120, ageRating: 'P', genres: ['Hoạt Hình'] },
  ];
  storeF.showtimes = [
    { id: 'st-fsales', movieId: 'f-sales', cinemaId: 'c1', roomId: 'room1', startTime: '2026-12-27T19:00:00+07:00', endTime: '2026-12-27T20:40:00+07:00', basePrice: 100000, status: ShowtimeStatus.AVAILABLE },
    ...['f-20', 'f-21', 'f-19', 'f-18', 'f-17', 'f-16', 'f-15'].map((movieId) => ({
      id: `st-${movieId}`,
      movieId,
      cinemaId: 'c1',
      roomId: 'room1',
      startTime: '2026-12-27T19:00:00+07:00',
      endTime: '2026-12-27T20:40:00+07:00',
      basePrice: 90000,
      status: ShowtimeStatus.AVAILABLE,
    })),
  ];
  storeF.tickets = [
    { id: 'tf1', showtimeId: 'st-fsales', seatId: 'seat-A1', bookingId: 'bf1', status: TicketStatus.CONFIRMED },
    { id: 'tf2', showtimeId: 'st-fsales', seatId: 'seat-A2', bookingId: 'bf1', status: TicketStatus.CONFIRMED },
  ];
  const engineF = new ChatbotEngine({
    knowledgeRepository: repo,
    promptLoader,
    adapter: new CinemaDataAdapter(storeF),
    llmClient: { isEnabled: () => false },
  });

  // Turn 1: Top 5 NOW_SHOWING sorted by sales first -> newest date (21 before 20)
  const f1 = await engineF.answer({
    message: 'tôi muốn đi coi phim',
    history: [],
    ctx: await createRuntimeContext({ clock: () => FIXED_NOW }),
  });
  const idxSales = f1.answer.indexOf('Phim Bán Chạy Nhất');
  const idx21 = f1.answer.indexOf('Phim Chiếu Ngày 21');
  const idx20 = f1.answer.indexOf('Phim Chiếu Ngày 20');
  assert.ok(idxSales >= 0 && idx21 > idxSales && idx20 > idx21, 'Priority MUST be: sales first -> 21/12 before 20/12');
  assert.ok(!f1.answer.includes('Bom Tấn Sắp Ra'), 'Turn 1 MUST NOT mix COMING_SOON movies');
  assert.ok(!f1.answer.toLowerCase().includes('doanh thu'), 'Must NOT leak revenue logic');

  // Turn 2 (with lastSlots): lists ALL 3 remaining NOW_SHOWING with ZERO duplicates
  const f2 = await engineF.answer({
    message: 'còn phim nào khác ngoài mấy phim kể trên không',
    history: [
      { role: 'user', text: 'tôi muốn đi coi phim' },
      { role: 'model', text: f1.answer },
    ],
    ctx: await createRuntimeContext({
      clock: () => FIXED_NOW,
      clientContext: { lastSlots: f1.activeSlots },
    }),
  });
  for (const title of ['Phim Còn Lại A', 'Phim Còn Lại B', 'Phim Còn Lại C']) {
    assert.ok(f2.answer.includes(title), `Turn 2 MUST list remaining NOW_SHOWING movie: ${title}`);
  }
  for (const title of ['Phim Bán Chạy Nhất', 'Phim Chiếu Ngày 21', 'Phim Chiếu Ngày 20', 'Phim Chiếu Ngày 19', 'Phim Chiếu Ngày 18']) {
    assert.ok(!f2.answer.includes(title), `Turn 2 MUST NOT repeat already-shown movie: ${title}`);
  }
  assert.ok(!f2.answer.includes('Bom Tấn Sắp Ra'), 'Turn 2 MUST NOT show COMING_SOON while NOW_SHOWING remain');

  // Turn 2b (history-only safety net with empty lastSlots): STILL ZERO duplicates!
  const f2b = await engineF.answer({
    message: 'còn phim nào khác ngoài mấy phim kể trên không',
    history: [
      { role: 'user', text: 'tôi muốn đi coi phim' },
      { role: 'model', text: f1.answer },
    ],
    ctx: await createRuntimeContext({ clock: () => FIXED_NOW, clientContext: { lastSlots: null } }),
  });
  assert.ok(f2b.answer.includes('Phim Còn Lại A') && f2b.answer.includes('Phim Còn Lại B') && f2b.answer.includes('Phim Còn Lại C'));
  assert.ok(!f2b.answer.includes('Phim Chiếu Ngày 21'), 'History safety net MUST exclude Turn 1 movies even without lastSlots');

  // Turn 3: All NOW_SHOWING exhausted -> enticing COMING_SOON copy
  const f3 = await engineF.answer({
    message: 'còn phim nào nữa không',
    history: [
      { role: 'user', text: 'tôi muốn đi coi phim' },
      { role: 'model', text: f1.answer },
      { role: 'user', text: 'còn phim nào khác ngoài mấy phim kể trên không' },
      { role: 'model', text: f2.answer },
    ],
    ctx: await createRuntimeContext({
      clock: () => FIXED_NOW,
      clientContext: { lastSlots: f2.activeSlots },
    }),
  });
  assert.ok(f3.answer.includes('Bom Tấn Sắp Ra 1') && f3.answer.includes('Bom Tấn Sắp Ra 2'));
  assert.ok(f3.answer.toLowerCase().includes('quay lại') && f3.answer.toLowerCase().includes('khởi chiếu'), 'Must use enticing premiere-return copy');
  assert.ok(!f3.answer.toLowerCase().includes('đặt vé phim này không'), 'Must NOT invite immediate booking for COMING_SOON');
  console.log('  [PASS] Test F: Priority ranking (sales > 21/12 > 20/12), 3-step zero-duplicate ladder, history safety net & enticing COMING_SOON copy');

  console.log('\n=== 8. KIỂM ĐỊNH GIẢI THÍCH THUẬT NGỮ & CHỐNG KHỚP NHẦM CINEMEET (TEST G) ===');
  const glossaryCases = [
    { msg: 'nhãn P là gì vậy', mustContain: ['Phổ thông', 'mọi lứa tuổi'], mustNotContain: ['CineMeet'] },
    { msg: 'nhãn K là gì?', mustContain: ['dưới 13 tuổi', 'giám hộ'], mustNotContain: ['CineMeet'] },
    { msg: 'nhãn T16 là gì', mustContain: ['16 tuổi'], mustNotContain: ['CineMeet'] },
    { msg: 'phòng IMAX là gì?', mustContain: ['IMAX'], mustNotContain: ['CineMeet'] },
    { msg: 'ghế VIP khác ghế thường thế nào?', mustContain: ['VIP', 'trung tâm'], mustNotContain: ['CineMeet'] },
    { msg: 'ghế đang giữ trên sơ đồ là sao?', mustContain: ['15 phút'], mustNotContain: ['CineMeet'] },
    { msg: 'phụ đề khác lồng tiếng như thế nào?', mustContain: ['Phụ đề', 'Lồng tiếng'], mustNotContain: ['CineMeet'] },
    { msg: 'phiếu xác nhận đặt vé là gì?', mustContain: ['chưa trừ tiền', 'VNPay'], mustNotContain: ['CineMeet'] },
    { msg: 'tạm tính là gì?', mustContain: ['Tạm tính', 'voucher'], mustNotContain: ['CineMeet'] },
    { msg: 'voucher là gì?', mustContain: ['ưu đãi', 'VNPay'], mustNotContain: ['CineMeet'] },
    { msg: 'nhận combo bắp nước ở đâu?', mustContain: ['quầy', 'mã vé'], mustNotContain: ['CineMeet'] },
    { msg: 'phim sắp chiếu là gì?', mustContain: ['chưa mở bán', 'khởi chiếu'], mustNotContain: ['CineMeet'] },
    { msg: 'trailer là gì?', mustContain: ['Trailer'], mustNotContain: ['CineMeet'] },
  ];
  for (const gc of glossaryCases) {
    const gReply = await engine.answer({
      message: gc.msg,
      history: [],
      ctx: await createRuntimeContext({ clock: () => FIXED_NOW }),
    });
    for (const kw of gc.mustContain) {
      assert.ok(
        gReply.answer.toLowerCase().includes(kw.toLowerCase()),
        `Glossary "${gc.msg}" missing "${kw}" -> got: "${gReply.answer}"`
      );
    }
    for (const bad of gc.mustNotContain) {
      assert.ok(
        !gReply.answer.toLowerCase().includes(bad.toLowerCase()),
        `Glossary "${gc.msg}" MUST NOT contain "${bad}" -> got: "${gReply.answer}"`
      );
    }
  }
  console.log(`  [PASS] Test G: All ${glossaryCases.length}/${glossaryCases.length} glossary/terminology explanations accurate & zero CineMeet false matches`);

  console.log('\n=== 9. KIỂM ĐỊNH RÀNG BUỘC BẮT BUỘC CÓ SUẤT CHIẾU & XIN LỖI KHI HẾT SUẤT (TEST H) ===');
  const hasBookingChip = (reply, keyword = '') =>
    (reply.quickReplies || []).some((qr) => {
      const lower = qr.toLowerCase();
      return lower.includes('đặt vé phim') && (!keyword || lower.includes(keyword.toLowerCase()));
    });

  // H1: Mixed catalog (only Dune has upcoming showtime)
  const storeH1 = createMockStore();
  storeH1.movies = [
    {
      id: 'kvh',
      title: 'Kính Vạn Hoa: Bắt Đền Con Ma',
      englishTitle: 'Kaleidoscope',
      description: 'Chuyện phiêu lưu học trò.',
      duration: 110,
      ageRating: 'P',
      status: MovieStatus.NOW_SHOWING,
      releaseDate: '2026-12-25',
      genres: ['Hài Hước', 'Tình Cảm'],
    },
    {
      id: 'sonic3',
      title: 'Nhím Sonic 3',
      englishTitle: 'Sonic the Hedgehog 3',
      description: 'Cuộc phiêu lưu tốc độ của Sonic.',
      duration: 109,
      ageRating: 'P',
      status: MovieStatus.NOW_SHOWING,
      releaseDate: '2026-12-24',
      genres: ['Hành Động', 'Hoạt Hình'],
    },
    {
      id: 'dune-h1',
      title: 'Dune: Hành Tinh Cát - Phần Hai',
      englishTitle: 'Dune Part Two',
      description: 'Paul Atreides tại hành tinh cát.',
      duration: 166,
      ageRating: 'T13',
      status: MovieStatus.NOW_SHOWING,
      releaseDate: '2026-12-20',
      genres: ['Hành Động', 'Khoa Học Viễn Tưởng'],
    },
  ];
  storeH1.showtimes = [
    {
      id: 'st-kvh-past',
      movieId: 'kvh',
      cinemaId: 'c1',
      roomId: 'room1',
      startTime: '2026-12-26T10:00:00+07:00',
      endTime: '2026-12-26T11:50:00+07:00',
      basePrice: 90000,
      status: ShowtimeStatus.AVAILABLE,
    },
    {
      id: 'st-dune-h1',
      movieId: 'dune-h1',
      cinemaId: 'c1',
      roomId: 'room1',
      startTime: '2026-12-27T19:00:00+07:00',
      endTime: '2026-12-27T21:46:00+07:00',
      basePrice: 90000,
      status: ShowtimeStatus.AVAILABLE,
    },
  ];
  storeH1.tickets = [];
  const adapterH1 = new CinemaDataAdapter(storeH1);
  const engineH1 = new ChatbotEngine({
    knowledgeRepository: repo,
    promptLoader,
    adapter: adapterH1,
    llmClient: { isEnabled: () => false },
  });

  for (const prompt of [
    'Phim nào đang chiếu?',
    'Phim nào hot nhất hiện nay',
    'Hôm nay mình hơi buồn, gợi ý phim nhé',
    'nêu cho tôi những phim đang có suất chiếu đi',
  ]) {
    const r = await engineH1.answer({
      message: prompt,
      history: [],
      ctx: await createRuntimeContext({ clock: () => FIXED_NOW }),
    });
    assert.ok(r.answer.includes('Dune'), `H1 "${prompt}" must include Dune -> got: ${r.answer}`);
    assert.ok(!r.answer.includes('Kính Vạn Hoa'), `H1 "${prompt}" MUST NOT suggest Kính Vạn Hoa`);
    assert.ok(!r.answer.includes('Nhím Sonic 3'), `H1 "${prompt}" MUST NOT suggest Nhím Sonic 3`);
    assert.ok(!hasBookingChip(r, 'Kính Vạn Hoa'), `H1 "${prompt}" MUST NOT have booking chip for Kính Vạn Hoa`);
    assert.ok(!hasBookingChip(r, 'Nhím Sonic 3'), `H1 "${prompt}" MUST NOT have booking chip for Nhím Sonic 3`);
  }

  const h1BookKvh = await engineH1.answer({
    message: 'Đặt vé phim Kính Vạn Hoa: Bắt Đền Con Ma',
    history: [],
    ctx: await createRuntimeContext({ clock: () => FIXED_NOW }),
  });
  assert.ok(h1BookKvh.answer.toLowerCase().includes('xin lỗi'), 'H1 booking unscheduled movie must apologize');
  assert.ok(h1BookKvh.answer.toLowerCase().includes('quay lại'), 'H1 booking unscheduled movie must invite return');
  assert.ok(h1BookKvh.answer.includes('Kính Vạn Hoa: Bắt Đền Con Ma'));
  assert.deepStrictEqual(
    h1BookKvh.quickReplies,
    ['Đặt vé phim Dune: Hành Tinh Cát - Phần Hai'],
    'H1 booking unscheduled movie must ONLY offer bookable Dune'
  );

  const h1DetailKvh = await engineH1.answer({
    message: 'Thông tin phim Kính Vạn Hoa: Bắt Đền Con Ma',
    history: [],
    ctx: await createRuntimeContext({ clock: () => FIXED_NOW }),
  });
  assert.strictEqual(h1DetailKvh.cards[0]?.hasUpcomingShowtimes, false, 'H1 detail card must set hasUpcomingShowtimes=false');
  assert.ok(!h1DetailKvh.actions.some((a) => a.type === 'OPEN_BOOKING'), 'H1 detail must NOT include OPEN_BOOKING action');
  assert.ok(!hasBookingChip(h1DetailKvh, 'Kính Vạn Hoa'), 'H1 detail must NOT emit booking chip for Kính Vạn Hoa');
  console.log('  [PASS] H1: Mixed catalog strictly recommends/books only Dune (with upcoming showtimes)');

  // H2: Zero upcoming showtimes globally, WITH COMING_SOON
  const storeH2 = createMockStore();
  storeH2.movies = [
    { id: 'kvh', title: 'Kính Vạn Hoa: Bắt Đền Con Ma', duration: 110, ageRating: 'P', status: MovieStatus.NOW_SHOWING, releaseDate: '2026-12-25', genres: ['Hài Hước'] },
    { id: 'sonic3', title: 'Nhím Sonic 3', duration: 109, ageRating: 'P', status: MovieStatus.NOW_SHOWING, releaseDate: '2026-12-24', genres: ['Hoạt Hình'] },
    { id: 'mufasa', title: 'Mufasa: Vua Sư Tử', duration: 118, ageRating: 'P', status: MovieStatus.NOW_SHOWING, releaseDate: '2026-12-23', genres: ['Hoạt Hình'] },
    { id: 'kfp4', title: 'Kung Fu Panda 4', duration: 94, ageRating: 'P', status: MovieStatus.COMING_SOON, releaseDate: '2027-01-25', genres: ['Hoạt Hình'] },
  ];
  storeH2.showtimes = [];
  storeH2.tickets = [];
  const adapterH2 = new CinemaDataAdapter(storeH2);
  const engineH2 = new ChatbotEngine({
    knowledgeRepository: repo,
    promptLoader,
    adapter: adapterH2,
    llmClient: { isEnabled: () => false },
  });

  for (const prompt of [
    'Phim nào đang chiếu?',
    'nêu cho tôi những phim đang có suất chiếu đi',
    'Hôm nay mình hơi buồn, gợi ý phim nhé',
    'Phim nào hot nhất?',
  ]) {
    const r = await engineH2.answer({
      message: prompt,
      history: [],
      ctx: await createRuntimeContext({ clock: () => FIXED_NOW }),
    });
    assert.ok(r.answer.toLowerCase().includes('xin lỗi'), `H2 "${prompt}" must apologize`);
    assert.ok(r.answer.toLowerCase().includes('quay lại'), `H2 "${prompt}" must invite customer to return`);
    assert.ok(!r.answer.includes('Kính Vạn Hoa'), `H2 "${prompt}" MUST NOT recommend Kính Vạn Hoa`);
    assert.ok(!r.answer.includes('Nhím Sonic 3'), `H2 "${prompt}" MUST NOT recommend Nhím Sonic 3`);
    assert.ok(!r.answer.includes('Mufasa'), `H2 "${prompt}" MUST NOT recommend Mufasa`);
    assert.ok(!hasBookingChip(r), `H2 "${prompt}" MUST have ZERO booking quick replies`);
    assert.ok((r.cards || []).every((c) => c.hasUpcomingShowtimes === false), `H2 "${prompt}" cards must have hasUpcomingShowtimes=false`);
  }

  const h2BookKvh = await engineH2.answer({
    message: 'Đặt vé phim Kính Vạn Hoa: Bắt Đền Con Ma',
    history: [],
    ctx: await createRuntimeContext({ clock: () => FIXED_NOW }),
  });
  assert.ok(h2BookKvh.answer.toLowerCase().includes('xin lỗi'), 'H2 booking must apologize');
  assert.ok(h2BookKvh.answer.includes('Kính Vạn Hoa: Bắt Đền Con Ma'));
  assert.ok(h2BookKvh.answer.toLowerCase().includes('quay lại'), 'H2 booking must invite customer to return');
  assert.ok(!hasBookingChip(h2BookKvh), 'H2 booking MUST have ZERO booking quick replies');
  console.log('  [PASS] H2: Zero showtimes globally (with COMING_SOON) apologizes, invites return & emits zero booking chips');

  // H3: Zero upcoming showtimes globally, NO COMING_SOON
  const storeH3 = createMockStore();
  storeH3.movies = [
    { id: 'kvh', title: 'Kính Vạn Hoa: Bắt Đền Con Ma', duration: 110, ageRating: 'P', status: MovieStatus.NOW_SHOWING, releaseDate: '2026-12-25', genres: ['Hài Hước'] },
    { id: 'sonic3', title: 'Nhím Sonic 3', duration: 109, ageRating: 'P', status: MovieStatus.NOW_SHOWING, releaseDate: '2026-12-24', genres: ['Hoạt Hình'] },
  ];
  storeH3.showtimes = [];
  storeH3.tickets = [];
  const adapterH3 = new CinemaDataAdapter(storeH3);
  const engineH3 = new ChatbotEngine({
    knowledgeRepository: repo,
    promptLoader,
    adapter: adapterH3,
    llmClient: { isEnabled: () => false },
  });

  for (const prompt of [
    'Phim nào đang chiếu?',
    'nêu cho tôi những phim đang có suất chiếu đi',
    'Phim nào hot nhất?',
    'Hôm nay mình hơi buồn, gợi ý phim nhé',
    'Đặt vé phim Kính Vạn Hoa: Bắt Đền Con Ma',
  ]) {
    const r = await engineH3.answer({
      message: prompt,
      history: [],
      ctx: await createRuntimeContext({ clock: () => FIXED_NOW }),
    });
    assert.ok(r.answer.toLowerCase().includes('xin lỗi'), `H3 "${prompt}" must apologize`);
    assert.ok(r.answer.toLowerCase().includes('quay lại'), `H3 "${prompt}" must invite customer to return`);
    assert.strictEqual(r.cards?.length || 0, 0, `H3 "${prompt}" must return 0 cards`);
    assert.ok(!hasBookingChip(r), `H3 "${prompt}" MUST have ZERO booking quick replies`);
    assert.ok(!(r.quickReplies || []).includes('Phim nào đang chiếu?'), `H3 "${prompt}" MUST NOT include loop chip "Phim nào đang chiếu?"`);
  }
  console.log('  [PASS] H3: Zero showtimes globally (no COMING_SOON) apologizes, invites return & no loop chips');

  // H4: PromptBuilder runtime grounding annotations
  const pb = new PromptBuilder();
  const ctxH = await createRuntimeContext({ clock: () => FIXED_NOW });
  const catH1 = await adapterH1.getCatalog(ctxH);
  const rtH1 = pb.buildRuntimeBlock({ ctx: ctxH, route: { topic: 'MOVIES_NOW', intent: 'LIST' }, slots: {}, catalog: catH1 });
  assert.ok(rtH1.includes('Tổng số phim đang có suất chiếu sắp tới mở bán: 1'));
  assert.ok(rtH1.includes('ĐANG CÓ 1 SUẤT CHIẾU SẮP TỚI'));
  assert.ok(rtH1.includes('CHƯA CÓ SUẤT CHIẾU SẮP TỚI (KHÔNG ĐƯỢC ĐỀ XUẤT ĐẶT VÉ)'));

  const catH3 = await adapterH3.getCatalog(ctxH);
  const rtH3 = pb.buildRuntimeBlock({ ctx: ctxH, route: { topic: 'MOVIES_NOW', intent: 'LIST' }, slots: {}, catalog: catH3 });
  assert.ok(rtH3.includes('Tổng số phim đang có suất chiếu sắp tới mở bán: 0'));
  assert.ok(rtH3.includes('LƯU Ý BẮT BUỘC'));
  console.log('  [PASS] H4: PromptBuilder runtime block accurately annotates showtime availability & zero-showtime warning');

  console.log('\n=== 10. KIỂM ĐỊNH /cinemeet COMMAND VS RẠP CINEMEET (TEST I) ===');
  const storeI = createMockStore();
  storeI.cinemas.push({
    id: 'c-cm1',
    name: 'CineMeet Quận 1',
    area: 'TP.HCM',
    city: 'TP.HCM',
    address: '35 Lê Duẩn, Quận 1, TP.HCM',
    status: CinemaStatus.ACTIVE,
  });
  storeI.showtimes.push({
    id: 'st-cm1-a',
    movieId: 'm1',
    cinemaId: 'c-cm1',
    roomId: 'room1',
    startTime: '2026-12-27T17:00:00+07:00',
    endTime: '2026-12-27T19:46:00+07:00',
    basePrice: 95000,
    status: ShowtimeStatus.AVAILABLE,
  });
  storeI.showtimes.push({
    id: 'st-cm1-b',
    movieId: 'm1',
    cinemaId: 'c-cm1',
    roomId: 'room1',
    startTime: '2026-12-27T20:00:00+07:00',
    endTime: '2026-12-27T22:46:00+07:00',
    basePrice: 95000,
    status: ShowtimeStatus.AVAILABLE,
  });
  const engineI = new ChatbotEngine({
    knowledgeRepository: repo,
    promptLoader,
    adapter: new CinemaDataAdapter(storeI),
    llmClient: { isEnabled: () => false },
  });

  // I1: Selecting cinema "Tại CineMeet Quận 1" during booking MUST stay in booking flow
  const iBookCinema = await engineI.answer({
    message: 'Tại CineMeet Quận 1',
    history: [],
    ctx: await createRuntimeContext({
      clock: () => FIXED_NOW,
      clientContext: {
        lastSlots: {
          lastTopic: 'BOOKING_ASSIST',
          movie: { id: 'm1', title: 'Dune: Hành Tinh Cát - Phần Hai' },
        },
      },
    }),
  });
  assert.strictEqual(iBookCinema.responseType, 'CLARIFY', 'I1 must continue booking flow and ask for showtime');
  assert.ok(iBookCinema.answer.includes('CineMeet Quận 1'), 'I1 must acknowledge cinema CineMeet Quận 1');
  assert.ok(!iBookCinema.answer.includes('bạn đồng hành'), 'I1 MUST NOT introduce CineMeet social feature');
  assert.strictEqual(iBookCinema.activeSlots?.cinema?.id, 'c-cm1', 'I1 must resolve cinema ID c-cm1');

  // I2: Queries mentioning "CineMeet" WITHOUT leading "/" MUST NOT trigger CINEMEET_INFO
  for (const noSlashMsg of ['Tính năng CineMeet trên web dùng để làm gì?', 'rạp CineMeet']) {
    const r = await engineI.answer({
      message: noSlashMsg,
      history: [],
      ctx: await createRuntimeContext({ clock: () => FIXED_NOW }),
    });
    assert.ok(!r.answer.includes('bạn đồng hành'), `I2 "${noSlashMsg}" without / MUST NOT return CineMeet feature intro`);
    assert.ok(!(r.actions || []).some((a) => a.type === 'OPEN_CINEMEET'), `I2 "${noSlashMsg}" MUST NOT emit OPEN_CINEMEET`);
  }

  // I3: Queries WITH "/cinemeet" MUST trigger CINEMEET_INFO deterministically
  for (const slashMsg of ['/cinemeet', 'cho mình xem /cinemeet nhé']) {
    const r = await engineI.answer({
      message: slashMsg,
      history: [],
      ctx: await createRuntimeContext({ clock: () => FIXED_NOW }),
    });
    assert.ok(r.answer.includes('bạn đồng hành') && r.answer.includes('đặt vé nhóm'), `I3 "${slashMsg}" must return CineMeet feature intro`);
    assert.ok((r.actions || []).some((a) => a.type === 'OPEN_CINEMEET'), `I3 "${slashMsg}" must include OPEN_CINEMEET action`);
  }
  console.log('  [PASS] Test I: /cinemeet command triggers feature intro; "CineMeet Quận 1" resolves as cinema');

  console.log('\n=== 11. KIỂM ĐỊNH PHÂN BIỆT 08:00 VS 20:00, ĐỊNH DẠNG 24H & TRÙNG GIỜ KHÁC PHÒNG (TEST J) ===');
  // J1: Unit checks on resolveTimeRange
  const t08 = resolveTimeRange('Đặt suất 08:00 ngày 27/12/2026');
  assert.strictEqual(t08.exactTime, '08:00');
  assert.strictEqual(t08.isAmbiguousHour, false, 'J1: "08:00" must NOT be ambiguous');
  const t20 = resolveTimeRange('Đặt suất 20:00 ngày 27/12/2026');
  assert.strictEqual(t20.exactTime, '20:00');
  assert.strictEqual(t20.isAmbiguousHour, false, 'J1: "20:00" must NOT be ambiguous');
  const t8gToi = resolveTimeRange('Đặt suất 8g tối ngày 27/12/2026');
  assert.strictEqual(t8gToi.exactTime, '20:00', 'J1: "8g tối" must resolve to 20:00');
  assert.strictEqual(t8gToi.isAmbiguousHour, false);
  const t8gSang = resolveTimeRange('Đặt suất 8g sáng ngày 27/12/2026');
  assert.strictEqual(t8gSang.exactTime, '08:00', 'J1: "8g sáng" must resolve to 08:00');
  assert.strictEqual(t8gSang.isAmbiguousHour, false);
  const t20g = resolveTimeRange('Đặt suất 20g ngày 27/12/2026');
  assert.strictEqual(t20g.exactTime, '20:00', 'J1: "20g" must resolve to 20:00');
  assert.strictEqual(t20g.isAmbiguousHour, false);
  const t8g30Toi = resolveTimeRange('Đặt suất 8g30 tối ngày 27/12/2026');
  assert.strictEqual(t8g30Toi.exactTime, '20:30', 'J1: "8g30 tối" must resolve to 20:30');
  assert.strictEqual(t8g30Toi.isAmbiguousHour, false);
  const t8gAmb = resolveTimeRange('Đặt suất 8g ngày 27/12/2026');
  assert.strictEqual(t8gAmb.exactTime, '08:00');
  assert.strictEqual(t8gAmb.isAmbiguousHour, true, 'J1: bare "8g" must be marked ambiguous');

  const bookingCtxJ = async () =>
    createRuntimeContext({
      clock: () => FIXED_NOW,
      clientContext: {
        lastSlots: {
          lastTopic: 'BOOKING_ASSIST',
          movie: { id: 'm1', title: 'Dune: Hành Tinh Cát - Phần Hai' },
          cinema: { id: 'c1', name: 'CGV Vincom Thủ Đức' },
          date: '2026-12-27',
        },
      },
    });

  // J2: Same day has both 08:00 and 20:00
  const storeJ2 = createMockStore();
  storeJ2.showtimes = [
    {
      id: 'st-j-08',
      movieId: 'm1',
      cinemaId: 'c1',
      roomId: 'room1',
      startTime: '2026-12-27T08:00:00+07:00',
      endTime: '2026-12-27T10:46:00+07:00',
      basePrice: 90000,
      status: ShowtimeStatus.AVAILABLE,
    },
    {
      id: 'st-j-20',
      movieId: 'm1',
      cinemaId: 'c1',
      roomId: 'room1',
      startTime: '2026-12-27T20:00:00+07:00',
      endTime: '2026-12-27T22:46:00+07:00',
      basePrice: 95000,
      status: ShowtimeStatus.AVAILABLE,
    },
  ];
  const engineJ2 = new ChatbotEngine({
    knowledgeRepository: repo,
    promptLoader,
    adapter: new CinemaDataAdapter(storeJ2),
    llmClient: { isEnabled: () => false },
  });

  const j2Amb = await engineJ2.answer({ message: 'Đặt suất 8g ngày 27/12/2026', history: [], ctx: await bookingCtxJ() });
  assert.strictEqual(j2Amb.responseType, 'CLARIFY', 'J2: bare "8g" must ask to choose between 08:00 and 20:00');
  assert.ok(j2Amb.answer.includes('08:00') && j2Amb.answer.includes('20:00'), 'J2: reply must mention both 08:00 and 20:00');
  assert.ok(j2Amb.quickReplies.includes('Đặt suất 08:00 ngày 27/12/2026'));
  assert.ok(j2Amb.quickReplies.includes('Đặt suất 20:00 ngày 27/12/2026'));

  const j2Pick08 = await engineJ2.answer({ message: 'Đặt suất 08:00 ngày 27/12/2026', history: [], ctx: await bookingCtxJ() });
  assert.ok(j2Pick08.answer.includes('mấy vé'), 'J2: clicking 08:00 must resolve immediately and ask ticket count');
  assert.ok(j2Pick08.answer.includes('08:00'), 'J2: reply must confirm 08:00');

  for (const pmMsg of ['Đặt suất 8g tối ngày 27/12/2026', 'Đặt suất 20g ngày 27/12/2026']) {
    const r = await engineJ2.answer({ message: pmMsg, history: [], ctx: await bookingCtxJ() });
    assert.ok(r.answer.includes('mấy vé'), `J2 "${pmMsg}" must resolve immediately and ask ticket count`);
    assert.ok(r.answer.includes('20:00'), `J2 "${pmMsg}" must display 20:00`);
  }

  // J3: Two rooms both at 08:00
  const storeJ3 = createMockStore();
  storeJ3.rooms = [
    { id: 'room1', name: 'Phòng 1', roomType: 'STANDARD_2D' },
    { id: 'room2', name: 'Phòng 2', roomType: 'STANDARD_2D' },
  ];
  storeJ3.seats.push({ id: 'seat-r2-A1', roomId: 'room2', rowLabel: 'A', columnNumber: 1, seatType: 'STANDARD', status: 'AVAILABLE' });
  storeJ3.showtimes = [
    {
      id: 'st-j3-r1',
      movieId: 'm1',
      cinemaId: 'c1',
      roomId: 'room1',
      startTime: '2026-12-27T08:00:00+07:00',
      endTime: '2026-12-27T10:46:00+07:00',
      basePrice: 90000,
      status: ShowtimeStatus.AVAILABLE,
    },
    {
      id: 'st-j3-r2',
      movieId: 'm1',
      cinemaId: 'c1',
      roomId: 'room2',
      startTime: '2026-12-27T08:00:00+07:00',
      endTime: '2026-12-27T10:46:00+07:00',
      basePrice: 90000,
      status: ShowtimeStatus.AVAILABLE,
    },
  ];
  const engineJ3 = new ChatbotEngine({
    knowledgeRepository: repo,
    promptLoader,
    adapter: new CinemaDataAdapter(storeJ3),
    llmClient: { isEnabled: () => false },
  });

  const j3Ask = await engineJ3.answer({ message: 'Đặt suất 08:00 ngày 27/12/2026', history: [], ctx: await bookingCtxJ() });
  assert.strictEqual(j3Ask.responseType, 'CLARIFY', 'J3: two rooms at 08:00 must ask which room');
  assert.ok(j3Ask.quickReplies.includes('Đặt suất 08:00 ngày 27/12/2026 (Phòng 1)'), 'J3: must include Phòng 1 quick reply');
  assert.ok(j3Ask.quickReplies.includes('Đặt suất 08:00 ngày 27/12/2026 (Phòng 2)'), 'J3: must include Phòng 2 quick reply');

  const j3Pick = await engineJ3.answer({ message: 'Đặt suất 08:00 ngày 27/12/2026 (Phòng 2)', history: [], ctx: await bookingCtxJ() });
  assert.ok(j3Pick.answer.includes('mấy vé'), 'J3: clicking Phòng 2 must resolve immediately and ask ticket count');

  // J4: 08:00 and 08:15 on same day -> picking 08:00 must prefer exact match
  const storeJ4 = createMockStore();
  storeJ4.showtimes = [
    {
      id: 'st-j4-0800',
      movieId: 'm1',
      cinemaId: 'c1',
      roomId: 'room1',
      startTime: '2026-12-27T08:00:00+07:00',
      endTime: '2026-12-27T10:46:00+07:00',
      basePrice: 90000,
      status: ShowtimeStatus.AVAILABLE,
    },
    {
      id: 'st-j4-0815',
      movieId: 'm1',
      cinemaId: 'c1',
      roomId: 'room1',
      startTime: '2026-12-27T08:15:00+07:00',
      endTime: '2026-12-27T11:01:00+07:00',
      basePrice: 90000,
      status: ShowtimeStatus.AVAILABLE,
    },
  ];
  const engineJ4 = new ChatbotEngine({
    knowledgeRepository: repo,
    promptLoader,
    adapter: new CinemaDataAdapter(storeJ4),
    llmClient: { isEnabled: () => false },
  });

  const j4Pick = await engineJ4.answer({ message: 'Đặt suất 08:00 ngày 27/12/2026', history: [], ctx: await bookingCtxJ() });
  assert.ok(j4Pick.answer.includes('mấy vé') && j4Pick.answer.includes('08:00'), 'J4: exact 08:00 match must not loop with 08:15');
  console.log('  [PASS] Test J: 08:00 vs 20:00 (24h display), Vietnamese "g" shorthand, multi-room disambiguation & exact-minute priority');

  console.log(`\n=== KẾT QUẢ: ${passed}/${cases.length} PASS, ${failed} FAIL ===`);
  if (failed > 0) process.exit(1);
};

run().catch((err) => {
  console.error('Golden test error:', err);
  process.exit(1);
});
