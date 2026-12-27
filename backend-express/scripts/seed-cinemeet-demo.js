import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import Customer from '../src/models/Customer.js';
import User from '../src/models/User.js';
import ProfileCard from '../src/models/ProfileCard.js';
import Genre from '../src/models/Genre.js';
import Location from '../src/models/Location.js';
import '../src/models/Cinema.js';
import '../src/models/Movie.js';
import CineMeetLocation from '../src/models/CineMeetLocation.js';
import CineMeetLocationConsent from '../src/models/CineMeetLocationConsent.js';
import { AccountStatus, Role } from '../src/constants/enums.js';
import { discover } from '../src/services/cineMeet.service.js';

const DEMO_PURPOSE = 'CINEMEET_DEMO_FIXTURE';
const DEFAULT_CENTER = { latitude: 16.05, longitude: 108.22 };
const ORIGINAL_PEOPLE = [
  { number: '01', fullName: 'Minh Anh (CineMeet Demo)', displayName: 'Minh Anh', age: 24,
    bio: 'Thích phim hành động và đi xem phim cuối tuần.', distanceKm: 0 },
  { number: '02', fullName: 'Thảo Vy (CineMeet Demo)', displayName: 'Thảo Vy', age: 23,
    bio: 'Tìm bạn cùng gu phim để đi xem chung.', distanceKm: 0.8 },
  { number: '03', fullName: 'Quang Huy (CineMeet Demo)', displayName: 'Quang Huy', age: 26,
    bio: 'Mê phim khoa học viễn tưởng.', distanceKm: 2.5 },
  { number: '04', fullName: 'Lan Chi (CineMeet Demo)', displayName: 'Lan Chi', age: 25,
    bio: 'Hay xem phim và trò chuyện sau suất chiếu.', distanceKm: 7 },
  { number: '05', fullName: 'Bảo Nam (CineMeet Demo)', displayName: 'Bảo Nam', age: 27,
    bio: 'Hồ sơ ở ngoài bán kính 10 km để kiểm tra bộ lọc.', distanceKm: 13 },
];
const FAMILY_NAMES = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng'];
const GIVEN_NAMES = ['Gia Hân', 'Minh Khang', 'Hà My', 'Đức Anh', 'Ngọc Anh',
  'Tuấn Kiệt', 'Thanh Mai', 'Hải Đăng', 'Bảo Trân', 'Quốc Bảo'];
const BIOS = ['Thích phim hành động.', 'Hay xem phim cuối tuần.',
  'Quan tâm phim khoa học viễn tưởng.', 'Thích trò chuyện sau suất chiếu.'];
const ADDITIONAL_PEOPLE = Array.from({ length: 50 }, (_, index) => {
  const displayName = `${FAMILY_NAMES[index % FAMILY_NAMES.length]} ${GIVEN_NAMES[Math.floor(index / FAMILY_NAMES.length)]}`;
  return {
    number: String(index + 6).padStart(2, '0'),
    fullName: `${displayName} (CineMeet Demo)`, displayName,
    age: 19 + index % 20, bio: BIOS[index % BIOS.length],
    distanceKm: 0.6 + index % 10 * 0.9,
    bearingRadians: index * 2.399963229728653,
    genreCount: index % 3 === 0 ? 1 : 2,
  };
});
const PEOPLE = [...ORIGINAL_PEOPLE, ...ADDITIONAL_PEOPLE];

const readOptions = (args) => {
  const options = { ...DEFAULT_CENTER };
  let hasLatitude = false;
  let hasLongitude = false;
  for (let i = 0; i < args.length; i++) {
    const flag = args[i];
    if (flag === '--latitude' || flag === '--longitude') {
      const value = Number(args[++i]);
      if (!Number.isFinite(value)) throw new Error(`${flag} phải là một số hợp lệ`);
      if (flag === '--latitude') {
        options.latitude = value;
        hasLatitude = true;
      } else {
        options.longitude = value;
        hasLongitude = true;
      }
    } else {
      throw new Error(`Tham số không hỗ trợ: ${flag}`);
    }
  }
  if (hasLatitude !== hasLongitude) throw new Error('Cần truyền cả --latitude và --longitude');
  if (Math.abs(options.latitude) > 89 || Math.abs(options.longitude) > 180) {
    throw new Error('Tọa độ trung tâm không hợp lệ');
  }
  return options;
};

