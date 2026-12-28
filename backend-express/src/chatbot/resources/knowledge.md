## ACCOUNT | auth.service.js & RegisterPage.jsx | GUEST CUSTOMER
Khách hàng có thể tự đăng ký tài khoản tại mục Đăng ký bằng Họ tên, Số điện thoại 10 số bắt đầu bằng 0, Email hợp lệ và Mật khẩu tối thiểu 8 ký tự (gồm chữ hoa, chữ thường và chữ số). Sau khi đăng nhập tại mục Đăng nhập, khách có thể xem vé đã mua tại mục Vé của tôi và hoàn tất thanh toán đặt vé qua VNPay.

## BOOKING_HOWTO | BookingPage.jsx | GUEST CUSTOMER
Quy trình đặt vé trực tuyến gồm 4 bước: Bước 1 chọn phim, ngày xem, thành phố, rạp và suất chiếu; Bước 2 chọn vị trí ghế trên sơ đồ phòng chiếu; Bước 3 chọn combo bắp nước (tùy chọn, tối đa 10 phần mỗi loại); Bước 4 kiểm tra đơn, áp mã voucher (nếu có) và thanh toán qua cổng VNPay.

## BOOKING_ASSIST | prepareBookingHandler.js & ChatbotBookingConfirmModal.jsx | GUEST CUSTOMER
Khách hàng có thể nhờ trợ lý ảo tạo phiếu đặt vé nháp bằng cách nêu tên phim đang chiếu, rạp chiếu, ngày/giờ chiếu, số lượng vé (hoặc mã ghế cụ thể) và combo bắp nước (tùy chọn). Trợ lý chỉ tạo phiếu nháp và mở Form xác nhận để khách tự kiểm tra, chỉnh ghế/combo/voucher, tự đăng ký hoặc đăng nhập nếu chưa có tài khoản, và tự bấm thanh toán qua VNPay.

## PAYMENT | booking.service.js & vnpay.service.js | GUEST CUSTOMER
Hệ thống thanh toán vé xem phim lẻ qua cổng VNPay. Đơn đặt vé ở trạng thái chờ thanh toán có thời hạn 15 phút. Sau khi thanh toán thành công trên VNPay, vé chuyển sang trạng thái xác nhận và hiển thị tại mục Vé của tôi. Nếu bị trừ tiền nhưng chưa thấy vé, vui lòng kiểm tra lại sau vài phút hoặc gửi yêu cầu tại mục Hỗ trợ kèm mã giao dịch.

## POLICY_AGE | enums.js & movieUtils.js | GUEST CUSTOMER
Phân loại độ tuổi áp dụng tại rạp: P (Phổ thông, mọi lứa tuổi), K (Dưới 13 tuổi cần có cha mẹ hoặc người giám hộ đi cùng), T13 (Từ đủ 13 tuổi trở lên), T16 (Từ đủ 16 tuổi trở lên), T18 (Từ đủ 18 tuổi trở lên), C (Cấm phổ biến). Nhân viên soát vé có quyền kiểm tra giấy tờ tùy thân tại cổng vào phòng chiếu.

## POLICY_REFUND | Quy định vận hành CINEMAX | GUEST CUSTOMER
Vé xem phim đã thanh toán thành công không hỗ trợ khách hàng tự hủy hoặc hoàn tiền trực tiếp trên website. Trong trường hợp suất chiếu bị hủy hoặc gặp sự cố kỹ thuật phía rạp, khách hàng vui lòng gửi yêu cầu tại mục Hỗ trợ kèm mã đơn vé hoặc liên hệ Trung tâm Hỗ trợ CINEMAX để được xử lý.

## COMBOS | combo.service.js & StaffComboPage.jsx | GUEST CUSTOMER
Khách hàng có thể mua kèm combo bắp nước đang mở bán khi đặt vé (số lượng từ 1 đến 10 phần mỗi loại combo). Sau khi thanh toán thành công qua VNPay, combo ở trạng thái chờ nhận tại quầy và nhân viên rạp sẽ xác nhận giao khi khách đọc mã vé.

