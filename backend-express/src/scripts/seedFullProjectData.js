import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import connectDB from '../config/db.js';
import Admin from '../models/Admin.js';
import Staff from '../models/Staff.js';
import Customer from '../models/Customer.js';
import Cinema from '../models/Cinema.js';
import Room from '../models/Room.js';
import Seat from '../models/Seat.js';
import Movie from '../models/Movie.js';
import Genre from '../models/Genre.js';
import Showtime from '../models/Showtime.js';
import Combo from '../models/Combo.js';
import { AccountStatus, CinemaStatus, MovieStatus, Role, RoomStatus, RoomType, SeatStatus, ShowtimeStatus } from '../constants/enums.js';

// Demo catalog. The six coming-soon entries use a simulated 2027 re-release date.
const movieData = [
  {
    "englishTitle": "Inside Out 2",
    "title": "Những Mảnh Ghép Cảm Xúc 2",
    "description": "Riley bước vào tuổi thiếu niên khi những cảm xúc mới xuất hiện trong trụ sở tâm trí.",
    "duration": 97,
    "releaseDate": "2024-06-14",
    "country": "Mỹ",
    "language": "Tiếng Anh",
    "genre": "Hoạt hình",
    "ageRating": "P",
    "images": "https://image.tmdb.org/t/p/w500/vpnVM9B6NMmQpWeZvzLvDESb2QY.jpg",
    "banner": "https://image.tmdb.org/t/p/w1280/p5ozvmdgsmbWe0H8Xk7Rc8SCwAB.jpg",
    "trailers": "https://www.youtube.com/watch?v=L4DrolmDxmw",
    "status": "NOW_SHOWING"
  },
  {
    "englishTitle": "The Wild Robot",
    "title": "Người Máy Hoang Dã",
    "description": "Một robot lạc đến đảo hoang học cách chăm sóc cư dân nơi đây.",
    "duration": 102,
    "releaseDate": "2024-10-10",
    "country": "Mỹ",
    "language": "Tiếng Anh",
    "genre": "Hoạt hình",
    "ageRating": "P",
    "images": "https://image.tmdb.org/t/p/w500/wTnV3PCVW5O92JMrFvvrRcV39RU.jpg",
    "banner": "https://image.tmdb.org/t/p/w1280/1pmXyN3sKeYoUhu5VBZiDU4BX21.jpg",
    "trailers": "https://www.youtube.com/watch?v=67vbA5ZJdKQ",
    "status": "NOW_SHOWING"
  },
  {
    "englishTitle": "Spider-Man: Across the Spider-Verse",
    "title": "Người Nhện: Du Hành Vũ Trụ Nhện",
    "description": "Miles gặp những Người Nhện từ nhiều vũ trụ và phải tìm con đường riêng.",
    "duration": 140,
    "releaseDate": "2023-06-02",
    "country": "Mỹ",
    "language": "Tiếng Anh",
    "genre": "Hoạt hình",
    "ageRating": "T13",
    "images": "https://image.tmdb.org/t/p/w500/8Vt6mWEReuy4Of61Lnj5Xj704m8.jpg",
    "banner": "https://image.tmdb.org/t/p/w1280/kVd3a9YeLGkoeR50jGEXM6EqseS.jpg",
    "trailers": "https://www.youtube.com/watch?v=UUqUZ7uumqE",
    "status": "NOW_SHOWING"
  },
  {
    "englishTitle": "Wonka",
    "title": "Wonka",
    "description": "Một chàng trai mê sô cô la tìm cách mở cửa hàng trong thành phố mới.",
    "duration": 117,
    "releaseDate": "2023-12-15",
    "country": "Mỹ",
    "language": "Tiếng Anh",
    "genre": "Gia đình",
    "ageRating": "P",
    "images": "https://image.tmdb.org/t/p/w500/qhb1qOilapbapxWQn9jtRCMwXJF.jpg",
    "banner": "https://image.tmdb.org/t/p/w1280/yOm993lsJyPmBodlYjgpPwBjXP9.jpg",
    "trailers": "https://www.youtube.com/watch?v=otNh9bTjXWg",
    "status": "NOW_SHOWING"
  },
  {
    "englishTitle": "Barbie",
    "title": "Barbie",
    "description": "Barbie rời thế giới hoàn hảo để khám phá cuộc sống ngoài đời thực.",
    "duration": 114,
    "releaseDate": "2023-07-21",
    "country": "Mỹ",
    "language": "Tiếng Anh",
    "genre": "Hài",
    "ageRating": "T13",
    "images": "https://image.tmdb.org/t/p/w500/iuFNMS8U5cb6xfzi51Dbkovj7vM.jpg",
    "banner": "https://image.tmdb.org/t/p/w1280/mbYTRO33LJAgpCMrIn9ibiWHbMH.jpg",
    "trailers": "https://www.youtube.com/watch?v=CeB-HLnkiKQ",
    "status": "NOW_SHOWING"
  },
  {
    "englishTitle": "Spider-Man: Into the Spider-Verse",
    "title": "Người Nhện: Vũ Trụ Mới",
    "description": "Miles học cách trở thành Người Nhện cùng những người bạn từ vũ trụ khác.",
    "duration": 117,
    "releaseDate": "2018-12-14",
    "country": "Mỹ",
    "language": "Tiếng Anh",
    "genre": "Hoạt hình",
    "ageRating": "P",
    "images": "https://image.tmdb.org/t/p/w500/iiZZdoQBEYBv6id8su7ImL0oCbD.jpg",
    "banner": "https://image.tmdb.org/t/p/w1280/8mnXR9rey5uQ08rZAvzojKWbDQS.jpg",
    "trailers": "https://www.youtube.com/watch?v=ii3n7hYQOl4",
    "status": "NOW_SHOWING"
  },
  {
    "englishTitle": "Coco",
    "title": "Gia Đình Coco",
    "description": "Miguel đến vùng đất linh hồn để tìm hiểu lịch sử gia đình và niềm đam mê âm nhạc.",
    "duration": 105,
    "releaseDate": "2017-12-01",
    "country": "Mỹ",
    "language": "Tiếng Anh",
    "genre": "Hoạt hình",
    "ageRating": "P",
    "images": "https://image.tmdb.org/t/p/w500/6Ryitt95xrO8KXuqRGm1fUuNwqF.jpg",
    "banner": "https://image.tmdb.org/t/p/w1280/wSJHuSD7ojzoXifWjOAjxV7UpEL.jpg",
    "trailers": "https://www.youtube.com/watch?v=xlnPHQ3TLX8",
    "status": "NOW_SHOWING"
  },
  {
    "englishTitle": "Luca",
    "title": "Luca",
    "description": "Luca cùng người bạn mới khám phá mùa hè ở một thị trấn ven biển.",
    "duration": 95,
    "releaseDate": "2021-06-18",
    "country": "Mỹ",
    "language": "Tiếng Anh",
    "genre": "Hoạt hình",
    "ageRating": "P",
    "images": "https://image.tmdb.org/t/p/w500/9x4i9uKGXt8IiiIF5Ey0DIoY738.jpg",
    "banner": "https://image.tmdb.org/t/p/w1280/620hnMVLu6RSZW6a5rwO8gqpt0t.jpg",
    "trailers": "https://www.youtube.com/watch?v=mYfJxlgR2jw",
    "status": "NOW_SHOWING"
  },
  {
    "englishTitle": "Soul",
    "title": "Cuộc Sống Nhiệm Màu",
    "description": "Một nhạc công tìm lại ý nghĩa cuộc sống khi gặp một linh hồn chưa chào đời.",
    "duration": 101,
    "releaseDate": "2024-01-12",
    "country": "Mỹ",
    "language": "Tiếng Anh",
    "genre": "Hoạt hình",
    "ageRating": "P",
    "images": "https://image.tmdb.org/t/p/w500/pEz5aROvfy5FBW1OTlrDO3VryWO.jpg",
    "banner": "https://image.tmdb.org/t/p/w1280/4JNggqfyJWREqb0enzpUMbvIniV.jpg",
    "trailers": "https://www.youtube.com/watch?v=4TojlZYqPUo",
    "status": "NOW_SHOWING"
  },
  {
    "englishTitle": "Turning Red",
    "title": "Gấu Đỏ Biến Hình",
    "description": "Mei hóa thành gấu trúc đỏ mỗi khi cảm xúc dâng cao.",
    "duration": 100,
    "releaseDate": "2024-02-09",
    "country": "Mỹ",
    "language": "Tiếng Anh",
    "genre": "Hoạt hình",
    "ageRating": "P",
    "images": "https://image.tmdb.org/t/p/w500/qsdjk9oAKSQMWs0Vt5Pyfh6O4GZ.jpg",
    "banner": "https://image.tmdb.org/t/p/w1280/fOy2Jurz9k6RnJnMUMRDAgBwru2.jpg",
    "trailers": "https://www.youtube.com/watch?v=XdKzUbAiswE",
    "status": "NOW_SHOWING"
  },
  {
    "englishTitle": "Thor: Ragnarok",
    "title": "Thor: Tận Thế Ragnarok",
    "description": "Thor trở về quê nhà và phải tìm đồng minh để bảo vệ Asgard.",
    "duration": 131,
    "releaseDate": "2017-11-03",
    "country": "Mỹ",
    "language": "Tiếng Anh",
    "genre": "Hành động",
    "ageRating": "T13",
    "images": "https://image.tmdb.org/t/p/w500/rzRwTcFvttcN1ZpX2xv4j3tSdJu.jpg",
    "banner": "https://image.tmdb.org/t/p/w1280/6G2fLCVm9fiLyHvBrccq6GSe2ih.jpg",
    "trailers": "https://www.youtube.com/watch?v=ue80QwXMRHg",
    "status": "NOW_SHOWING"
  },
  {
    "englishTitle": "Spider-Man: No Way Home",
    "title": "Người Nhện: Không Còn Nhà",
    "description": "Peter tìm đến Doctor Strange khi danh tính Người Nhện bị tiết lộ.",
    "duration": 148,
    "releaseDate": "2021-12-16",
    "country": "Mỹ",
    "language": "Tiếng Anh",
    "genre": "Hành động",
    "ageRating": "T13",
    "images": "https://image.tmdb.org/t/p/w500/1g0dhYtq4irTY1GPXvft6k4YLjm.jpg",
    "banner": "https://image.tmdb.org/t/p/w1280/zD5v1E4joAzFvmAEytt7fM3ivyT.jpg",
    "trailers": "https://www.youtube.com/watch?v=ZYzbalQ6Lg8",
    "status": "NOW_SHOWING"
  },
  {
    "englishTitle": "Dune",
    "title": "Dune: Hành Tinh Cát",
    "description": "Paul Atreides đến hành tinh Arrakis và khám phá những bí mật của gia tộc.",
    "duration": 155,
    "releaseDate": "2021-09-16",
    "country": "Mỹ",
    "language": "Tiếng Anh",
    "genre": "Khoa học viễn tưởng",
    "ageRating": "T13",
    "images": "https://image.tmdb.org/t/p/w500/d5NXSklXo0qyIYkgV94XAgMIckC.jpg",
    "banner": "https://image.tmdb.org/t/p/w1280/h3HsfV8Kn9Sz2QWUYYdP5ya23hx.jpg",
    "trailers": "https://www.youtube.com/watch?v=n9xhJrPXop4",
    "status": "NOW_SHOWING"
  },
  {
    "englishTitle": "Bad Boys: Ride or Die",
    "title": "Bad Boys: Kẻ Liều Mạng",
    "description": "Hai cảnh sát Miami cùng đối mặt với một vụ án liên quan đến quá khứ của đội.",
    "duration": 115,
    "releaseDate": "2024-06-07",
    "country": "Mỹ",
    "language": "Tiếng Anh",
    "genre": "Hành động",
    "ageRating": "T18",
    "images": "https://image.tmdb.org/t/p/w500/oGythE98MYleE6mZlGs5oBGkux1.jpg",
    "banner": "https://image.tmdb.org/t/p/w1280/3q01ACG0MWm0DekhvkPFCXyPZSu.jpg",
    "trailers": "https://www.youtube.com/watch?v=hRFY_Fesa9Q",
    "status": "NOW_SHOWING"
  },
  {
    "englishTitle": "Scream VI",
    "title": "Tiếng Thét 6",
    "description": "Nhóm người sống sót chuyển đến New York nhưng tiếp tục bị một kẻ đeo mặt nạ truy đuổi.",
    "duration": 123,
    "releaseDate": "2023-03-10",
    "country": "Mỹ",
    "language": "Tiếng Anh",
    "genre": "Kinh dị",
    "ageRating": "T18",
    "images": "https://image.tmdb.org/t/p/w500/wDWwtvkRRlgTiUr6TyLSMX8FCuZ.jpg",
    "banner": "https://image.tmdb.org/t/p/w1280/k6ANeyxAfMRi5xhxIXv1Scn9vc2.jpg",
    "trailers": "https://www.youtube.com/watch?v=h74AXqw4Opc",
    "status": "NOW_SHOWING"
  },
  {
    "englishTitle": "Dungeons & Dragons: Honor Among Thieves",
    "title": "Ngục Tối Và Rồng",
    "description": "Một nhóm trộm phiêu lưu tìm lại cổ vật đã mất.",
    "duration": 134,
    "releaseDate": "2023-04-14",
    "country": "Mỹ",
    "language": "Tiếng Anh",
    "genre": "Phiêu lưu",
    "ageRating": "T13",
    "images": "https://image.tmdb.org/t/p/w500/v7UF7ypAqjsFZFdjksjQ7IUpXdn.jpg",
    "banner": "https://image.tmdb.org/t/p/w1280/oblUNeHlwV3VsjB5ITMlco5ZSOF.jpg",
    "trailers": "https://www.youtube.com/watch?v=IiMinixSXII",
    "status": "NOW_SHOWING"
  },
  {
    "englishTitle": "Everything Everywhere All at Once",
    "title": "Cuộc Chiến Đa Vũ Trụ",
    "description": "Một chủ tiệm giặt là bước vào cuộc hành trình qua nhiều thế giới song song.",
    "duration": 140,
    "releaseDate": "2022-03-25",
    "country": "Mỹ / Trung Quốc",
    "language": "Tiếng Anh",
    "genre": "Hành động",
    "ageRating": "T16",
    "images": "https://image.tmdb.org/t/p/w500/u68AjlvlutfEIcpmbYpKcdi09ut.jpg",
    "banner": "https://image.tmdb.org/t/p/w1280/ss0Os3uWJfQAENILHZUdX8Tt1OC.jpg",
    "trailers": "https://www.youtube.com/watch?v=wxN1T1uxQ2g",
    "status": "NOW_SHOWING"
  },
  {
    "englishTitle": "Indiana Jones and the Dial of Destiny",
    "title": "Indiana Jones Và Vòng Quay Định Mệnh",
    "description": "Indiana Jones và đồng nghiệp lần theo một cổ vật có khả năng thay đổi lịch sử.",
    "duration": 155,
    "releaseDate": "2023-06-30",
    "country": "Mỹ",
    "language": "Tiếng Anh",
    "genre": "Phiêu lưu",
    "ageRating": "T13",
    "images": "https://image.tmdb.org/t/p/w500/Af4bXE63pVsb2FtbW8uYIyPBadD.jpg",
    "banner": "https://image.tmdb.org/t/p/w1280/35z8hWuzfFUZQaYog8E9LsXW3iI.jpg",
    "trailers": "https://www.youtube.com/watch?v=eQfMbSe7F2g",
    "status": "NOW_SHOWING"
  },
  {
    "englishTitle": "Fast X",
    "title": "Fast X",
    "description": "Dom và gia đình đối mặt với kẻ thù từ một phi vụ trong quá khứ.",
    "duration": 142,
    "releaseDate": "2027-01-01",
    "country": "Mỹ",
    "language": "Tiếng Anh",
    "genre": "Hành động",
    "ageRating": "T16",
    "images": "https://image.tmdb.org/t/p/w500/fiVW06jE7z9YnO4trhaMEdclSiC.jpg",
    "banner": "https://image.tmdb.org/t/p/w1280/4XM8DUTQb3lhLemJC51Jx4a2EuA.jpg",
    "trailers": "https://www.youtube.com/watch?v=32RAq6JzY-w",
    "status": "COMING_SOON"
  },
  {
    "englishTitle": "The Avengers",
    "title": "Biệt Đội Siêu Anh Hùng",
    "description": "Những anh hùng có năng lực đặc biệt hợp sức bảo vệ Trái Đất.",
    "duration": 143,
    "releaseDate": "2027-01-01",
    "country": "Mỹ",
    "language": "Tiếng Anh",
    "genre": "Hành động",
    "ageRating": "T13",
    "images": "https://image.tmdb.org/t/p/w500/RYMX2wcKCBAr24UyPD7xwmjaTn.jpg",
    "banner": "https://image.tmdb.org/t/p/w1280/gHLs7Fy3DzLmLsD4lmfqL55KGcl.jpg",
    "trailers": "https://www.youtube.com/watch?v=eOrNdBpGMv8",
    "status": "COMING_SOON"
  },
  {
    "englishTitle": "Guardians of the Galaxy",
    "title": "Vệ Binh Dải Ngân Hà",
    "description": "Một nhóm ngoài vòng pháp luật bất đắc dĩ hợp tác giữa các vì sao.",
    "duration": 121,
    "releaseDate": "2027-01-01",
    "country": "Mỹ",
    "language": "Tiếng Anh",
    "genre": "Phiêu lưu",
    "ageRating": "T13",
    "images": "https://image.tmdb.org/t/p/w500/jPrJPZKJVhvyJ4DmUTrDgmFN0yG.jpg",
    "banner": "https://image.tmdb.org/t/p/w1280/uLtVbjvS1O7gXL8lUOwsFOH4man.jpg",
    "trailers": "https://www.youtube.com/watch?v=d96cjJhvlMA",
    "status": "COMING_SOON"
  },
  {
    "englishTitle": "Guardians of the Galaxy Vol. 2",
    "title": "Vệ Binh Dải Ngân Hà 2",
    "description": "Nhóm Vệ Binh khám phá bí mật về nguồn gốc của Peter.",
    "duration": 137,
    "releaseDate": "2027-01-01",
    "country": "Mỹ",
    "language": "Tiếng Anh",
    "genre": "Phiêu lưu",
    "ageRating": "T13",
    "images": "https://image.tmdb.org/t/p/w500/y4MBh0EjBlMuOzv9axM4qJlmhzz.jpg",
    "banner": "https://image.tmdb.org/t/p/w1280/aJn9XeesqsrSLKcHfHP4u5985hn.jpg",
    "trailers": "https://www.youtube.com/watch?v=dW1BIid8Osg",
    "status": "COMING_SOON"
  },
  {
    "englishTitle": "Guardians of the Galaxy Vol. 3",
    "title": "Vệ Binh Dải Ngân Hà 3",
    "description": "Các thành viên Vệ Binh cùng tìm cách cứu một người bạn của họ.",
    "duration": 150,
    "releaseDate": "2027-01-01",
    "country": "Mỹ",
    "language": "Tiếng Anh",
    "genre": "Phiêu lưu",
    "ageRating": "T13",
    "images": "https://image.tmdb.org/t/p/w500/r2J02Z2OpNTctfOSN1Ydgii51I3.jpg",
    "banner": "https://image.tmdb.org/t/p/w1280/5YZbUmjbMa3ClvSW1Wj3D6XGolb.jpg",
    "trailers": "https://www.youtube.com/watch?v=u3V5KDHRQvk",
    "status": "COMING_SOON"
  },
  {
    "englishTitle": "Top Gun: Maverick",
    "title": "Phi Công Siêu Đẳng Maverick",
    "description": "Một phi công kỳ cựu huấn luyện thế hệ mới cho một nhiệm vụ khó khăn.",
    "duration": 131,
    "releaseDate": "2027-01-01",
    "country": "Mỹ",
    "language": "Tiếng Anh",
    "genre": "Hành động",
    "ageRating": "T13",
    "images": "https://image.tmdb.org/t/p/w500/62HCnUTziyWcpDaBO2i1DX17ljH.jpg",
    "banner": "https://image.tmdb.org/t/p/w1280/AaV1YIdWKnjAIAOe8UUKBFm327v.jpg",
    "trailers": "https://www.youtube.com/watch?v=qSqVVswa420",
    "status": "COMING_SOON"
  }
];

