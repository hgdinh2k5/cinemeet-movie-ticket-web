export const informationPages = {
  about: {
    category: "Về chúng tôi", title: "Điện ảnh hay hơn khi được sẻ chia.", intro: "CINEMAX mang việc khám phá phim, đặt vé và kết nối bạn xem phim về cùng một nơi.", icon: "film",
    sections: [
      { title: "Từ bộ phim đến chỗ ngồi yêu thích", paragraphs: ["Khám phá danh sách phim đang chiếu và sắp chiếu, xem thông tin phim, rồi chọn lịch chiếu phù hợp. Bạn có thể lưu phim yêu thích để quay lại khi sẵn sàng."] },
      { title: "Một kết nối mới với CineMeet", paragraphs: ["CineMeet giúp bạn tìm người cùng sở thích điện ảnh. Khi cả hai cùng quan tâm, bạn có thể trò chuyện và gửi lời mời đi xem phim.", "Bạn chủ động bật hoặc tắt CineMeet, đóng kết nối, chặn hoặc báo cáo khi cần."] },
      { title: "Lịch xem luôn trong tầm tay", paragraphs: ["Vé đã thanh toán được lưu ở mục Vé của tôi. Hãy kiểm tra tên phim, ngày giờ, rạp và ghế trước khi đến buổi chiếu."] },
    ], action: ["Khám phá phim", "/movies"],
  },
  help: {
    category: "Hỗ trợ", title: "Cần một chút hướng dẫn?", intro: "Tìm câu trả lời nhanh hoặc gửi vấn đề của bạn đến bộ phận hỗ trợ CINEMAX.", icon: "headphones",
    sections: [
      { title: "Đặt vé như thế nào?", paragraphs: ["Chọn phim tại mục Đặt vé, chọn ngày, rạp và suất chiếu. Tiếp theo, chọn ghế, thêm bắp nước nếu cần và kiểm tra thông tin trước khi thanh toán qua VNPay."] },
      { title: "Thanh toán xong nhưng chưa thấy vé", paragraphs: ["Mở Vé của tôi để kiểm tra đơn đã được xác nhận. Nếu chưa thấy đơn hoặc trạng thái chưa cập nhật, gửi yêu cầu hỗ trợ kèm mã đơn và thời điểm giao dịch. Tránh thanh toán lại khi chưa kiểm tra giao dịch trước đó."] },
      { title: "Cần trợ giúp về tài khoản hoặc CineMeet", paragraphs: ["Bạn có thể cập nhật thông tin tại Tài khoản, hoặc dùng chức năng báo cáo trong CineMeet. Với các lỗi khác, chọn loại vấn đề phù hợp trong biểu mẫu hỗ trợ và mô tả các bước đã thực hiện."] },
    ], action: ["Gửi yêu cầu hỗ trợ", "/support"],
  },
  contact: {
    category: "Hỗ trợ", title: "CINEMAX lắng nghe bạn.", intro: "Một câu hỏi, một trục trặc hay một góp ý — hãy chia sẻ để chúng tôi có thể hỗ trợ đúng vấn đề.", icon: "message",
    sections: [
      { title: "Gửi yêu cầu trực tiếp", paragraphs: ["Đăng nhập và mở trang Hỗ trợ để gửi yêu cầu. Các yêu cầu của bạn được lưu trong phần lịch sử để tiện theo dõi trạng thái."] },
      { title: "Chuẩn bị thông tin cần thiết", paragraphs: ["Với lỗi đặt vé, hãy cung cấp mã đơn, tên phim, rạp, suất chiếu và thời điểm xảy ra lỗi. Với lỗi giao diện, mô tả thiết bị, trình duyệt và thao tác dẫn đến lỗi."] },
      { title: "Giữ an toàn cho tài khoản", paragraphs: ["Không gửi mật khẩu, mã xác thực, thông tin thẻ đầy đủ hay dữ liệu bí mật trong nội dung yêu cầu. Chỉ cung cấp thông tin cần thiết để tra cứu vấn đề của bạn."] },
    ], action: ["Mở trang hỗ trợ", "/support"],
  },
  faq: {
    category: "Hỗ trợ", title: "Bạn hỏi, CINEMAX giải đáp.", intro: "Những câu trả lời nhanh để buổi xem phim của bạn thuận tiện hơn.", icon: "message",
    faq: [
      ["Tôi có cần đăng nhập để xem thông tin phim không?", "Bạn có thể khám phá và xem chi tiết phim mà không đăng nhập. Tài khoản được yêu cầu khi thanh toán, lưu phim yêu thích và sử dụng các tính năng cá nhân."],
      ["Tôi tìm vé đã thanh toán ở đâu?", "Mở menu tên người dùng và chọn Vé của tôi. Tại đây bạn có thể xem lịch chiếu, ghế, mã đơn và bắp nước đã đặt."],
      ["Làm sao để lưu một bộ phim?", "Mở trang chi tiết phim và bấm nút yêu thích. Các phim đã lưu xuất hiện trong mục Phim yêu thích của tài khoản."],
      ["Tôi có bắt buộc mua bắp nước không?", "Không. Bạn có thể tiếp tục từ bước bắp nước đến thanh toán mà không chọn thêm món nào."],
      ["CineMeet kết nối hai người như thế nào?", "Bật CineMeet để khám phá các hồ sơ. Khi hai người cùng bấm Quan tâm, một kết nối được tạo để hai bạn trò chuyện và rủ nhau xem phim."],
      ["Trợ lý CINEMAX có tự thanh toán giúp tôi không?", "Trợ lý có thể gợi ý phim và chuẩn bị phiếu đặt vé. Bạn vẫn kiểm tra thông tin, xác nhận và thực hiện thanh toán qua cổng VNPay."],
      ["Tôi gặp lỗi thanh toán thì nên làm gì?", "Kiểm tra giao dịch và mục Vé của tôi, sau đó gửi yêu cầu hỗ trợ kèm mã đơn nếu cần. Không chia sẻ mật khẩu hay mã xác thực thanh toán."],
    ], action: ["Vẫn cần hỗ trợ?", "/support"],
  },
  privacy: {
    category: "Thông tin chính sách", title: "Quyền riêng tư của bạn.", intro: "Tổng quan về các thông tin gắn với trải nghiệm sử dụng CINEMAX.", icon: "heart", sample: true,
    sections: [
      { title: "Thông tin bạn cung cấp", paragraphs: ["Thông tin tài khoản, hồ sơ, sở thích phim, đơn đặt vé và nội dung yêu cầu hỗ trợ giúp cung cấp các tính năng tương ứng. Chỉ chia sẻ thông tin bạn muốn sử dụng trong hồ sơ của mình."] },
      { title: "Hồ sơ và kết nối CineMeet", paragraphs: ["Khi bật CineMeet, thông tin hồ sơ được dùng để giới thiệu bạn với những người dùng khác. Bạn có thể chỉnh sửa hồ sơ, tắt tính năng hoặc sử dụng chức năng chặn và báo cáo."] },
      { title: "Thanh toán", paragraphs: ["Quá trình thanh toán được thực hiện qua VNPay. Hãy kiểm tra địa chỉ cổng thanh toán và không cung cấp mật khẩu hay mã xác thực trong tin nhắn hoặc yêu cầu hỗ trợ."] },
      { title: "Trao đổi về dữ liệu cá nhân", paragraphs: ["Nếu cần giải đáp về thông tin tài khoản hoặc có yêu cầu liên quan đến dữ liệu, hãy gửi yêu cầu qua trang Hỗ trợ để được tiếp nhận."] },
    ], action: ["Trao đổi với bộ phận hỗ trợ", "/support"],
  },
  terms: {
    category: "Thông tin chính sách", title: "Cùng tạo nên trải nghiệm tốt.", intro: "Những hướng dẫn chung khi sử dụng tài khoản, đặt vé và kết nối trên CINEMAX.", icon: "ticket", sample: true,
    sections: [
      { title: "Sử dụng tài khoản có trách nhiệm", paragraphs: ["Cung cấp thông tin phù hợp và bảo vệ thông tin đăng nhập. Không sử dụng tài khoản của người khác, mạo danh hoặc chia sẻ nội dung gây hại."] },
      { title: "Kiểm tra đơn trước khi thanh toán", paragraphs: ["Xác nhận tên phim, rạp, ngày giờ, ghế, số lượng vé và tổng tiền. Kiểm tra phân loại độ tuổi của phim và chuẩn bị giấy tờ phù hợp khi đến rạp."] },
      { title: "Thay đổi hoặc cần hỗ trợ về vé", paragraphs: ["Việc điều chỉnh đơn cần được trao đổi với bộ phận hỗ trợ theo tình trạng đơn và điều kiện của rạp. Trang này không cam kết tự động đổi vé hoặc hoàn tiền."] },
      { title: "Tôn trọng người dùng khác", paragraphs: ["Trò chuyện lịch sự, tôn trọng quyết định kết nối của nhau. Không quấy rối, gửi nội dung không phù hợp hoặc yêu cầu thông tin nhạy cảm. Sử dụng chức năng báo cáo khi cần."] },
    ], action: ["Tìm hiểu thêm tại trang hỗ trợ", "/info/help"],
  },
  data: {
    category: "Thông tin chính sách", title: "Hiểu về dữ liệu được lưu.", intro: "Thông tin tham khảo về dữ liệu phục vụ tài khoản và trải nghiệm của bạn.", icon: "sliders", sample: true,
    sections: [
      { title: "Dữ liệu tài khoản và giao dịch", paragraphs: ["Thông tin hồ sơ, phim đã lưu và các đơn đặt vé gắn với tài khoản giúp bạn truy cập lại lịch xem và sử dụng dịch vụ."] },
      { title: "Dữ liệu trên trình duyệt", paragraphs: ["Trình duyệt có thể lưu thông tin phiên đăng nhập và lịch sử trò chuyện với trợ lý. Xóa dữ liệu trang web có thể đăng xuất tài khoản hoặc xóa lịch sử đang lưu trên thiết bị; thao tác này không đồng nghĩa với xóa dữ liệu tài khoản trên hệ thống."] },
      { title: "Chủ động quản lý thông tin", paragraphs: ["Chỉnh sửa thông tin tại trang Tài khoản, bỏ lưu phim ở Phim yêu thích hoặc bắt đầu cuộc trò chuyện mới trong trợ lý. Khi dùng thiết bị chung, hãy đăng xuất sau khi sử dụng."] },
      { title: "Yêu cầu liên quan đến dữ liệu", paragraphs: ["Gửi yêu cầu qua trang Hỗ trợ nếu muốn trao đổi về thông tin đang gắn với tài khoản. Nội dung yêu cầu cần mô tả rõ vấn đề và không bao gồm mật khẩu."] },
    ], action: ["Quản lý tài khoản", "/account"],
  },
};
for (const [key, label] of [["facebook", "Facebook"], ["twitter", "X / Twitter"], ["instagram", "Instagram"]]) {
  informationPages[key] = {
    category: "Kết nối", title: `Cùng CINEMAX trên ${label}.`, intro: "Câu chuyện điện ảnh không dừng lại khi màn hình khép lại.", icon: "message", sample: true,
    sections: [
      { title: `Góc cộng đồng ${label}`, paragraphs: ["Đây là nội dung giới thiệu mẫu cho kênh cộng đồng CINEMAX: cập nhật phim, chia sẻ cảm nhận và những khoảnh khắc đáng nhớ sau buổi chiếu."] },
      { title: "Theo dõi thông tin chính thức", paragraphs: ["Đường dẫn mạng xã hội chính thức sẽ được bổ sung khi được công bố. Trong thời gian này, bạn có thể xem thông tin phim trên CINEMAX hoặc gửi câu hỏi qua trang Hỗ trợ."] },
      { title: "Chia sẻ điều bạn yêu thích", paragraphs: ["Lưu phim vào danh sách yêu thích và khám phá CineMeet để kết nối với người chung sở thích. Hãy tránh tiết lộ tình tiết quan trọng khi trò chuyện về phim cùng người chưa xem."] },
    ], action: ["Khám phá phim trên CINEMAX", "/movies"],
  };
}
export const informationNavigation = [["about", "Về CINEMAX"], ["help", "Trung tâm hỗ trợ"], ["contact", "Liên hệ"], ["faq", "Câu hỏi thường gặp"], ["privacy", "Chính sách bảo mật"], ["terms", "Điều khoản sử dụng"], ["data", "Lưu trữ dữ liệu"]];