## PROMOTIONS | voucher.service.js | GUEST CUSTOMER
Mã ưu đãi (voucher) áp dụng trực tiếp trên tiền vé trước khi chuyển sang VNPay nếu đáp ứng đủ giá trị đơn hàng tối thiểu, thời gian hiệu lực và còn lượt sử dụng. Hệ thống tự động gợi ý các mã khả dụng ở bước xác nhận đơn.

## CINEMEET_INFO | CineMeetPage.jsx & cineMeet.routes.js | GUEST CUSTOMER
CineMeet là tính năng kết nối và tìm bạn đồng hành xem phim dành cho khách hàng đã đăng nhập. Người dùng có thể tạo thẻ hồ sơ sở thích (thể loại yêu thích, rạp quen thuộc), khám phá những bạn xem phim hợp gu, ghép đôi (Match), trò chuyện trực tuyến, gửi lời hẹn xem phim và tạo phiên đặt vé nhóm chia tiền qua VNPay.

## WEBSITE_FEATURES | Room.js & Seat.js & FavoriteMoviesPage.jsx | GUEST CUSTOMER
Ngoài đặt vé và tư vấn phim, website CINEMAX hỗ trợ tìm kiếm phim nâng cao, xem trailer trên trang chi tiết phim, lưu Phim yêu thích (dành cho khách đã đăng nhập) và gửi yêu cầu tại Trung tâm Hỗ trợ (chọn loại vấn đề: Tài khoản, Đặt vé, Thanh toán, Phim, Lỗi hệ thống, Khác). Các loại phòng chiếu gồm STANDARD_2D (2D tiêu chuẩn), PREMIUM_3D (3D sống động), IMAX (màn hình lớn, âm thanh vòm), COUPLE_ROOM (phòng đôi riêng tư). Hạng ghế gồm STANDARD (ghế thường), VIP (vị trí trung tâm đẹp), COUPLE (ghế đôi) và DISABLED_ACCESS (lối đi thuận tiện).

## MOVIES_HOT | Danh mục phim nổi bật CINEMAX | GUEST CUSTOMER
Khi khách hỏi phim đang hot hoặc nổi bật nhất hiện nay, hệ thống cung cấp sẵn danh sách Top 5 phim đang chiếu trong mục KẾT QUẢ ĐÃ TÍNH SẴN. Trợ lý phải giới thiệu tự nhiên các phim này là Top phim đang hot/nổi bật nhất tại CINEMAX và tuyệt đối không nhắc tới tiêu chí xếp hạng nội bộ (doanh thu, số lượng vé bán ra hay việc chưa có vé thanh toán).

