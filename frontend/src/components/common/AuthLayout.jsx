import { Link } from "react-router-dom";
import CinemaBrand from "./CinemaBrand";
import UiIcon from "./UiIcon";
import "./AuthLayout.css";

export default function AuthLayout({ children, aside, className = "" }) {
  return <div className={`cx-page cx-auth-page ${className}`}>
    <header className="cx-auth-topbar"><Link to="/" className="cx-auth-brand" aria-label="CINEMAX – Trang chủ"><CinemaBrand /></Link>
      <Link to="/" className="cx-auth-home"><UiIcon name="left" /> Về trang chủ</Link></header>
    <main className={`cx-auth-layout${aside ? "" : " cx-auth-layout--single"}`}>{aside}{children}</main>
    <footer className="cx-auth-footer"><span>© {new Date().getFullYear()} CINEMAX</span><nav aria-label="Thông tin tài khoản"><Link to="/info/privacy">Bảo mật</Link><Link to="/info/help">Trợ giúp</Link></nav></footer>
  </div>;
}
