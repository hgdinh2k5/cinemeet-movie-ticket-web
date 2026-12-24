import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import connectDB from './config/db.js';

import User from './models/User.js';
import Admin from './models/Admin.js';
import Staff from './models/Staff.js';
import Customer from './models/Customer.js';
import Location from './models/Location.js';
import ProfileCard from './models/ProfileCard.js';
import Genre from './models/Genre.js';
import Cinema from './models/Cinema.js';
import Room from './models/Room.js';
import Seat from './models/Seat.js';
import Movie from './models/Movie.js';
import Showtime from './models/Showtime.js';
import Combo from './models/Combo.js';
import Voucher from './models/Voucher.js';

import {
  AccountStatus,
  AgeRating,
  CinemaStatus,
  MovieStatus,
  Role,
  RoomStatus,
  RoomType,
  SeatStatus,
  SeatType,
  ShowtimeStatus,
  VoucherStatus,
  VoucherType,
} from './constants/enums.js';

const seedDatabase = async () => {
  await connectDB();

  console.log('🧹 Đang dọn dẹp dữ liệu cũ...');
  await Promise.all([
    User.deleteMany({}),
    Location.deleteMany({}),
    ProfileCard.deleteMany({}),
    Genre.deleteMany({}),
    Cinema.deleteMany({}),
    Room.deleteMany({}),
    Seat.deleteMany({}),
    Movie.deleteMany({}),
    Showtime.deleteMany({}),
    Combo.deleteMany({}),
    Voucher.deleteMany({}),
  ]);

  const passwordHash = await bcrypt.hash('123456', 10);

  // 1. Tạo Admin & Staff
  console.log('👤 Đang tạo tài khoản Admin & Staff...');
  await Admin.create({
    fullName: 'Quản Trị Viên Hệ Thống',
    email: 'admin@cinemeet.vn',
    passwordHash,
    phoneNumber: '0901000001',
    role: Role.ADMIN,
    status: AccountStatus.ACTIVE,
  });

  await Staff.create({
    fullName: 'Nhân Viên Quầy Vé 01',
    email: 'staff@cinemeet.vn',
    passwordHash,
    phoneNumber: '0901000002',
    employeeCode: 'NV001',
    position: 'Ticket Counter',
    role: Role.STAFF,
    status: AccountStatus.ACTIVE,
  });

  // 2. Tạo Thể loại phim (Genres)
  console.log('🎬 Đang tạo thể loại phim...');
  const genres = await Genre.insertMany([
    { name: 'Hành Động', description: 'Phim hành động, võ thuật, rượt đuổi kịch tính' },
    { name: 'Tình Cảm', description: 'Phim lãng mạn, tâm lý tình cảm' },
    { name: 'Hài Hước', description: 'Phim giải trí nhẹ nhàng, hài hước' },
    { name: 'Kinh Dị', description: 'Phim kinh dị, giật gân, bí ẩn' },
    { name: 'Khoa Học Viễn Tưởng', description: 'Phim viễn tưởng, vũ trụ, công nghệ tương lai' },
    { name: 'Hoạt Hình', description: 'Phim hoạt hình gia đình và thiếu nhi' },
  ]);
  const genreMap = Object.fromEntries(genres.map((g) => [g.name, g._id]));

  // 3. Tạo Rạp chiếu phim (Cinemas)
  console.log('🏢 Đang tạo rạp chiếu phim...');
  const [cgvThuDuc, lotteGoVap] = await Cinema.insertMany([
    {
      name: 'CGV Vincom Thủ Đức',
      address: '216 Võ Văn Ngân, Bình Thọ, Thủ Đức, TP.HCM',
      city: 'TP.HCM',
      phoneNumber: '19006017',
      status: CinemaStatus.ACTIVE,
    },
    {
      name: 'Lotte Cinema Gò Vấp',
      address: '242 Nguyễn Văn Lượng, Phường 10, Gò Vấp, TP.HCM',
      city: 'TP.HCM',
      phoneNumber: '02836202152',
      status: CinemaStatus.ACTIVE,
    },
  ]);

  // 4. Tạo Phòng chiếu & Ghế (Rooms & Seats)
  console.log('💺 Đang tạo phòng chiếu và sơ đồ ghế...');
  const [room1, room2] = await Room.insertMany([
    {
      name: 'Phòng Chiếu 01 (2D)',
      cinema: cgvThuDuc._id,
      capacity: 40,
      roomType: RoomType.STANDARD_2D,
      status: RoomStatus.ACTIVE,
    },
    {
      name: 'Phòng Chiếu 02 (IMAX)',
      cinema: cgvThuDuc._id,
      capacity: 40,
      roomType: RoomType.IMAX,
      status: RoomStatus.ACTIVE,
    },
  ]);

  const rows = ['A', 'B', 'C', 'D', 'E'];
  const cols = [1, 2, 3, 4, 5, 6, 7, 8];
  const seatsToInsert = [];

  for (const room of [room1, room2]) {
    for (const row of rows) {
      for (const col of cols) {
        let seatType = SeatType.STANDARD;
        if (row === 'C' || row === 'D') seatType = SeatType.VIP;
        if (row === 'E') seatType = SeatType.COUPLE;

        seatsToInsert.push({
          room: room._id,
          rowLabel: row,
          columnNumber: col,
          seatType,
          status: SeatStatus.AVAILABLE,
        });
      }
    }
  }
  await Seat.insertMany(seatsToInsert);

  // 5. Tạo Phim (Movies)
  console.log('🍿 Đang tạo danh sách phim...');
  const now = new Date();
  const lastMonth = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const nextMonth = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  const [movie1, movie2, movie3] = await Movie.insertMany([
    {
      title: 'Dune: Hành Tinh Cát - Phần Hai',
      description:
        'Paul Atreides hợp nhất với Chani và người Fremen để trả thù những kẻ đã hủy hoại gia đình mình.',
      duration: 166,
      releaseDate: lastMonth,
      director: 'Denis Villeneuve',
      cast: 'Timothée Chalamet, Zendaya, Rebecca Ferguson',
      language: 'Tiếng Anh - Phụ đề Tiếng Việt',
      ageRating: AgeRating.T13,
      images: 'https://image.tmdb.org/t/p/w500/1pdfLvkbY9ohJlCjQH2CZjjYVvJ.jpg',
      trailerUrl: 'https://www.youtube.com/watch?v=Way9Dexny3w',
      status: MovieStatus.NOW_SHOWING,
      genres: [genreMap['Hành Động'], genreMap['Khoa Học Viễn Tưởng']],
    },
    {
      title: 'Mai',
      description:
        'Câu chuyện tình cảm đầy trắc trở giữa Mai và Dương giữa nhịp sống Sài Gòn hiện đại.',
      duration: 131,
      releaseDate: lastMonth,
      director: 'Trấn Thành',
      cast: 'Phương Anh Đào, Tuấn Trần, Hồng Đào',
      language: 'Tiếng Việt - Phụ đề Tiếng Anh',
      ageRating: AgeRating.T18,
      images: 'https://image.tmdb.org/t/p/w500/5gzzkR7y3hnY8AD1wXjCnVlHba5.jpg',
      trailerUrl: 'https://www.youtube.com/watch?v=EX6clvId19s',
      status: MovieStatus.NOW_SHOWING,
      genres: [genreMap['Tình Cảm'], genreMap['Hài Hước']],
    },
    {
      title: 'Kung Fu Panda 4',
      description:
        'Po chuẩn bị trở thành Thủ lĩnh Tinh thần của Thung lũng Bình Yên và tìm kiếm người kế vị Thần Long Đại Hiệp.',
      duration: 94,
      releaseDate: nextMonth,
      director: 'Mike Mitchell',
      cast: 'Jack Black, Awkwafina, Viola Davis',
      language: 'Tiếng Anh - Lồng tiếng Việt',
      ageRating: AgeRating.P,
      images: 'https://image.tmdb.org/t/p/w500/kDp1vUBnMpe8ak4rjgl3cLELqjU.jpg',
      trailerUrl: 'https://www.youtube.com/watch?v=_inKs4eeHiI',
      status: MovieStatus.COMING_SOON,
      genres: [genreMap['Hoạt Hình'], genreMap['Hài Hước']],
    },
  ]);

  // 6. Tạo Suất chiếu (Showtimes)
  console.log('⏰ Đang tạo suất chiếu...');
  const tomorrow19h = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 19, 0, 0);
  const tomorrow21h30 = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 21, 30, 0);

  await Showtime.insertMany([
    {
      movie: movie1._id,
      cinema: cgvThuDuc._id,
      room: room1._id,
      startTime: tomorrow19h,
      endTime: new Date(tomorrow19h.getTime() + 166 * 60 * 1000),
      basePrice: 90000,
      status: ShowtimeStatus.AVAILABLE,
    },
    {
      movie: movie2._id,
      cinema: cgvThuDuc._id,
      room: room2._id,
      startTime: tomorrow21h30,
      endTime: new Date(tomorrow21h30.getTime() + 131 * 60 * 1000),
      basePrice: 110000,
      status: ShowtimeStatus.AVAILABLE,
    },
  ]);

  // 7. Tạo Combo bắp nước
  console.log('🥤 Đang tạo Combo bắp nước...');
  await Combo.insertMany([
    {
      name: 'My Combo (1 Bắp + 1 Nước)',
      description: '1 Bắp ngọt cỡ vừa + 1 Nước ngọt cỡ lớn',
      price: 85000,
      imageUrl: 'https://iguov8nhvyobj.vcdn.cloud/media/concession/web/6465deb2716d7_1684397746.png',
      available: true,
    },
    {
      name: 'CineMeet Couple Combo (1 Bắp Lớn + 2 Nước)',
      description: 'Combo dành cho 2 người: 1 Bắp phô mai lớn + 2 Nước ngọt tự chọn',
      price: 129000,
      imageUrl: 'https://iguov8nhvyobj.vcdn.cloud/media/concession/web/6465df0c35e43_1684397836.png',
      available: true,
    },
  ]);

  // 8. Tạo Voucher khuyến mãi
  // 8. Tạo Voucher khuyến mãi
  console.log('🎟️ Đang tạo Voucher...');
  await Voucher.insertMany([
    {
      name: 'Ưu đãi CineMeet 20%',
      code: 'CINEMEET20',
      description: 'Giảm 20% tối đa 50.000đ cho đơn từ 150.000đ',
      discountType: VoucherType.MAX_CAP_PERCENT_DISCOUNT,
      discountValue: 20,
      minOrderValue: 150000,
      maxDiscountAmount: 50000,
      startDate: lastMonth,
      endDate: nextMonth,
      usageLimit: 100,
      usedCount: 0,
      status: VoucherStatus.ACTIVE,
    },
    {
      name: 'Chào bạn mới 15%',
      code: 'NEWUSER15',
      description: 'Giảm 15% cho thành viên mới',
      discountType: VoucherType.PERCENT_DISCOUNT,
      discountValue: 15,
      minOrderValue: 80000,
      maxDiscountAmount: 40000,
      startDate: lastMonth,
      endDate: nextMonth,
      usageLimit: 200,
      usedCount: 0,
      status: VoucherStatus.ACTIVE,
    },
  ]);

  // 9. Tạo 2 tài khoản Customer mẫu kèm ProfileCard & Location để test CineMeet
  console.log('💑 Đang tạo 2 tài khoản Customer mẫu cho CineMeet...');
  const [loc1, loc2] = await Location.insertMany([
    {
      latitude: 10.8506,
      longitude: 106.7719,
      address: '216 Võ Văn Ngân, Thủ Đức',
      district: 'Thủ Đức',
      city: 'TP.HCM',
      country: 'Vietnam',
    },
    {
      latitude: 10.8515,
      longitude: 106.7725,
      address: 'Đường số 6, Linh Chiểu, Thủ Đức',
      district: 'Thủ Đức',
      city: 'TP.HCM',
      country: 'Vietnam',
    },
  ]);

  const [user1, user2] = await Customer.insertMany([
    {
      fullName: 'Nguyễn Minh Anh',
      email: 'user1@cinemeet.vn',
      passwordHash,
      phoneNumber: '0902000001',
      role: Role.CUSTOMER,
      status: AccountStatus.ACTIVE,
      currentLocation: loc1._id,
      favoriteGenres: [genreMap['Hành Động'], genreMap['Khoa Học Viễn Tưởng']],
      frequentCinemas: [cgvThuDuc._id],
    },
    {
      fullName: 'Trần Thảo Vy',
      email: 'user2@cinemeet.vn',
      passwordHash,
      phoneNumber: '0902000002',
      role: Role.CUSTOMER,
      status: AccountStatus.ACTIVE,
      currentLocation: loc2._id,
      favoriteGenres: [genreMap['Hành Động'], genreMap['Tình Cảm']],
      frequentCinemas: [cgvThuDuc._id, lotteGoVap._id],
    },
  ]);

  const [card1, card2] = await ProfileCard.insertMany([
    {
      ownerCustomer: user1._id,
      displayName: 'Minh Anh',
      age: 22,
      bio: 'Thích phim Sci-Fi và bắp phô mai CGV Thủ Đức 🍿',
      cineMeetEnabled: true,
      visibleToCustomer: true,
      favoriteGenres: [genreMap['Hành Động'], genreMap['Khoa Học Viễn Tưởng']],
      frequentCinema: cgvThuDuc._id,
    },
    {
      ownerCustomer: user2._id,
      displayName: 'Thảo Vy',
      age: 21,
      bio: 'Cuối tuần hay đi xem phim ở Thủ Đức, tìm bạn xem chung!',
      cineMeetEnabled: true,
      visibleToCustomer: true,
      favoriteGenres: [genreMap['Hành Động'], genreMap['Tình Cảm']],
      frequentCinema: cgvThuDuc._id,
    },
  ]);

  user1.profileCard = card1._id;
  user2.profileCard = card2._id;
  await Promise.all([user1.save(), user2.save()]);

  console.log('\n✅ SEED DỮ LIỆU THÀNH CÔNG!');
  console.log('--------------------------------------------------');
  console.log('Tài khoản test (Mật khẩu chung: 123456):');
  console.log('  - Admin     : admin@cinemeet.vn');
  console.log('  - Staff     : staff@cinemeet.vn');
  console.log('  - Customer 1: user1@cinemeet.vn (Đã bật CineMeet)');
  console.log('  - Customer 2: user2@cinemeet.vn (Đã bật CineMeet)');
  console.log('Mã Voucher  : CINEMEET20 | NEWUSER15');
  console.log('--------------------------------------------------');

  await mongoose.disconnect();
  process.exit(0);
};

seedDatabase().catch((err) => {
  console.error('❌ Lỗi khi seed dữ liệu:', err);
  process.exit(1);
});