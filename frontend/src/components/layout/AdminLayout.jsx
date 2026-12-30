import authStorage from "../../utils/authStorage.js";
import { useState, useEffect } from "react";
import { Navigate, Outlet } from "react-router-dom";
import AdminSidebar from "./AdminSidebar";
import "./AdminLayout.css";

function getStoredAdminUser() {
  const token = authStorage.getItem("token");
  const userStr = authStorage.getItem("user");
  if (!token || !userStr) return null;
  try {
    const parsed = JSON.parse(userStr);
    return parsed?.role === "ADMIN" ? parsed : null;
  } catch {
    return null;
  }
}

export default function AdminLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(() => !window.matchMedia("(max-width: 1024px)").matches);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 1024px)");
    const handleChange = () => setSidebarOpen(!media.matches);
    media.addEventListener("change", handleChange);
    return () => media.removeEventListener("change", handleChange);
  }, []);

  const user = getStoredAdminUser();
  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const displayName = user.fullName || "Quản trị viên";
  const initials = displayName
    .split(" ")
    .filter(Boolean)
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2) || "AD";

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
                <div className="admin-user-name">{displayName}</div>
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