const run = async () => {
  const options = readOptions(process.argv.slice(2));
  if (!process.env.MONGODB_URI) throw new Error('Cần MONGODB_URI để seed CineMeet demo');
  const password = process.env.CINEMEET_DEMO_PASSWORD || `${randomBytes(18).toString('base64url')}Aa1`;
  const passwordHash = await bcrypt.hash(password, 10);
  await mongoose.connect(process.env.MONGODB_URI);
  console.log(`Đang seed CineMeet demo vào database ${mongoose.connection.name}...`);

  const genres = [];
  for (const name of ['Hành Động', 'Khoa Học Viễn Tưởng']) {
    genres.push(await Genre.findOneAndUpdate({ name }, { $setOnInsert: { name } },
      { upsert: true, returnDocument: 'after' }));
  }
  const genreIds = genres.map((genre) => genre._id);
  const users = [];
  let createdCount = 0;

  for (const person of PEOPLE) {
    const email = `cinemeet.demo.${person.number}@example.test`;
    const existing = await User.findOne({ email });
    if (existing && (existing.role !== Role.CUSTOMER || existing.fullName !== person.fullName)) {
      throw new Error(`Email ${email} đã thuộc về tài khoản khác; dừng seed`);
    }
    if (!existing) createdCount++;
    const user = existing ? await Customer.findById(existing._id) :
      new Customer({ email, fullName: person.fullName, role: Role.CUSTOMER });
    user.passwordHash = passwordHash;
    user.status = AccountStatus.ACTIVE;
    const personGenreIds = genreIds.slice(0, person.genreCount || 2);
    user.favoriteGenres = personGenreIds;
    await user.save();

    const profile = await ProfileCard.findOneAndUpdate({ ownerCustomer: user._id }, {
      $set: { displayName: person.displayName, age: person.age, bio: person.bio,
        cineMeetEnabled: true, isVisibleToCustomer: true, favoriteGenres: personGenreIds },
    }, { upsert: true, runValidators: true, returnDocument: 'after' });
    user.profileCard = profile._id;
    const location = (user.currentLocation ? await Location.findById(user.currentLocation) : null)
      || new Location();
    location.address = `Vị trí Profile demo cách tâm ${person.distanceKm} km`;
    location.district = person.distanceKm <= 10 ? 'Quận Hải Châu' : 'Quận Sơn Trà';
    location.city = 'Thành phố Đà Nẵng';
    location.country = 'Vietnam';
    const bearing = person.bearingRadians || 0;
    location.latitude = options.latitude + person.distanceKm / 111.32 * Math.cos(bearing);
    const longitude = options.longitude + person.distanceKm /
      (111.32 * Math.cos(options.latitude * Math.PI / 180)) * Math.sin(bearing);
    location.longitude = ((longitude + 540) % 360) - 180;
    await location.save();
    user.currentLocation = location._id;
    await user.save();

    // Only remove locations created by earlier runs of this demo script.
    const oldFixtureSessions = await CineMeetLocationConsent.find({
      customer: user._id, purpose: DEMO_PURPOSE,
    }).distinct('sessionId');
    if (oldFixtureSessions.length) {
      await CineMeetLocation.deleteMany({ customer: user._id,
        sessionId: { $in: oldFixtureSessions } });
      await CineMeetLocationConsent.deleteMany({ customer: user._id, purpose: DEMO_PURPOSE });
    }
    users.push(user);
    if (users.length % 10 === 0) console.log(`Đã xử lý ${users.length}/${PEOPLE.length} tài khoản demo`);
  }

  const suggested = await discover(users[0].email);
  console.log(`Đã thêm ${createdCount} tài khoản; tổng tài khoản demo: ${PEOPLE.length}`);
  console.log(`Discover demo: ${suggested.length} hồ sơ trong một lượt gợi ý`);
  for (const item of suggested) console.log(`  - ${item.name}: ${item.distanceLabel}`);
  console.log(`  - ${PEOPLE[4].displayName}: ở ngoài 10 km, không được đề xuất`);
  console.log(`Tâm vị trí Profile demo: ${options.latitude}, ${options.longitude}`);
  console.log('Tài khoản demo: cinemeet.demo.01@example.test đến cinemeet.demo.55@example.test');
  console.log(`Mật khẩu: ${password}`);
  console.log('Vị trí Profile demo được giữ cho đến khi chỉnh sửa Profile hoặc chạy lại seed.');
};

run().catch((error) => {
  console.error(`Seed CineMeet demo thất bại: ${error.message}`);
  process.exitCode = 1;
}).finally(async () => {
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
});
