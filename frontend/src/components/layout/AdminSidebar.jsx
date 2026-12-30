import authStorage from "../../utils/authStorage.js";
import { NavLink, useNavigate } from "react-router-dom";
import "./AdminSidebar.css";

export default function AdminSidebar({ isOpen, onToggle, onNavigate }) {
  const navigate = useNavigate();

  const handleLogout = () => {
    authStorage.removeItem("token");
    authStorage.removeItem("user");
    navigate("/login");
  };

  return (
    <>
      <button
        className={`sidebar-toggle ${isOpen ? "open" : "collapsed"}`}
        onClick={onToggle}
        title={isOpen ? "Thu gọn sidebar" : "Mở sidebar"}
        aria-label={isOpen ? "Thu gọn sidebar" : "Mở sidebar"}
        aria-expanded={isOpen}
        aria-controls="admin-sidebar"
        type="button"
      >
        {isOpen ? "Thu gọn" : "Mở menu"}
      </button>

      <aside
        id="admin-sidebar"
        className={`admin-sidebar ${isOpen ? "open" : "collapsed"}`}
      >
        <div className="sidebar-logo">
          <h1 className="sidebar-logo-text">Cinemax</h1>
          <span className="sidebar-logo-badge">Quản trị</span>
        </div>

        <nav className="sidebar-nav" onClick={(event) => {
          if (event.target.closest("a")) onNavigate?.();
        }}>
          <p className="sidebar-section-label">Tổng quan</p>
          <NavLink
            to="/admin"
            end
            className={({ isActive }) =>
              `sidebar-link ${isActive ? "active" : ""}`
            }
          >

            Tổng quan
          </NavLink>

          <p className="sidebar-section-label">Quản lý</p>
          <NavLink
            to="/admin/vouchers"
            className={({ isActive }) =>
              `sidebar-link ${isActive ? "active" : ""}`
            }
          >

            Khuyến mãi
          </NavLink>
          <NavLink
            to="/admin/movies"
            className={({ isActive }) =>
              `sidebar-link ${isActive ? "active" : ""}`
            }
          >

            Phim
          </NavLink>
          <NavLink
            to="/admin/cinemas"
            className={({ isActive }) =>
              `sidebar-link ${isActive ? "active" : ""}`
            }
          >

            Rạp chiếu
          </NavLink>
          <NavLink
            to="/admin/rooms"
            className={({ isActive }) =>
              `sidebar-link ${isActive ? "active" : ""}`
            }
          >

            Phòng chiếu
          </NavLink>

          <NavLink
            to="/admin/showtimes"
            className={({ isActive }) =>
              `sidebar-link ${isActive ? "active" : ""}`
            }
          >

            Lịch chiếu
          </NavLink>

          <NavLink
            to="/admin/bookings"
            className={({ isActive }) =>
              `sidebar-link ${isActive ? "active" : ""}`
            }
          >

            Quản lý Đặt Vé
          </NavLink>


          <NavLink
            to="/admin/employees"
            className={({ isActive }) =>
              `sidebar-link ${isActive ? "active" : ""}`
            }
          >

            Quản lý nhân viên
          </NavLink>

          <NavLink
            to="/admin/users"
            className={({ isActive }) =>
              `sidebar-link ${isActive ? "active" : ""}`
            }
          >

            Tài khoản khách hàng
          </NavLink>

          <NavLink
            to="/admin/cinemeet-reports"
            className={({ isActive }) =>
              `sidebar-link ${isActive ? "active" : ""}`
            }
          >

            Báo cáo CineMeet
          </NavLink>

          <NavLink
            to="/admin/combos"
            className={({ isActive }) =>
              `sidebar-link ${isActive ? "active" : ""}`
            }
          >

            Đồ ăn kèm Bắp Nước
          </NavLink>


        </nav>

        <div className="sidebar-footer">
          <button className="sidebar-logout" onClick={handleLogout}>

            Đăng xuất
          </button>
        </div>
      </aside>
    </>
  );
}
