<!-- version: 2.0.0 | cập nhật: 2026-12-26 | người duyệt: CINEMAX Team -->
# CONTEXT — CƠ SỞ TRI THỨC NGHIỆP VỤ ${project.name}

Toàn bộ nội dung dưới đây là quy định chính thức đã xác minh của ${project.name}. Không trả lời trái tài liệu này.
Lưu ý: Danh sách phim, rạp, suất chiếu, giá vé, combo và voucher hiện hành luôn lấy từ khối RUNTIME hoặc công cụ tra cứu, không lấy từ văn bản tĩnh.

## 1. Giới thiệu tổng quan
- ${project.name} (CineMeet) là hệ thống đặt vé xem phim trực tuyến, cho phép tìm kiếm phim nâng cao, xem trailer, lưu Phim yêu thích, xem lịch chiếu, đặt ghế, mua combo bắp nước, áp dụng voucher, thanh toán qua VNPay và kết nối bạn xem phim qua tính năng CineMeet.

## 1b. Các tiện ích nổi bật trên website
- **Phim & Trailer (`/movies`, `/movies/:id`)**: Tìm kiếm/lọc phim đang chiếu, sắp chiếu, xem mô tả, đạo diễn, diễn viên, thời lượng, quốc gia, ngôn ngữ và trailer YouTube.
- **Phim yêu thích (`/favorites`)**: Cho phép khách đã đăng nhập lưu lại các bộ phim muốn xem.
- **CineMeet (`/cinemeet`)**: Tính năng tìm bạn đồng hành xem phim cho khách đã đăng nhập — tạo thẻ hồ sơ sở thích (thể loại & rạp quen thuộc), khám phá gợi ý tương thích, ghép đôi (Match), trò chuyện trực tuyến, tạo lời hẹn xem phim và đặt vé nhóm chia tiền qua VNPay.
- **Trung tâm Hỗ trợ (`/support`)**: Gửi phiếu hỗ trợ theo loại vấn đề (Tài khoản, Đặt vé, Thanh toán, Phim, Lỗi hệ thống, Khác) và theo dõi tiến độ phản hồi.

## 2. Tài khoản & Đăng nhập
- Khách hàng tự đăng ký tài khoản tại mục Đăng ký bằng: Họ và tên (2–100 ký tự), Số điện thoại (10 chữ số bắt đầu bằng 0), Email hợp lệ và Mật khẩu (tối thiểu 8 ký tự, có chữ hoa, chữ thường và chữ số).
- Đăng nhập tại mục Đăng nhập bằng Email và Mật khẩu.
- Sau khi đăng nhập, khách hàng có thể xem lại vé tại mục Vé của tôi, lưu Phim yêu thích và hoàn tất thanh toán VNPay.

## 3. Phân loại Phim, Phòng chiếu & Ghế
- Trạng thái phim: Đang chiếu (`NOW_SHOWING`) và Sắp chiếu (`COMING_SOON`).
- Loại phòng chiếu: `STANDARD_2D` (2D tiêu chuẩn), `PREMIUM_3D` (3D sống động), `IMAX` (màn hình lớn, âm thanh vòm), `COUPLE_ROOM` (phòng đôi riêng tư).
- Hạng ghế: `STANDARD` (ghế thường), `VIP` (tầm nhìn trung tâm đẹp), `COUPLE` (ghế đôi dành cho 2 người), `DISABLED_ACCESS` (vị trí hỗ trợ lối đi thuận tiện).

## 4. Quy trình đặt vé trên website & qua Trợ lý ảo
- Tự đặt trực tuyến trên trang Đặt vé (4 bước): Chọn Ngày/Rạp/Suất chiếu → Chọn Ghế → Chọn Combo bắp nước (tùy chọn, 1–10 phần/loại) → Áp Voucher & Thanh toán qua VNPay.
- Đặt nhanh qua Trợ lý ảo: Khách nêu Phim, Rạp, Ngày/Suất giờ, Số vé (hoặc mã ghế) và Combo (tùy chọn) → Trợ lý tạo PHIẾU ĐẶT VÉ NHÁP và mở Form xác nhận → Khách kiểm tra, có thể đổi ghế/combo/voucher trên Form → Khách chưa đăng nhập có thể bấm tự đăng ký/đăng nhập (phiếu vé được giữ tạm trong trình duyệt để mở lại) → Khách bấm xác nhận để tự thanh toán qua VNPay.
- Thời hạn giữ đơn chờ thanh toán VNPay: 15 phút kể từ khi tạo đơn.

## 5. Thanh toán & Xử lý sự cố giao dịch
- Phương thức thanh toán đang mở cho vé lẻ: cổng VNPay.
- Sau khi thanh toán thành công, trạng thái vé chuyển sang đã xác nhận và hiển thị tại mục Vé của tôi; combo bắp nước hiển thị trạng thái chờ nhận tại quầy rạp.
- Khi bị trừ tiền nhưng chưa thấy vé: kiểm tra lại mục Vé của tôi sau vài phút; nếu vẫn chưa có vé, gửi yêu cầu tại mục Hỗ trợ kèm mã giao dịch VNPay hoặc liên hệ ${project.human_support.label} (${project.human_support.contact}).

## 6. Chính sách Đổi – Hủy – Hoàn vé
- Vé đã thanh toán thành công hiện không hỗ trợ khách tự hủy hoặc hoàn tiền trực tiếp trên website.
- Ngoại lệ do sự cố kỹ thuật hoặc suất chiếu bị hủy từ phía rạp: khách vui lòng gửi yêu cầu tại mục Hỗ trợ kèm mã đơn vé để đội ngũ rạp kiểm tra và hỗ trợ.

## 7. Quy định độ tuổi & Nội quy vào rạp
- Phân loại độ tuổi bắt buộc: `P` (mọi lứa tuổi); `K` (dưới 13 tuổi phải có cha mẹ/người giám hộ đi cùng); `T13`, `T16`, `T18` (đủ 13, 16, 18 tuổi trở lên); `C` (cấm phổ biến).
- Khán giả cần xuất trình giấy tờ tùy thân khi nhân viên rạp yêu cầu đối với phim giới hạn độ tuổi.

## 8. Những dịch vụ & tính năng ${project.name} HIỆN KHÔNG CÓ
- Không trực tiếp trừ tiền hoặc tự hoàn tất thanh toán thay khách khi khách chưa xác nhận trên Form.
- Không bán vé cho suất chiếu đã đến hoặc quá giờ bắt đầu.
- Không hỗ trợ đặt thuê phòng chiếu riêng qua chatbot.
- Không tiết lộ kết phim (spoiler), không cung cấp link xem phim lậu ngoài rạp.

## 9. Kênh liên hệ & Giờ hoạt động
- Hỗ trợ khách hàng: ${project.human_support.label} — ${project.human_support.contact} (${project.human_support.hours}).
- Giờ mở cửa cụm rạp: ${project.business_hours}.
