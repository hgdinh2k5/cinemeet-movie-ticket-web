# Kết quả kiểm tra CineMeet

## Kết quả

| Hạng mục | Kết quả |
| --- | --- |
| Backend: `npm test` | 18/18 đạt |
| Frontend: `npm test -- --maxWorkers=2` | 21/21 đạt |
| Chromium: `npx playwright test --reporter=line` | 16/16 đạt |
| Frontend: `npm run build` | Thành công |
| ESLint các file frontend sửa trong đợt này | Không lỗi |
| ESLint toàn bộ frontend | Còn 42 lỗi, 5 cảnh báo ở các file ngoài phần thay đổi này |
| `git diff --check` | Không lỗi khoảng trắng |

Các kiểm tra backend sử dụng MongoDB tạm qua mongodb-memory-server, không sử dụng database đang chạy của người dùng. Kiểm tra HTTP sử dụng server cục bộ trên cổng ngẫu nhiên; kiểm tra trình duyệt sử dụng Vite trên cổng 5187 và API giả lập.

## Luồng đã kiểm tra

- Hai tài khoản đăng nhập qua API thật; hai tab trình duyệt giữ phiên đăng nhập riêng.
- Bật/tắt CineMeet; hồ sơ tắt không xuất hiện trong khám phá.
- Khám phá không yêu cầu vị trí; hồ sơ bỏ qua có thể xuất hiện lại; hồ sơ đã thích được loại khỏi danh sách.
- Hai người cùng thích tạo kết nối; gửi/nhận tin nhắn qua HTTP và Socket.IO; người ngoài không đọc được cuộc trò chuyện.
- Tạo, hủy, từ chối và chấp nhận lời mời xem phim.
- Giữ ghế cạnh nhau, tranh chấp cùng một ghế, ngăn chọn ghế xa người đi cùng, khóa đổi ghế khi đang thanh toán.
- Mỗi người tạo một Booking/Ticket/Payment qua checkout thường, dùng Return URL thường; một người có thể thanh toán trước.
- Bấm thanh toán đồng thời hoặc tiếp tục thanh toán trả về cùng một đơn và đường dẫn.
- Thanh toán thất bại có thể tạo giao dịch mới trên ghế còn được giữ.
- Chỉ người trả tiền được cập nhật trạng thái đã thanh toán; nhóm hoàn tất khi cả hai đã thanh toán.
- Mỗi tài khoản chỉ xem được vé của mình; mua vé thường vẫn hoạt động.
- Callback lặp/đồng thời không tạo thêm vé hoặc tăng lượt dùng voucher nhiều lần; callback sai chữ ký hoặc sai số tiền bị từ chối.
- Callback của các giao dịch CM cũ vẫn được xử lý một lần; trạng thái chỉ trả về cho chủ giao dịch.
- Đóng/chặn kết nối dùng hộp xác nhận theo giao diện; không dùng hộp thoại native của trình duyệt; cuộc trò chuyện đã đóng không gửi được tin nhắn mới.
- Giao diện khám phá không tràn ngang ở 320, 375, 430, 768, 1024 và 1440px. Hộp chat nằm trong viewport 320px, sơ đồ ghế cuộn bên trong và nút thanh toán vẫn tiếp cận được.
- Rèm có thời lượng chuyển động ít nhất một giây, giữ chiều cao sân khấu và không phát sinh lỗi JavaScript trong ca bật/tắt.
- Trang kết quả lấy trạng thái từ API xác thực, không tin `status=success` trên URL; hiển thị đúng ghế và trạng thái cần đối soát, không tràn ngang trên mobile.

## Lỗi đã tái hiện và sửa

1. **Đơn chưa thanh toán hết hạn vẫn chiếm ghế:** vé PENDING không được giải phóng nên chọn lại báo 409. Thêm xử lý hết hạn trong transaction, chuyển đơn sang EXPIRED và hủy vé chờ trước khi chọn/tạo đơn mới.
2. **Hủy buổi xem khi đường dẫn thanh toán còn hiệu lực:** thao tác hủy nhả ghế trong khi giao dịch còn có thể thanh toán. Việc hủy được kiểm tra cùng khóa nhóm trong transaction và bị từ chối khi còn giao dịch chờ có hiệu lực.
3. **Callback thanh toán chạy đồng thời:** bốn callback có thể tăng usedCount của voucher bốn lần. Chốt Payment, Booking, Ticket, combo và voucher trong cùng transaction; callback lặp giữ nguyên kết quả đã hoàn tất.

Đồng thời, checkout thường được ghi trong transaction để tránh đơn dở dang khi giữ ghế thất bại. Giao dịch thành công đến sau khi đơn đã nhả ghế được ghi RECONCILE và hiển thị cần hỗ trợ đối soát, không tự cấp lại ghế có thể đã được người khác đặt.

Các bộ kiểm tra cũ được cập nhật theo yêu cầu hiện tại: không dùng vị trí để ghép đôi, chỉ còn năm tài khoản demo, phiên đăng nhập theo từng tab và thanh toán riêng qua checkout thường.

## Giới hạn còn lại

- VNPay được kiểm tra bằng URL của ứng dụng và callback ký bằng khóa thử nghiệm trên database tạm. Chưa thực hiện bước ngân hàng/OTP hoặc xác nhận giao dịch trên hạ tầng VNPay thật.
- ESLint toàn dự án chưa đạt: 42 lỗi và 5 cảnh báo tại các trang admin, chatbot, đặt vé, trang chủ, vé của tôi và các trang khác. Các file frontend sửa trong đợt kiểm tra này đã qua ESLint.
- Build thành công nhưng bundle trang hồ sơ vẫn lớn, khoảng 5,9 MB trước gzip. Chưa tối ưu bundle trong phạm vi sửa luồng CineMeet.
- Chưa push hoặc merge các thay đổi của đợt kiểm tra này.