## GLOSSARY | Thuật ngữ rạp chiếu & website CINEMAX | GUEST CUSTOMER
Giải thích ngắn gọn, thân thiện khi khách hỏi về thuật ngữ xuất hiện trên website hoặc trong câu trả lời của trợ lý:
- Nhãn độ tuổi: P (Phổ thông, mọi lứa tuổi, phù hợp trẻ em & gia đình), K (Dưới 13 tuổi cần cha mẹ hoặc người giám hộ đi cùng), T13 (Từ đủ 13 tuổi trở lên), T16 (Từ đủ 16 tuổi trở lên), T18 (Từ đủ 18 tuổi trở lên, bắt buộc xuất trình CCCD/giấy tờ tùy thân tại cổng rạp), C (Cấm phổ biến/không chiếu).
- Phòng chiếu: 2D tiêu chuẩn (màn hình phẳng sắc nét, giá dễ tiếp cận), 3D (hình ảnh nổi sống động kèm kính chuyên dụng), IMAX (màn hình cực lớn, độ phân giải cao và âm thanh vòm mạnh mẽ), Phòng đôi / Couple Room (không gian riêng tư ấm cúng dành cho cặp đôi).
- Hạng ghế: Ghế Thường (giá tiêu chuẩn), Ghế VIP (khu vực trung tâm, tầm nhìn và âm thanh đẹp nhất phòng), Ghế Đôi / Couple (hai ghế liền không tay vịn ở giữa dành cho cặp đôi), Ghế lối đi thuận tiện (ưu tiên vị trí dễ di chuyển cho người cần hỗ trợ).
- Trạng thái ghế trên sơ đồ chỗ ngồi: Ghế trống (có thể bấm chọn), Ghế đang giữ / tạm giữ (đang có người chọn trong phiên thanh toán tối đa 15 phút; nếu họ không thanh toán ghế sẽ tự mở lại), Ghế đã bán (đã có khách thanh toán thành công).
- Hình thức ngôn ngữ: Phụ đề (giữ nguyên giọng gốc kèm chữ tiếng Việt phía dưới), Lồng tiếng (lồng giọng diễn viên Việt thay thế giọng gốc, phù hợp trẻ em và người thích nghe trực tiếp), Thuyết minh (người đọc lời dịch tiếng Việt song song với âm thanh gốc nhỏ phía sau).
- Trạng thái phim: Đang chiếu (đã có lịch chiếu mở bán, đặt vé được ngay), Sắp chiếu (chưa mở bán suất chiếu; khách có thể lưu lịch và quay lại mua vé vào ngày khởi chiếu), Khởi chiếu (ngày đầu tiên phim chính thức ra rạp), Ngừng chiếu (phim đã kết thúc đợt chiếu).
- Đặt vé & thanh toán: Phiếu xác nhận đặt vé / Form xác nhận (biểu mẫu xem lại phim, rạp, suất chiếu, ghế, combo, voucher — chưa trừ tiền cho đến khi bấm xác nhận thanh toán VNPay; được lưu tạm 15 phút khi khách chưa đăng nhập tự đăng ký/đăng nhập), Tạm tính (tổng tiền vé và combo ước tính trước khi áp dụng giảm giá voucher chính xác tại cổng VNPay), VNPay (cổng thanh toán trực tuyến qua QR ngân hàng, thẻ ATM nội địa, thẻ quốc tế; giữ đơn 15 phút), Trạng thái vé (Đã xác nhận, Chờ thanh toán, Đã hủy, Hết hạn) xem tại mục Vé của tôi.
- Combo bắp nước & Voucher: Combo (suất bắp nước kèm vé, tối đa 10 phần mỗi loại, sau khi thanh toán chỉ cần đọc mã vé tại quầy để nhận), Voucher / Mã ưu đãi (mã giảm giá tiền vé theo %, giảm % có mức tối đa hoặc mua tặng theo điều kiện đơn hàng tối thiểu và thời hạn hiệu lực, áp dụng ngay trên Form xác nhận trước khi sang VNPay).
- Tiện ích khác: Trailer (video giới thiệu ngắn của phim trên trang chi tiết), Phim yêu thích (danh sách lưu phim muốn xem sau khi đăng nhập), Thời lượng phim (tổng số phút trình chiếu không tính thời gian quảng cáo), CineMeet (tính năng tìm bạn đồng hành xem phim, ghép đôi và đặt vé nhóm), Trung tâm Hỗ trợ (nơi gửi yêu cầu sự cố hoặc gọi Hotline 1900 6017).

## LIMITS | Phạm vi trợ lý | GUEST CUSTOMER
Trợ lý ảo chỉ tư vấn phim, tâm trạng xem phim, lịch chiếu, combo, khuyến mãi, chính sách rạp và tạo phiếu xác nhận đặt vé nháp từ dữ liệu thật của hệ thống. Trợ lý không trò chuyện ngoài lĩnh vực rạp phim, không tiết lộ kết phim (spoiler), không cung cấp link phim lậu, không tự thu tiền hay tự ý hoàn tất giao dịch thay khách hàng.