const cinemas = [
  ['CineMeet Thủ Đức', '216 Võ Văn Ngân, phường Bình Thọ, Thủ Đức, TP. Hồ Chí Minh'],
  ['CineMeet Quận 1', '35 Lê Duẩn, phường Bến Nghé, Quận 1, TP. Hồ Chí Minh'],
  ['CineMeet Quận 7', '1058 Nguyễn Văn Linh, phường Tân Phong, Quận 7, TP. Hồ Chí Minh'],
  ['CineMeet Gò Vấp', '242 Nguyễn Văn Lượng, phường 10, Gò Vấp, TP. Hồ Chí Minh'],
];
const layouts = [
  { name: 'MINI_6X8', rows: 6, cols: 8, preset: 'STANDARD_8X10', roomType: RoomType.STANDARD_2D },
  { name: 'STANDARD_8X10', rows: 8, cols: 10, preset: 'STANDARD_8X10', roomType: RoomType.STANDARD_2D },
  { name: 'CENTER_VIP_9X12', rows: 9, cols: 12, preset: 'VIP_10X12', roomType: RoomType.PREMIUM_3D },
  { name: 'IMAX_12X14', rows: 12, cols: 14, preset: 'IMAX_12X14', roomType: RoomType.IMAX },
  { name: 'COUPLE_7X10', rows: 7, cols: 10, preset: 'STANDARD_8X10', roomType: RoomType.COUPLE_ROOM },
  { name: 'STADIUM_10X14', rows: 10, cols: 14, preset: 'STANDARD_8X10', roomType: RoomType.STANDARD_2D },
];

