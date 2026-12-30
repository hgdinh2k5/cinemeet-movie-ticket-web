# Đề xuất phim cá nhân hóa

## Kiến trúc

Ứng dụng dùng React/Vite, Express và MongoDB/Mongoose. Hệ thống tái sử dụng Customer, ProfileCard, Genre, Movie, Showtime, Booking và MovieHistory. Luồng đăng nhập hiện có cung cấp danh tính cho API sở thích. Luồng đặt vé giữ nguyên.

Customer lưu trạng thái khảo sát, ngày cập nhật, tên diễn viên, đạo diễn, ngôn ngữ và tối đa 100 tương tác gần nhất. Thể loại được lưu vào các trường favoriteGenres hiện có của Customer và ProfileCard. Không cần tạo collection mới hay chuyển đổi dữ liệu bắt buộc. Tài khoản cũ không tự động được yêu cầu khảo sát.

## Xếp hạng

Chỉ xét phim đang chiếu có suất AVAILABLE trong tương lai. Điểm gồm mức trùng thể loại (0,5), hành vi và đặt vé (0,25), tên diễn viên/đạo diễn/ngôn ngữ (0,15), mức phổ biến (0,1). Tín hiệu hành vi giảm theo thời gian và được giới hạn trọng số. Phim đã đặt hoặc có lịch sử xem bị trừ điểm. Điểm được chuẩn hóa về khoảng 0–1. Danh sách ưu tiên đa dạng thể loại khi có ứng viên thay thế.

Độ phổ biến dựa trên số đơn xác nhận trong 90 ngày, đánh giá và ngày phát hành. Khi chưa có sở thích, hệ thống dùng các tín hiệu phổ biến. Lượt tìm kiếm chỉ lưu ID tối đa năm phim trong kết quả đầu tiên, không lưu nội dung tìm kiếm. Đây là tín hiệu quan tâm gián tiếp.

## API

| Phương thức | Đường dẫn | Chức năng |
| --- | --- | --- |
| GET | /api/recommendations/popular | Phim phổ biến cho khách |
| GET | /api/recommendations/me | Đề xuất của khách hàng đăng nhập |
| GET | /api/preferences/me | Hồ sơ sở thích và trạng thái |
| POST | /api/preferences | Lưu sở thích |
| PUT | /api/preferences/me | Cập nhật sở thích |
| POST | /api/preferences/skip | Bỏ qua khảo sát |
| POST | /api/behaviors | Ghi tương tác |
| POST | /api/preferences/interactions | Ghi tương tác từ giao diện |

Ví dụ lưu sở thích với `genreIds` là danh sách ID thể loại hiện có và các danh sách tên tùy chọn `actors`, `directors`, `languages`. Ghi tương tác nhận `movieId` hoặc tối đa năm `movieIds`, cùng `kind` thuộc DETAIL, RECOMMENDATION, SEARCH.

## Tệp chính

- Backend thêm preference.service.js, recommendation.service.js, preference.routes.js và recommendation.routes.js.
- Backend chỉnh Customer.js, auth.service.js và app.js.
- Frontend thêm preferenceService.js và thư mục PreferencePage.
- Frontend chỉnh AppRoutes.jsx, RegisterPage.jsx, LoginPage.jsx, ProfilePage.jsx, HomePage.jsx, MovieDetailPage.jsx, MovieSearchPage.jsx và MovieCarousel.jsx.
- Kiểm thử thêm preferences.test.js và preferences-db.test.js.

## Luồng sử dụng

Sau đăng ký, giao diện đăng nhập và mở khảo sát. Người dùng xác nhận hoặc bỏ qua để tiếp tục về trang chủ. Có thể chỉnh sửa trong trang tài khoản. Trang chủ hiển thị phim dành cho bạn hoặc phim phổ biến, với trạng thái tải, lỗi và nút thử lại. Thẻ phim tiếp tục dẫn tới trang chi tiết hoặc đặt vé hiện có.

## Kiểm thử

Từ backend-express chạy `node --test tests/preferences.test.js tests/preferences-db.test.js`. Kiểm thử tích hợp dùng mongodb-memory-server và cần MongoDB binary phù hợp. Từ frontend chạy `npm run build`. Khởi động ứng dụng theo cấu hình MongoDB hiện tại rồi thử đăng ký, bỏ qua, chỉnh sửa sở thích và mở phim trên trang chủ.

## Giới hạn

Tính phổ biến hiện tổng hợp đơn xác nhận khi gọi API. Với lưu lượng lớn nên thêm bộ nhớ đệm và chỉ mục phù hợp sau khi đo tải. Tín hiệu tìm kiếm suy ra từ kết quả trả về. Khả năng đặt vé dựa trên trạng thái suất chiếu, chưa tính lại ghế trống của từng suất.
