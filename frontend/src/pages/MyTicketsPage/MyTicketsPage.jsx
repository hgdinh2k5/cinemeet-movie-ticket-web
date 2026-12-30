import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import Header from "../../components/layout/Header";
import Footer from "../../components/layout/Footer";
import UiIcon from "../../components/common/UiIcon";
import TicketCard from "../../components/ticket/TicketCard";
import { getMyBookings } from "../../services/bookingUserService";
import "./MyTicketsPage.css";

function showTimestamp(booking) {
  const parts = String(booking.showDate || "").split("/");
  const time = String(booking.showtime || "").match(/(\d{1,2}):(\d{2})/);
  const date = parts.length === 3 ? new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]), Number(time?.[1] || 0), Number(time?.[2] || 0)) : new Date(booking.showDate);
  return date.getTime();
}
const isWatched = (booking, now) => booking.status === "USED" || showTimestamp(booking) < now;
const TABS = [{ key: "ALL", label: "Tất cả vé" }, { key: "UPCOMING", label: "Sắp tới" }, { key: "WATCHED", label: "Đã xem" }];

export default function MyTicketsPage() {
  const [bookings, setBookings] = useState([]);
  const [activeTab, setActiveTab] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true); setError("");
    getMyBookings().then(res => {
      if (active) setBookings((Array.isArray(res.data) ? res.data : []).filter(b => ["CONFIRMED", "USED"].includes(b.status)));
    }).catch(err => { if (active) setError(err.response?.data?.message || "Không tải được danh sách vé. Vui lòng thử lại."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [retry]);
  const now = Date.now();
  const filtered = bookings.filter(b => activeTab === "ALL" || (activeTab === "WATCHED" ? isWatched(b, now) : !isWatched(b, now)));
  const counts = { ALL: bookings.length, UPCOMING: bookings.filter(b => !isWatched(b, now)).length, WATCHED: bookings.filter(b => isWatched(b, now)).length };
  return <div className="cx-page cx-tickets-page"><Header />
    <main className="cx-container cx-library-main">
      <header className="cx-library-heading"><div><span className="cx-eyebrow"><UiIcon name="ticket" /> NHỮNG BUỔI XEM CỦA BẠN</span>
        <h1>Vé của tôi</h1><p>Mọi cuộc hẹn với màn ảnh, được lưu giữ ở một nơi.</p></div>
        <Link to="/bookings" className="cx-button cx-button-secondary">Đặt vé mới <UiIcon name="arrow" /></Link></header>
      <div className="cx-ticket-toolbar"><div className="cx-library-tabs" role="group" aria-label="Lọc vé theo lịch chiếu">
        {TABS.map(tab => <button type="button" key={tab.key} data-testid={`my-tickets-tab-${tab.key}`} aria-pressed={activeTab === tab.key}
          className={activeTab === tab.key ? "is-active" : ""} onClick={() => setActiveTab(tab.key)}>{tab.label}{!loading && !error && <span>{counts[tab.key]}</span>}</button>)}
      </div><p>Vé đã thanh toán thành công</p></div>
      {loading ? <div className="cx-state" role="status"><UiIcon name="ticket" /><p>Đang tải danh sách vé...</p></div> : error ?
        <div className="cx-state" role="alert"><h3>Chưa tải được vé</h3><p>{error}</p><button className="cx-button" onClick={() => setRetry(n => n + 1)}>Thử lại</button></div> : filtered.length ?
          <div className="cx-ticket-list">{filtered.map(b => <TicketCard key={b.bookingId} booking={b} />)}</div> :
          <div className="cx-state cx-library-empty" data-testid="my-tickets-empty"><span className="cx-library-empty-icon"><UiIcon name="ticket" /></span>
            <h2>{activeTab === "ALL" ? "Buổi xem đầu tiên đang chờ bạn" : activeTab === "UPCOMING" ? "Bạn chưa có lịch xem sắp tới" : "Chưa có buổi xem nào ở đây"}</h2>
            <p>Khám phá phim đang chiếu và chọn một suất chiếu dành cho bạn.</p><Link to="/bookings" className="cx-button cx-button-primary">Tìm phim để xem <UiIcon name="arrow" /></Link></div>}
    </main><Footer /></div>;
}