function makeSeats(layout) {
  const seats = [];
  for (let r = 0; r < layout.rows; r++) {
    const row = String.fromCharCode(65 + r);
    for (let col = 1; col <= layout.cols; col++) {
      let aisle = false;
      switch (layout.name) {
        case 'MINI_6X8': aisle = col === 3; break;
        case 'STANDARD_8X10': aisle = col === 5; break;
        case 'CENTER_VIP_9X12': aisle = col === 3 || col === 10; break;
        case 'IMAX_12X14': aisle = col === 7 || r === 6; break;
        case 'COUPLE_7X10': aisle = col === 5; break;
        case 'STADIUM_10X14': aisle = col === 7 || (r === 0 && (col <= 3 || col >= 12)) || (r === 1 && (col <= 2 || col >= 13)); break;
      }
      seats.push({ row, col, seatCode: aisle ? '' : row + col, type: aisle ? 'AISLE' : 'STANDARD' });
    }
    // Assign adjacent pairs to couple seats without crossing an aisle.
    const rowSeats = seats.filter(s => s.row === row);
    if (r >= Math.floor(layout.rows / 2) && r % 2 === 0 || layout.name === 'COUPLE_7X10' && r >= 3) {
      for (let c = 0; c < rowSeats.length - 1; c++) {
        if (rowSeats[c].type === 'STANDARD' && rowSeats[c + 1].type === 'STANDARD') {
          rowSeats[c].type = rowSeats[c + 1].type = 'COUPLE';
          c++;
        }
      }
    } else if (r >= Math.floor(layout.rows / 3)) {
      for (const seat of rowSeats) if (seat.type === 'STANDARD' && seat.col > 2 && seat.col < layout.cols - 1) seat.type = 'VIP';
    }
  }
  return seats;
}

