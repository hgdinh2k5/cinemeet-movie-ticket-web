import 'dotenv/config';
import mongoose from 'mongoose';
import Movie from '../models/Movie.js'; // Đảm bảo khớp tên file Model Movie của dự án

const MOVIES_DATA = [
  {
    title: 'Mufasa: Vua Sư Tử',
    englishTitle: 'Mufasa: The Lion King',
    description: 'Hành trình trưởng thành của Mufasa từ một chú sư tử mồ côi trở thành vị vua huyền thoại của vùng đất Kiêu Hãnh.',
    posterUrl: 'https://res.cloudinary.com/dybz8iuyt/image/upload/v1798247424/jbOSUAWMGzGL1L4EaUF8K6zYFo7_oaz8jn.webp',
    bannerUrl: 'https://res.cloudinary.com/dybz8iuyt/image/upload/v1798247519/oHPoF0Gzu8xwK4CtdXDaWdcuZxZ_tpokg3.webp',
    trailerUrl: 'https://www.youtube.com/watch?v=o17MF9vnabg',
    duration: 118,
    releaseDate: new Date('2026-12-20'),
    country: 'Mỹ',
    language: 'Phụ đề Việt / Lồng tiếng',
    genre: 'Hoạt hình, Phiêu lưu, Gia đình',
    ageRating: 'P',
    status: 'NOW_SHOWING',
  },
  {
    title: 'Nhím Sonic 3',
    englishTitle: 'Sonic the Hedgehog 3',
    description: 'Sonic, Knuckles và Tails tái hợp để đối đầu với một kẻ thù mới đầy bí ẩn và sức mạnh vượt trội: Shadow.',
    posterUrl: 'https://res.cloudinary.com/dybz8iuyt/image/upload/v1798247637/d8Ryb8AunYAuycVKDp5HpdWPKgC_r4ji5q.webp',
    bannerUrl: 'https://res.cloudinary.com/dybz8iuyt/image/upload/v1798247678/zOpe0eHsq0A2NvNyBbtT6sj53qV_dfwjy7.webp',
    trailerUrl: 'https://www.youtube.com/watch?v=qSu6i2iFMO0',
    duration: 110,
    releaseDate: new Date('2026-12-22'),
    country: 'Mỹ',
    language: 'Phụ đề Việt',
    genre: 'Hành động, Khoa học viễn tưởng, Hài',
    ageRating: 'P',
    status: 'NOW_SHOWING',
  },
  {
    title: 'Deadpool & Wolverine',
    englishTitle: 'Deadpool & Wolverine',
    description: 'Deadpool và Wolverine cùng bước vào một chuyến phiêu lưu đầy hành động và những màn đối đáp hài hước.',
    posterUrl: 'https://res.cloudinary.com/dybz8iuyt/image/upload/v1798247767/8cdWjvZQUExUUTzyp4t6EDMubfO_tk2idq.webp',
    bannerUrl: 'https://res.cloudinary.com/dybz8iuyt/image/upload/v1798247854/yDHYTfA3R0jFYba16jBB1ef8oIt_zwuaym.webp',
    trailerUrl: 'https://www.youtube.com/watch?v=73_1biulkYk',
    duration: 105,
    releaseDate: new Date('2026-12-20'),
    country: 'Việt Nam',
    language: 'Tiếng Việt',
    genre: 'Tâm lý, Gia đình',
    ageRating: 'T16',
    status: 'NOW_SHOWING',
  },
  {
    title: 'Kính Vạn Hoa: Bắt Đền Con Ma',
    englishTitle: 'Kaleidoscope',
    description: 'Bộ ba Quý Ròm, Tiểu Long và nhỏ Hạnh trở lại với chuyến phiêu lưu mùa hè đầy ắp tiếng cười và tình bạn.',
    posterUrl: 'https://res.cloudinary.com/dybz8iuyt/image/upload/v1798247963/Poster_K%C3%ADnh_V%E1%BA%A1n_Hoa_B%E1%BA%AFt_%C4%91%E1%BB%81n_con_ma_koslqu.jpg',
    bannerUrl: 'https://res.cloudinary.com/dybz8iuyt/image/upload/v1798248047/images_vzrw2b.jpg',
    trailerUrl: 'https://www.youtube.com/watch?v=HyIyd9joTTc',
    duration: 115,
    releaseDate: new Date('2026-12-24'),
    country: 'Việt Nam',
    language: 'Tiếng Việt',
    genre: 'Hài, Phiêu lưu, Gia đình',
    ageRating: 'P',
    status: 'NOW_SHOWING',
  },
  {
    title: 'Vùng Đất Câm Lặng: Ngày Một',
    englishTitle: 'A Quiet Place: Day One',
    description: 'Trải nghiệm ngày đầu tiên khi thế giới chìm trong sự im lặng chết chóc trước sự xâm lăng của sinh vật ngoài hành tinh.',
    posterUrl: 'https://res.cloudinary.com/dybz8iuyt/image/upload/v1798248114/hU42CRk14JuPEdqZG3AWmagiPAP_prg7ok.webp',
    bannerUrl: 'https://res.cloudinary.com/dybz8iuyt/image/upload/v1798248151/2RVcJbWFmICRDsVxRI8F5xRmRsK_qjuhlf.webp',
    trailerUrl: 'https://www.youtube.com/watch?v=YPY7J-flzE8',
    duration: 99,
    releaseDate: new Date('2026-12-25'),
    country: 'Mỹ',
    language: 'Phụ đề Việt',
    genre: 'Kinh dị, Khoa học viễn tưởng',
    ageRating: 'T16',
    status: 'NOW_SHOWING',
  },
];

const runBulkSeed = async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('Đã kết nối MongoDB Atlas...');

  for (const movie of MOVIES_DATA) {
    await Movie.findOneAndUpdate(
      { title: movie.title },
      movie,
      { upsert: true, new: true }
    );
    console.log(`Đã nạp phim: ${movie.title}`);
  }

  await mongoose.disconnect();
  console.log(`Hoàn tất! Đã nạp ${MOVIES_DATA.length} phim lên database.`);
};

runBulkSeed().catch((err) => {
  console.error('Lỗi nạp dữ liệu:', err);
  process.exit(1);
});