export const uniqueLabels = (labels = []) => [...new Map(labels.filter(Boolean).map((label) => {
  const value = String(label).trim();
  return [value.normalize("NFC").toLocaleLowerCase("vi-VN"), value];
})).values()];

const statusLabels = {
  ACTIVE: "Đang hoạt động", INACTIVE: "Tạm ngưng", LOCKED: "Đã khóa",
  AVAILABLE: "Khả dụng", UNAVAILABLE: "Không khả dụng", MAINTENANCE: "Đang bảo trì",
  PENDING: "Chờ xử lý", WAITING: "Đang chờ", PROCESSING: "Đang xử lý", IN_PROGRESS: "Đang xử lý",
  COMPLETED: "Hoàn tất", CONFIRMED: "Đã xác nhận", CANCELLED: "Đã hủy", EXPIRED: "Đã hết hạn",
  PAID: "Đã thanh toán", UNPAID: "Chưa thanh toán", FAILED: "Không thành công", SUCCESS: "Thành công",
  REVIEWING: "Đang xem xét", RESOLVED: "Đã xử lý", REJECTED: "Đã từ chối",
  OPEN: "Đã tiếp nhận", CLOSED: "Đã đóng", DRAFT: "Bản nháp", SUSPENDED: "Tạm dừng", USED: "Đã sử dụng",
  ENDED: "Đã kết thúc", NOW_SHOWING: "Đang chiếu", ONGOING: "Đang chiếu", FINISHED: "Đã chiếu", COMING_SOON: "Sắp chiếu", ISSUED: "Đã phát hành", RECONCILE: "Đang đối soát",
};
export const displayStatus = (value) => statusLabels[value] ?? "Chưa cập nhật";
export const displaySeatType = (value) => ({ STANDARD: "Thường", VIP: "Cao cấp", COUPLE: "Ghế đôi", AISLE: "Lối đi" })[value] ?? "Ghế";