const products = [
  ['Combo Đôi', 'COMBO', 'L', 129000], ['Combo Cá Nhân', 'COMBO', 'M', 85000],
  ['Combo Gia Đình', 'COMBO', 'L', 189000], ['Combo Mini', 'COMBO', 'S', 59000],
  ['Bắp Bơ Nhỏ', 'POPCORN', 'S', 29000], ['Bắp Phô Mai Vừa', 'POPCORN', 'M', 49000],
  ['Bắp Caramel Lớn', 'POPCORN', 'L', 69000], ['Bắp Bơ Lớn', 'POPCORN', 'L', 59000],
  ['Cola Nhỏ', 'DRINK', 'S', 22000], ['Cola Vừa', 'DRINK', 'M', 29000],
  ['Cola Lớn', 'DRINK', 'L', 39000], ['Trà Đào Vừa', 'DRINK', 'M', 35000],
];

async function upsert(Model, filter, values) {
  let doc = await Model.findOne(filter);
  if (!doc) doc = new Model(values);
  else doc.set(values);
  return doc.save();
}

function makeSchedule() {
  const result = [];
  const startDay = process.env.SEED_START_DATE || '2026-12-26';
  const first = new Date(startDay + 'T00:00:00+07:00');
  if (Number.isNaN(first.getTime())) throw new Error('SEED_START_DATE không hợp lệ');
  for (let day = 0; day < 10; day++) {
    for (let cinema = 0; cinema < 4; cinema++) {
      for (let room = 0; room < 4; room++) {
        for (let slot = 0; slot < 5; slot++) {
          const movie = (day * 80 + cinema * 20 + room * 5 + slot) % (day < 6 ? 18 : 24);
          const startTime = new Date(first.getTime() + day * 86400000 + (8 + slot * 3) * 3600000);
          const endTime = new Date(startTime.getTime() + (movieData[movie].duration + 15) * 60000);
          result.push({ day, cinema, room, movie, startTime, endTime });
        }
      }
    }
  }
  return result;
}

