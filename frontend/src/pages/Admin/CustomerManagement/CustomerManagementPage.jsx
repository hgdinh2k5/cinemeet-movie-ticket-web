import { displayStatus } from "../../../utils/displayLabels.js";
import { confirmAction } from "../../../utils/feedback.js";
import { useState, useEffect, useCallback } from "react";
import {
  getAllUsers,
  blockUser,
  unblockUser,
} from "../../../services/userAdminService";
import UserDetailModal from "../../../components/user/UserDetailModal";
import FilterBar from "../../../components/common/FilterBar";
import "./CustomerManagementPage.css";


const STATUS_LABELS = {
  ACTIVE: "Đang hoạt động",
  LOCKED: "Đang bị khóa",
  BLOCKED: "Đang bị khóa",
};

function formatDate(dateStr) {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  return d.toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// ============================================
// Component chính
// ============================================

export default function UserManagementPage() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [dateRange, setDateRange] = useState({ fromDate: "", toDate: "" });
  const [toast, setToast] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);

  // ---- Toast thông báo ----
  const showToast = useCallback((message, type = "success") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  }, []);

  // ---- Tải danh sách người dùng ----
  useEffect(() => {
    let cancelled = false;
    const loadUsers = async () => {
      try {
        setLoading(true);
        const params = {};
        if (search) params.search = search;
        if (statusFilter !== "ALL") params.status = statusFilter;
        if (dateRange.fromDate) params.fromDate = dateRange.fromDate;
        if (dateRange.toDate) params.toDate = dateRange.toDate;
        const res = await getAllUsers(params);
        if (!cancelled) {
          setUsers(Array.isArray(res.data) ? res.data : Array.isArray(res) ? res : []);
        }
      } catch (err) {
        if (!cancelled) {
          console.error("Lỗi tải danh sách người dùng:", err);
          showToast("Không thể tải danh sách tài khoản", "error");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadUsers();
    return () => {
      cancelled = true;
    };
  }, [search, statusFilter, dateRange, showToast]);

  const handleFilterChange = useCallback((shared) => {
    setSearch(shared.search || "");
    setStatusFilter(shared.status || "ALL");
    setDateRange({
      fromDate: shared.fromDate || "",
      toDate: shared.toDate || "",
    });
  }, []);

  // ---- Hành động Khóa / Mở khóa ----
  const handleBlock = async (id) => {
    if (!await confirmAction("Bạn có chắc chắn muốn khóa tài khoản này?")) return;
    try {
      await blockUser(id);
      setUsers((prevUsers) =>
        prevUsers.map((u) => (u.id === id ? { ...u, status: "LOCKED" } : u))
      );
      showToast("Đã khóa tài khoản thành công!");
    } catch (err) {
      console.error("Lỗi khi khóa tài khoản:", err);
      showToast("Lỗi khi khóa tài khoản", "error");
    }
  };

  const handleUnblock = async (id) => {
    if (!await confirmAction("Bạn có chắc chắn muốn mở khóa tài khoản này?")) return;
    try {
      await unblockUser(id);
      setUsers((prevUsers) =>
        prevUsers.map((u) => (u.id === id ? { ...u, status: "ACTIVE" } : u))
      );
      showToast("Đã mở khóa tài khoản thành công!");
    } catch (err) {
      console.error("Lỗi khi mở khóa tài khoản:", err);
      showToast("Lỗi khi mở khóa tài khoản", "error");
    }
  };

  const handleViewDetail = (user) => {
    setSelectedUser(user);
    setModalOpen(true);
  };

  const handleModalClose = () => {
    setModalOpen(false);
    setSelectedUser(null);
  };

  // ---- Bộ lọc & Tìm kiếm ----
  const filteredUsers = users.filter((u) => {
    const kw = search.trim().toLowerCase();
    const matchesSearch =
      !kw ||
      u.email?.toLowerCase().includes(kw) ||
      u.fullName?.toLowerCase().includes(kw) ||
      u.phoneNumber?.toLowerCase().includes(kw) ||
      String(u.id).toLowerCase().includes(kw);

    const normalizedUserStatus = u.status === "BLOCKED" ? "LOCKED" : u.status;
    const normalizedFilterStatus = statusFilter === "BLOCKED" ? "LOCKED" : statusFilter;
    const matchesStatus =
      normalizedFilterStatus === "ALL" || normalizedUserStatus === normalizedFilterStatus;

    return matchesSearch && matchesStatus;
  });

  return (
    <div className="user-management-page">
      {/* Thông báo Toast */}
      {toast && (
        <div className={`user-toast ${toast.type}`}>{toast.message}</div>
      )}

      {/* Tiêu đề trang */}
      <div className="user-page-header">
        <h1 className="user-page-title">
          
          Quản lý Tài khoản Người dùng
          <span className="user-count-badge">{users.length} thành viên</span>
        </h1>
      </div>

      <FilterBar
        onFilterChange={handleFilterChange}
        showStatus
        statusOptions={[
          { value: "ALL", label: "Tất cả trạng thái" },
          { value: "ACTIVE", label: " Đang hoạt động" },
          { value: "LOCKED", label: " Đang bị khóa" },
        ]}
        showDateRange
        searchPlaceholder="Tìm theo Email hoặc Tên..."
      />

      {/* Nội dung danh sách / Table */}
      {loading ? (
        <div className="user-loading">
          <div className="user-loading-spinner" />
          <p>Đang tải dữ liệu người dùng...</p>
        </div>
      ) : filteredUsers.length === 0 ? (
        <div className="user-empty">
          
          <h3>Không tìm thấy kết quả</h3>
          <p>Thử thay đổi từ khóa tìm kiếm hoặc bộ lọc trạng thái.</p>
        </div>
      ) : (
        <div className="user-table-wrapper">
          <table className="user-table">
            <thead>
              <tr>
                <th>STT</th>
                <th>Thông tin tài khoản</th>
                <th>Trạng thái</th>
                <th>Ngày tạo</th>
                <th>Hành động</th>
              </tr>
            </thead>
            <tbody>
              {filteredUsers.map((user, index) => (
                <tr key={user.id}>
                  {/* STT */}
                  <td>{index + 1}</td>

                  {/* Email & Tên */}
                  <td>
                    <div className="user-info-cell">
                      <strong>{user.fullName || "Chưa cập nhật tên"}</strong>
                      <div className="user-email-sub">{user.email}</div>
                    </div>
                  </td>

                  {/* Trạng thái */}
                  <td>
                    <span className={`status-badge ${user.status?.toLowerCase() || ""}`}>
                      {user.status === "ACTIVE" ? " " : " "}
                      {STATUS_LABELS[user.status] || displayStatus(user.status)}
                    </span>
                  </td>

                  {/* Ngày tạo */}
                  <td>
                    <div className="user-date">{formatDate(user.createdAt)}</div>
                  </td>

                  {/* Hành động */}
                  <td>
                    <div className="user-actions">
                      <button
                        className="btn-action view"
                        onClick={() => handleViewDetail(user)}
                        title="Xem chi tiết"
                      >
                         Xem
                      </button>

                      {user.status === "ACTIVE" ? (
                        <button
                          className="btn-action block"
                          onClick={() => handleBlock(user.id)}
                          title="Khóa tài khoản"
                        >
                           Khóa
                        </button>
                      ) : (
                        <button
                          className="btn-action unblock"
                          onClick={() => handleUnblock(user.id)}
                          title="Mở khóa tài khoản"
                        >
                           Mở khóa
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal chi tiết người dùng */}
      {modalOpen && selectedUser && (
        <UserDetailModal
          userId={selectedUser.id}
          onClose={handleModalClose}
        />
      )}
    </div>
  );
}