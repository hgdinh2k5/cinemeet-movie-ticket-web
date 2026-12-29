import "./Header.css";
import { useEffect, useRef, useState } from "react";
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

function HeaderDropdown({ label, children, className = "" }) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);
  const buttonRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event) => {
      if (!containerRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [open]);

  return (
    <div
      ref={containerRef}
      className={`header-dropdown ${className}`}
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") setOpen(true);
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse") setOpen(false);
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          setOpen(false);
          buttonRef.current?.focus();
        }
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        className="header-dropdown-trigger"
        aria-expanded={open}
        onClick={(event) => {
          if (event.detail > 0 && window.matchMedia("(hover: hover)").matches) setOpen(true);
          else setOpen((value) => !value);
        }}
      >
        {label}<span className="header-chevron" aria-hidden="true" />
      </button>
      {open && (
        <div className="header-dropdown-panel" onClick={(event) => {
          if (event.target.closest("a, button")) setOpen(false);
        }}>
          {children}
        </div>
      )}
    </div>
  );
}

export default function Header() {
  const navigate = useNavigate();
  const [user, setUser] = useState(readStoredUser);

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
    setUser(null);
    navigate("/login");
  };

  const mainLinks = (
    <>
      <NavLink to="/" end>Trang chủ</NavLink>
      {!isAdmin && (
        <>
          <NavLink to="/movies">Phim</NavLink>
          <NavLink to="/bookings">Đặt vé</NavLink>
          {isLoggedIn && <NavLink to="/cinemeet">CineMeet</NavLink>}
        </>
      )}
      {isAdmin && <NavLink to="/admin">Bảng quản trị</NavLink>}
    </>
  );

  return (
    <header className="header">
      <div className="header-content">
        <Link to="/" className="logo">CINEMAX</Link>
        <nav className="site-nav" aria-label="Điều hướng chính">
          <div className="header-main-links">{mainLinks}</div>
          <HeaderDropdown label="Khám phá" className="header-mobile-dropdown">
            {mainLinks}
            {!isLoggedIn && <NavLink to="/support">Hỗ trợ</NavLink>}
          </HeaderDropdown>
          {isLoggedIn ? (
            <HeaderDropdown label="Cá nhân">
              <div className="header-dropdown-caption">
                <strong>{user.fullName || "Tài khoản"}</strong>
                <span>{isAdmin ? "Quản trị" : user.role}</span>
              </div>
              {!isAdmin && (
                <>
                  <NavLink to="/account">Tài khoản</NavLink>
                  <NavLink to="/my-tickets">Vé của tôi</NavLink>
                  <NavLink to="/favorites">Phim yêu thích</NavLink>
                  {user.role === "STAFF" && (
                    <>
                      <NavLink to="/staff/pos">Quầy POS</NavLink>
                      <NavLink to="/staff/combos">Giao Combo</NavLink>
                    </>
                  )}
                </>
              )}
              <NavLink to="/support">Hỗ trợ</NavLink>
              <button type="button" className="header-logout" onClick={handleLogout}>Đăng xuất</button>
            </HeaderDropdown>
          ) : (
            <>
              <NavLink className="header-support-link" to="/support">Hỗ trợ</NavLink>
              <NavLink className="header-login-link" to="/login">Đăng nhập</NavLink>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
