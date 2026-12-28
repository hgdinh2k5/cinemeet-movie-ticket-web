import './Header.css'
import { useEffect, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";

const readStoredUser = () => {
  const token = localStorage.getItem("token");
  const userStr = localStorage.getItem("user");
  if (!token || !userStr) return null;
  try {
    return JSON.parse(userStr);
  } catch {
    return null;
  }
};

export default function Header() {
  const navigate = useNavigate();
  const [user, setUser] = useState(readStoredUser);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const syncUser = () => setUser(readStoredUser());
    window.addEventListener("storage", syncUser);
    window.addEventListener("user-updated", syncUser);
    return () => {
      window.removeEventListener("storage", syncUser);
      window.removeEventListener("user-updated", syncUser);
    };
  }, []);

  const isLoggedIn = Boolean(localStorage.getItem("token") && user);
  const isAdmin = user?.role === "ADMIN";

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    navigate("/login");
  };

  return (
    <header className="header">
      <div className="header-content">
        <Link to="/" className="logo" onClick={() => setMenuOpen(false)}>CINEMAX</Link>
        <button
          type="button"
          className="header-menu-toggle"
          aria-expanded={menuOpen}
          aria-controls="site-navigation"
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? "Đóng menu" : "Menu"}
        </button>
        <nav id="site-navigation" className={`nav ${menuOpen ? "nav-open" : ""}`} onClick={(event) => {
          if (event.target.closest("a, button")) setMenuOpen(false);
        }}>
          <Link to="/" className="nav-link">
            Trang chủ
          </Link>
          {isLoggedIn ? (
            <>
              {isAdmin ? (
                <Link to="/admin" className="nav-link admin-nav-link">
                  Bảng quản trị
                </Link>
              ) : (
                <>
                  <Link to="/movies" className="nav-link">
                    Phim
                  </Link>
                  <Link to="/bookings" className="nav-link">
                    Đặt vé
                  </Link>
                  <Link to="/my-tickets" className="nav-link">
                    Vé của tôi
                  </Link>
                  <Link to="/favorites" className="nav-link">
                    Phim yêu thích
                  </Link>
                  <Link to="/support" className="nav-link">
                    Hỗ trợ
                  </Link>
                  {(user?.role === "STAFF" || user?.role === "ADMIN") && (
                    <>
                      <Link to="/staff/pos" className="nav-link text-[#ffc83b] font-bold">
                        Quầy POS
                      </Link>
                      <Link to="/staff/combos" className="nav-link text-[#ef4444] font-bold">
                        Giao Combo
                      </Link>
                    </>
                  )}
                  <NavLink
                    to="/cinemeet"
                    className={({ isActive }) => `nav-link ${isActive ? "text-[#e50914]" : ""}`}
                  >
                    CineMeet
                  </NavLink>
                  <Link to="/account" className="nav-link">
                    {user.fullName || "Tài khoản"}
                  </Link>

                </>
              )}
              <span className="role-badge">
                {isAdmin ? "Quản trị" : user.role}
              </span>
              <button type="button" className="logout-btn" onClick={handleLogout}>
                Đăng xuất
              </button>
            </>
          ) : (
            <>
              <Link to="/movies" className="nav-link">
                Phim
              </Link>
              <Link to="/bookings" className="nav-link">
                Đặt vé
              </Link>
              <Link to="/support" className="nav-link">
                Hỗ trợ
              </Link>
              <Link to="/login" className="nav-link">
                Đăng nhập
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  )
}
