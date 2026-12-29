import { Link } from "react-router-dom";
import CinemaBrand from "../common/CinemaBrand";
import UiIcon from "../common/UiIcon";
import "./Footer.css";

const GROUPS = [
  { title: "Cùng bạn xem phim", links: [["/info/about", "Về CINEMAX"], ["/info/help", "Trung tâm hỗ trợ"], ["/info/contact", "Liên hệ"], ["/info/faq", "Câu hỏi thường gặp"]] },
  { title: "Thông tin & chính sách", links: [["/info/privacy", "Chính sách bảo mật"], ["/info/terms", "Điều khoản sử dụng"], ["/info/data", "Lưu trữ dữ liệu"]] },
  { title: "Kết nối", links: [["/info/facebook", "Facebook"], ["/info/twitter", "X / Twitter"], ["/info/instagram", "Instagram"]] },
];
export default function Footer() {
  return <footer className="cx-site-footer"><div className="cx-container cx-footer-main">
    <div className="cx-footer-brand"><Link to="/" aria-label="CINEMAX – Trang chủ"><CinemaBrand /></Link><p>Một bộ phim hay.<br />Một buổi xem đáng nhớ.</p>
      <Link to="/movies" className="cx-footer-explore">Khám phá điện ảnh <UiIcon name="arrow" /></Link></div>
    {GROUPS.map(group => <nav key={group.title} aria-label={group.title}><h2>{group.title}</h2><ul>{group.links.map(([to, label]) => <li key={to}><Link to={to}>{label}</Link></li>)}</ul></nav>)}
    </div><div className="cx-container cx-footer-bottom"><p>© {new Date().getFullYear()} CINEMAX. Bảo lưu mọi quyền.</p><span>Chạm vào điện ảnh, kết nối cùng nhau.</span></div></footer>;
}
