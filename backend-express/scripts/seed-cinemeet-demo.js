import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import Customer from '../src/models/Customer.js';
import User from '../src/models/User.js';
import ProfileCard from '../src/models/ProfileCard.js';
import Genre from '../src/models/Genre.js';
import '../src/models/Cinema.js';
import '../src/models/Movie.js';
import { AccountStatus, Role } from '../src/constants/enums.js';
import { discover } from '../src/services/cineMeet.service.js';

const PEOPLE = [
  { number: '01', fullName: 'Minh Anh (CineMeet Demo)', displayName: 'Minh Anh', age: 24,
    bio: 'Thích phim hành động và đi xem phim cuối tuần.' },
  { number: '02', fullName: 'Thảo Vy (CineMeet Demo)', displayName: 'Thảo Vy', age: 23,
    bio: 'Tìm bạn cùng gu phim để đi xem chung.' },
  { number: '03', fullName: 'Quang Huy (CineMeet Demo)', displayName: 'Quang Huy', age: 26,
    bio: 'Mê phim khoa học viễn tưởng.' },
  { number: '04', fullName: 'Lan Chi (CineMeet Demo)', displayName: 'Lan Chi', age: 25,
    bio: 'Hay xem phim và trò chuyện sau suất chiếu.' },
  { number: '05', fullName: 'Bảo Nam (CineMeet Demo)', displayName: 'Bảo Nam', age: 27,
    bio: 'Thích khám phá phim mới và tìm bạn cùng xem.' },
];

const run = async () => {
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
    const personGenreIds = genreIds;
    user.favoriteGenres = personGenreIds;
    await user.save();

    const profile = await ProfileCard.findOneAndUpdate({ ownerCustomer: user._id }, {
      $set: { displayName: person.displayName, age: person.age, bio: person.bio,
        cineMeetEnabled: true, isVisibleToCustomer: true, favoriteGenres: personGenreIds },
    }, { upsert: true, runValidators: true, returnDocument: 'after' });
    user.profileCard = profile._id;
    await user.save();
    users.push(user);
    if (users.length % 10 === 0) console.log(`Đã xử lý ${users.length}/${PEOPLE.length} tài khoản demo`);
  }

  const suggested = await discover(users[0].email);
  console.log(`Đã thêm ${createdCount} tài khoản; tổng tài khoản demo: ${PEOPLE.length}`);
  console.log(`Discover demo: ${suggested.length} hồ sơ gợi ý, không yêu cầu vị trí`);
  for (const item of suggested) console.log(`  - ${item.name}`);
  console.log('Tài khoản demo: cinemeet.demo.01@example.test đến cinemeet.demo.05@example.test');
  console.log(`Mật khẩu: ${password}`);
};

run().catch((error) => {
  console.error(`Seed CineMeet demo thất bại: ${error.message}`);
  process.exitCode = 1;
}).finally(async () => {
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
});
