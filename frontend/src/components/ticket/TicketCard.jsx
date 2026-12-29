import { useState } from "react";
import { displayStatus } from "../../utils/displayLabels";
import { DEFAULT_POSTER, getPosterUrl } from "../../utils/movieUtils";
import { notify } from "../../utils/feedback";
import UiIcon from "../common/UiIcon";
import "./TicketCard.css";

const STATUS_LABELS = { CONFIRMED: "Đã xác nhận", PENDING: "Đang chờ", CANCELLED: "Đã hủy", USED: "Đã sử dụng", EXPIRED: "Hết hạn" };
export default function TicketCard({ booking }) {
  const { bookingId, movieTitle, posterUrl, showDate, showtime, cinemaName, roomName, seatLabels = [], status, totalAmount, ticketCount, bookingDate } = booking;
  const [copied, setCopied] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(String(bookingId)); setCopied(true); notify("Đã sao chép mã đơn.", { tone: "success" }); }
    catch { notify("Chưa sao chép được. Bạn có thể chọn và sao chép mã đơn bên dưới.", { tone: "error" }); }
  };
  return <article className="cx-ticket" data-testid={`ticket-${bookingId}`} data-status={status}>
    <div className="cx-ticket-cover"><img src={imageFailed ? DEFAULT_POSTER : getPosterUrl(posterUrl)} alt={movieTitle} loading="lazy" onError={() => setImageFailed(true)} /></div>
    <div className="cx-ticket-info"><div className="cx-ticket-topline"><span className={`cx-ticket-status is-${String(status).toLowerCase()}`}>{STATUS_LABELS[status] || displayStatus(status)}</span>
      {bookingDate && <span className="cx-ticket-booked">Đặt ngày {bookingDate}</span>}</div>
      <h2>{movieTitle}</h2><div className="cx-ticket-time"><UiIcon name="calendar" /><strong>{showDate}</strong><span>{showtime}</span></div>
      <p className="cx-ticket-cinema"><UiIcon name="film" /><span>{cinemaName}{roomName && <small>{roomName}</small>}</span></p>
      <div className="cx-ticket-seats"><span>Ghế của bạn</span><div>{seatLabels.map(seat => <strong key={seat}>{seat}</strong>)}</div></div>
      {booking.combos?.length > 0 && <div className="cx-ticket-combos">{booking.combos.map(c => <div key={c.id}><span>{c.comboName} × {c.quantity}</span>
        <small>{c.fulfillmentStatus === "RECEIVED" ? "Đã nhận" : c.fulfillmentStatus === "PAID_NOT_RECEIVED" ? "Chờ nhận tại rạp" : c.fulfillmentStatus === "CANCELLED" ? "Đã hủy" : "Chưa thanh toán"}</small></div>)}</div>}
    </div><div className="cx-ticket-stub"><div><span className="cx-eyebrow">MÃ ĐƠN ĐẶT VÉ</span><code>{bookingId}</code>
      <button type="button" onClick={copy} aria-label="Sao chép mã đơn" className="cx-ticket-copy"><UiIcon name={copied ? "check" : "copy"} />{copied ? "Đã sao chép" : "Sao chép mã"}</button></div>
      <div className="cx-ticket-total"><span>{ticketCount ?? seatLabels.length} vé · Tổng thanh toán</span><strong>{Number(totalAmount || 0).toLocaleString("vi-VN")} <small>đ</small></strong></div></div>
  </article>;
}