function verifySchedule(schedule) {
  const coverage = Array.from({ length: 24 }, () => new Set());
  const types = Array.from({ length: 24 }, () => new Set());
  const lastEnd = new Map();
  let conflicts = 0;
  for (const s of schedule) {
    const key = s.cinema + ':' + s.room;
    // endTime already includes the 15-minute cleaning period.
    if (lastEnd.has(key) && s.startTime < lastEnd.get(key)) conflicts++;
    lastEnd.set(key, s.endTime);
    coverage[s.movie].add(s.cinema);
    types[s.movie].add(layouts[(s.cinema * 4 + s.room) % 6].roomType);
  }
  if (conflicts || coverage.some(c => c.size !== 4) || types.some(t => t.size < 2)) {
    throw new Error('Lịch chiếu không đạt điều kiện phủ rạp, loại phòng hoặc thời gian');
  }
  return { conflicts, coverage };
}

async function main() {
  const schedule = makeSchedule();
  const check = verifySchedule(schedule);
  for (const layout of layouts) {
    const types = new Set(makeSeats(layout).map(s => s.type));
    if (['STANDARD', 'VIP', 'COUPLE', 'AISLE'].some(type => !types.has(type))) {
      throw new Error('Layout thiếu loại ghế: ' + layout.name);
    }
  }
  if (process.argv.includes('--dry-run')) {
    console.table([
      { 'Dữ liệu dự kiến': 'Phim', 'Số lượng': movieData.length },
      { 'Dữ liệu dự kiến': 'Rạp', 'Số lượng': cinemas.length },
      { 'Dữ liệu dự kiến': 'Phòng', 'Số lượng': 16 },
      { 'Dữ liệu dự kiến': 'Suất chiếu', 'Số lượng': schedule.length },
      { 'Dữ liệu dự kiến': 'Sản phẩm', 'Số lượng': products.length },
      { 'Dữ liệu dự kiến': 'Tài khoản', 'Số lượng': 8 },
      { 'Dữ liệu dự kiến': 'Phim đang chiếu đủ 4 rạp', 'Số lượng': check.coverage.slice(0, 18).filter(c => c.size === 4).length },
      { 'Dữ liệu dự kiến': 'Vi phạm thời gian', 'Số lượng': check.conflicts },
    ]);
    console.log('Layout: ' + layouts.map(l => l.name).join(', '));
    return;
  }
  await connectDB();
  const genreNames = [...new Set(movieData.map(m => m.genre))];
  const genreMap = new Map();
  for (const name of genreNames) genreMap.set(name, await upsert(Genre, { name }, { name }));
  const cinemaDocs = [];
  for (const [name, address] of cinemas) {
    cinemaDocs.push(await upsert(Cinema, { name }, { name, address, city: 'TP. Hồ Chí Minh', status: CinemaStatus.ACTIVE }));
  }

  const roomDocs = [];
  const usedLayouts = new Set();
  for (let c = 0; c < 4; c++) {
    const branch = [];
    for (let r = 0; r < 4; r++) {
      const layout = layouts[(c * 4 + r) % layouts.length];
      usedLayouts.add(layout.name);
      const seats = makeSeats(layout);
      const sellable = seats.filter(s => s.type !== 'AISLE');
      const roomCode = 'CN0' + (c + 1) + '-P0' + (r + 1);
      const room = await upsert(Room, { cinema: cinemaDocs[c]._id, roomCode }, {
        cinema: cinemaDocs[c]._id, roomCode, name: 'Phòng ' + (r + 1) + ' ' + layout.name,
        layoutPreset: layout.preset, roomType: layout.roomType, status: RoomStatus.ACTIVE,
        seats, seatCount: sellable.length,
      });
      await Seat.bulkWrite(sellable.map(s => ({ updateOne: {
        filter: { room: room._id, rowLabel: s.row, columnNumber: s.col },
        update: { $set: { seatType: s.type, status: SeatStatus.AVAILABLE } }, upsert: true,
      } })));
      const existing = await Seat.find({ room: room._id }).select('_id rowLabel columnNumber').lean();
      const valid = new Set(sellable.map(s => s.row + ':' + s.col));
      const stale = existing.filter(s => !valid.has(s.rowLabel + ':' + s.columnNumber)).map(s => s._id);
      if (stale.length) await Seat.deleteMany({ _id: { $in: stale } });
      branch.push(room);
    }
    roomDocs.push(branch);
  }

  const movieDocs = [];
  for (const m of movieData) {
    const { genre, ...fields } = m;
    movieDocs.push(await upsert(Movie, { englishTitle: m.englishTitle }, { ...fields, genres: [genreMap.get(genre)._id] }));
  }
  for (const [name, category, size, price] of products) {
    await upsert(Combo, { name }, { name, category, size, price, isActive: true, description: name + ' cỡ ' + size });
  }

  const passwordHash = await bcrypt.hash('123456', 10);
  const common = { passwordHash, status: AccountStatus.ACTIVE };
  await upsert(Admin, { email: 'admin.full@cinemeet.vn' }, {
    ...common, email: 'admin.full@cinemeet.vn', fullName: 'Quản trị CineMeet', role: Role.ADMIN,
  });
  for (let i = 0; i < 4; i++) {
    const email = 'staff' + (i + 1) + '.full@cinemeet.vn';
    await upsert(Staff, { email }, { ...common, email, fullName: 'Nhân viên CineMeet ' + (i + 1),
      role: Role.STAFF, position: 'Ticket Counter', workingCinema: cinemaDocs[i]._id });
  }
  for (let i = 0; i < 3; i++) {
    const email = 'customer' + (i + 1) + '.full@cinemeet.vn';
    await upsert(Customer, { email }, { ...common, email, fullName: ['Nguyễn Minh Anh', 'Trần Thảo Vy', 'Lê Gia Huy'][i], role: Role.CUSTOMER });
  }

  const showtimes = schedule.map(s => ({
    cinema: cinemaDocs[s.cinema]._id, room: roomDocs[s.cinema][s.room]._id, movie: movieDocs[s.movie]._id,
    startTime: s.startTime, endTime: s.endTime, status: ShowtimeStatus.AVAILABLE,
    basePrice: [75000, 90000, 110000, 130000][s.room],
  }));
  // The requested reset removes all existing showtimes, including those referenced by old bookings.
  const removed = await Showtime.deleteMany({});
  const inserted = await Showtime.insertMany(showtimes, { ordered: true });
  const persisted = await Showtime.find({ _id: { $in: inserted.map(s => s._id) } })
    .sort({ room: 1, startTime: 1 }).lean();
  const cinemaCoverage = new Map(movieDocs.map(m => [m._id.toString(), new Set()]));
  const durationByMovie = new Map(movieDocs.map(m => [m._id.toString(), m.duration]));
  let dbConflicts = 0;
  let previous = null;
  for (const s of persisted) {
    cinemaCoverage.get(s.movie.toString())?.add(s.cinema.toString());
    if (previous && previous.room.toString() === s.room.toString() && s.startTime < previous.endTime) dbConflicts++;
    if (s.endTime.getTime() !== s.startTime.getTime() + (durationByMovie.get(s.movie.toString()) + 15) * 60000) dbConflicts++;
    previous = s;
  }
  const dbCovered = movieDocs.slice(0, 18).filter(m => cinemaCoverage.get(m._id.toString())?.size === 4).length;
  if (persisted.length !== 800 || dbCovered !== 18 || dbConflicts !== 0) {
    throw new Error('Kiểm chứng lịch chiếu đã lưu không đạt yêu cầu');
  }
  const stored = await Showtime.countDocuments({});
  console.table([
    { 'Dữ liệu': 'Phim', 'Số lượng': movieDocs.length },
    { 'Dữ liệu': 'Rạp', 'Số lượng': cinemaDocs.length },
    { 'Dữ liệu': 'Phòng', 'Số lượng': roomDocs.flat().length },
    { 'Dữ liệu': 'Suất chiếu trong DB', 'Số lượng': stored },
    { 'Dữ liệu': 'Sản phẩm', 'Số lượng': products.length },
    { 'Dữ liệu': 'Tài khoản mẫu', 'Số lượng': 8 },
    { 'Dữ liệu': 'Phim đang chiếu đủ 4 rạp', 'Số lượng': dbCovered },
    { 'Dữ liệu': 'Vi phạm thời gian', 'Số lượng': dbConflicts },
  ]);
  console.log('Layout: ' + [...usedLayouts].join(', '));
  console.log('Đã xóa ' + removed.deletedCount + ' suất chiếu cũ.');
}

main().catch(error => { console.error('Seed thất bại:', error.message); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());

