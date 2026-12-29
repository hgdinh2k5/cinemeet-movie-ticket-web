import authStorage from "../../utils/authStorage.js";
import { useState, useEffect } from "react";
import { Outlet, useNavigate } from "react-router-dom";
import AdminSidebar from "./AdminSidebar";
import "./AdminLayout.css";

export default function AdminLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(() => !window.matchMedia("(max-width: 1024px)").matches);
  const navigate = useNavigate();

  useEffect(() => {
    const media = window.matchMedia("(max-width: 1024px)");
    const handleChange = () => setSidebarOpen(!media.matches);
    media.addEventListener("change", handleChange);
    return () => media.removeEventListener("change", handleChange);
  }, []);

  // Kiểm tra quyền admin khi mount
  useEffect(() => {
    const token = authStorage.getItem("token");
    const userStr = authStorage.getItem("user");

    if (!token || !userStr) {
      navigate("/login");
      return;
    }

    try {
      const user = JSON.parse(userStr);
      if (user.role !== "ADMIN") {
        navigate("/login");
      }
    } catch {
      navigate("/login");
    }
  }, [navigate]);

  // Lấy thông tin user
  const getUserInfo = () => {
    try {
      const userStr = authStorage.getItem("user");
      if (userStr) return JSON.parse(userStr);
    } catch {
      // ignore
    }
    return { fullName: "Quản trị viên", email: "" };
  };

  const user = getUserInfo();
  const initials = user.fullName
    ? user.fullName
        .split(" ")
        .map((n) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2)
    : "AD";

  return (
    <div className="admin-layout">
      <AdminSidebar
        isOpen={sidebarOpen}
        onToggle={() => setSidebarOpen((open) => !open)}
        onNavigate={() => {
          if (window.matchMedia("(max-width: 1024px)").matches) setSidebarOpen(false);
        }}
      />
      {sidebarOpen && (
        <button className="admin-sidebar-backdrop" type="button" aria-label="Đóng menu" onClick={() => setSidebarOpen(false)} />
      )}

      <main className={`admin-content ${!sidebarOpen ? "expanded" : ""}`}>
        {/* Top Bar */}
        <div className="admin-topbar">
          <div className="admin-topbar-left">
            {/* Page title sẽ được mỗi trang tự render */}
          </div>
          <div className="admin-topbar-right">
            <div className="admin-user-info">
              <div className="admin-user-avatar">{initials}</div>
              <div>
                <div className="admin-user-name">{user.fullName}</div>
                <div className="admin-user-role">Quản trị viên</div>
              </div>
            </div>
          </div>
        </div>

        {/* Page Content */}
        <Outlet />
      </main>
    </div>
  );
}
