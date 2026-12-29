import authStorage from "../../utils/authStorage.js";
import "./Header.css";
import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import CinemaBrand from "../common/CinemaBrand";

const readStoredUser = () => {
  const token = authStorage.getItem("token");
  const userStr = authStorage.getItem("user");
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
          if (event.detail === 0 || !window.matchMedia("(hover: hover)").matches) setOpen((value) => !value);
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

  const isLoggedIn = Boolean(authStorage.getItem("token") && user);
  const isAdmin = user?.role === "ADMIN";
  const handleLogout = () => {
    authStorage.removeItem("token");
    authStorage.removeItem("user");
    setUser(null);
    navigate("/login");
  };

  const navigationLinks = (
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
      <NavLink to="/support">Hỗ trợ</NavLink>
    </>
  );

  return (
    <header className="header">
      <div className="header-content">
        <Link to="/" className="logo cinemax-brand" aria-label="CINEMAX · Trang chủ"><CinemaBrand /></Link>
        <nav className="site-nav" aria-label="Điều hướng chính">
          {navigationLinks}
          {isLoggedIn ? (
            <HeaderDropdown className="header-account" label={<><span className="header-user-avatar" aria-hidden="true">{user.fullName?.charAt(0).toUpperCase() || "T"}</span><span className="header-user-name">{user.fullName || "Tài khoản"}</span></>}>
              <div className="header-dropdown-caption">
                <strong>{user.fullName || "Tài khoản"}</strong>
              </div>
              {!isAdmin && (
                <>
                  <NavLink to="/account">Tài khoản</NavLink>
                  <NavLink to="/my-tickets">Vé của tôi</NavLink>
                  <NavLink to="/favorites">Phim yêu thích</NavLink>
                  {user.role === "STAFF" && (
                    <>
                      <NavLink to="/staff/pos">Quầy bán vé</NavLink>
                      <NavLink to="/staff/combos">Giao đồ ăn</NavLink>
                    </>
                  )}
                </>
              )}
              <button type="button" className="header-logout" onClick={handleLogout}>Đăng xuất</button>
            </HeaderDropdown>
          ) : (
            <>
              <NavLink className="header-login-link" to="/login">Đăng nhập</NavLink>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
