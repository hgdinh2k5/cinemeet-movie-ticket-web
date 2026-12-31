import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import Header from "../../components/layout/Header";
import Footer from "../../components/layout/Footer";
import UiIcon from "../../components/common/UiIcon";
import { getCineMeetPaymentStatus } from "../../services/cinemeetService";
import { getBookingDetail } from "../../services/bookingUserService";
import { DEFAULT_POSTER, getPosterUrl } from "../../utils/movieUtils";
import { notify } from "../../utils/feedback";
import "./PaymentResultPage.css";

const paymentStates = {
  success: { icon: "check", label: "Đã xác nhận", title: "Thanh toán thành công!", description: "Vé của bạn đã sẵn sàng. Kiểm tra thông tin bên dưới trước khi đến rạp." },
  pending: { icon: "clock", label: "Đang xử lý", title: "Đang xác nhận thanh toán", description: "Hệ thống đang kiểm tra kết quả giao dịch. Bạn có thể kiểm tra lại tại đây." },
  failed: { icon: "close", label: "Chưa hoàn tất", title: "Thanh toán chưa hoàn tất", description: "Giao dịch đã bị hủy hoặc không thành công. Kiểm tra kết quả tại ngân hàng trước khi thử lại." },
  reconcile: { icon: "headphones", label: "Cần đối soát", title: "Cần hỗ trợ xác nhận giao dịch", description: "Giao dịch đã được ghi nhận nhưng chưa thể cấp vé. Liên hệ hỗ trợ kèm mã giao dịch để được kiểm tra." },
  error: { icon: "search", label: "Chưa xác minh", title: "Chưa xác minh được giao dịch", description: "Chưa nhận được kết quả hợp lệ. Kiểm tra vé của bạn hoặc liên hệ hỗ trợ trước khi thanh toán lại." },
};
const groupStatus = { PAID: "success", FAILED: "failed", RECONCILE: "reconcile", PENDING: "pending" };
const bookingStatus = { CONFIRMED: "success", USED: "success", CANCELLED: "failed", EXPIRED: "failed", PENDING: "pending" };

export const PAYMENT_SUCCESS_EVENT = 'cinemax:payment-success';
export const PENDING_PAYMENT_THANKS_KEY = 'cinemax_chatbot_pending_thanks_v1';

export default function PaymentResultPage() {
  const [searchParams] = useSearchParams();
  const { pathname } = useLocation();
  const txnRef = searchParams.get("txnRef");
  const requestedBookingId = searchParams.get("bookingId");
  const isCineMeetPayment = pathname.startsWith("/cinemeet/") && !requestedBookingId;
  const hasReference = isCineMeetPayment ? Boolean(txnRef) : Boolean(requestedBookingId);
  const [status, setStatus] = useState(hasReference ? "pending" : "error");
  const [bookingId, setBookingId] = useState(null);
  const [booking, setBooking] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [copiedReference, setCopiedReference] = useState("");
  const [imageFailed, setImageFailed] = useState(false);
  const requestVersion = useRef(0);
  const runningKey = useRef(null);

  const refreshStatus = useCallback(async () => {
    if (!hasReference) return;
    const key = `${isCineMeetPayment}:${txnRef || requestedBookingId}`;
    if (runningKey.current === key) return;
    runningKey.current = key;
    const version = ++requestVersion.current;
    const current = () => requestVersion.current === version;
    setRefreshing(true); setLoadError("");
    try {
      let resolvedBookingId = requestedBookingId;
      if (isCineMeetPayment) {
        const { data } = await getCineMeetPaymentStatus(txnRef);
        if (!current()) return;
        setStatus(groupStatus[data?.status] || "error");
        resolvedBookingId = data?.bookingId || null;
        setBookingId(resolvedBookingId);
        if (data?.status !== "PAID" || !resolvedBookingId) return;
      }
      try {
        const { data } = await getBookingDetail(resolvedBookingId);
        if (!current()) return;
        setBooking(data); setBookingId(data?.bookingId || resolvedBookingId);
        if (!isCineMeetPayment) setStatus(data?.paymentStatus === "RECONCILE" ? "reconcile" : bookingStatus[data?.status] || "error");
      } catch {
        if (!current()) return;
        if (!isCineMeetPayment) setStatus("error");
        setLoadError("Chưa tải được thông tin vé. Vui lòng kiểm tra lại.");
      }
    } catch {
      if (current()) { setStatus("error"); setLoadError("Chưa kết nối được để kiểm tra giao dịch. Vui lòng thử lại."); }
    } finally {
      if (current()) { runningKey.current = null; setRefreshing(false); }
    }
  }, [hasReference, isCineMeetPayment, txnRef, requestedBookingId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setStatus(hasReference ? "pending" : "error");
      setBooking(null); setBookingId(null); setCopiedReference(""); setImageFailed(false);
      refreshStatus();
    }, 0);
    return () => { window.clearTimeout(timer); requestVersion.current += 1; runningKey.current = null; };
  }, [refreshStatus, hasReference]);
  useEffect(() => {
    if (status !== "pending" || !hasReference) return;
    const timer = window.setInterval(refreshStatus, 3000);
    return () => window.clearInterval(timer);
  }, [status, hasReference, refreshStatus]);

  const isCineMeetBooking = pathname.startsWith("/cinemeet/") || searchParams.get("source") === "cinemeet" || Boolean(booking?.groupBookingSessionId);

  useEffect(() => {
    if (status !== "success") return;
    const paymentKey = bookingId
      ? `booking:${bookingId}`
      : txnRef
        ? `txn:${txnRef}`
        : `path:${window.location.pathname}${window.location.search}`;
    const payload = {
      paymentKey,
      bookingId: bookingId || null,
      txnRef: txnRef || null,
      isCineMeetPayment: isCineMeetBooking,
      paidAt: new Date().toISOString(),
    };
    try {
      sessionStorage.setItem(PENDING_PAYMENT_THANKS_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage errors
    }
    window.dispatchEvent(new CustomEvent(PAYMENT_SUCCESS_EVENT, { detail: payload }));
  }, [status, bookingId, txnRef, isCineMeetBooking]);

  const view = paymentStates[status] || paymentStates.error;
  const reference = bookingId || txnRef;
  const copied = Boolean(reference && copiedReference === reference);
  const copyReference = async () => {
    if (!reference) return;
    try { await navigator.clipboard.writeText(reference); setCopiedReference(reference); }
    catch { notify("Chưa sao chép được mã. Bạn có thể chọn và sao chép trực tiếp.", { tone: "error" }); }
  };

  return <div className="cx-page cx-payment-page"><Header />
    <main className="cx-container cx-payment-main">
      <div className={`cx-payment-card is-${status}`}>
        <section className="cx-payment-summary" aria-live="polite" aria-atomic="true">
          <span className="cx-payment-symbol" aria-hidden="true"><UiIcon name={view.icon} /></span>
          <span className="cx-payment-status"><i />{view.label}</span>
          <h1>{view.title}</h1><p className="cx-payment-description">{view.description}</p>
          {loadError && <p className="cx-payment-error" role="alert">{loadError}</p>}
          {reference && <div className="cx-payment-reference"><div><span>{bookingId ? "Mã đặt vé" : "Mã giao dịch"}</span><code>{reference}</code></div>
            <button type="button" onClick={copyReference} aria-label={copied ? "Đã sao chép mã" : "Sao chép mã"} title={copied ? "Đã sao chép" : "Sao chép mã"}><UiIcon name={copied ? "check" : "copy"} /></button></div>}
          <div className="cx-payment-actions">
            {status === "success" && <Link to="/my-tickets" className="cx-button cx-button-primary"><UiIcon name="ticket" /> Xem vé của tôi</Link>}
            {(status === "pending" || status === "error" || loadError) && hasReference && <button type="button" className="cx-button cx-button-primary" disabled={refreshing} onClick={refreshStatus} aria-busy={refreshing}><UiIcon name="refresh" />{refreshing ? "Đang kiểm tra..." : "Kiểm tra lại"}</button>}
            {(status === "reconcile" || status === "error") && <Link to="/support" className="cx-button cx-button-secondary">Liên hệ hỗ trợ <UiIcon name="arrow" /></Link>}
            <Link to={isCineMeetBooking ? "/cinemeet" : "/"} className="cx-payment-back"><UiIcon name="left" />{isCineMeetBooking ? "Quay lại CineMeet" : "Về trang chủ"}</Link>
          </div>
        </section>
        <aside className="cx-payment-ticket" aria-label="Thông tin vé">
          <header><UiIcon name="ticket" /><span>THÔNG TIN VÉ</span><span className="cx-payment-provider">VNPay</span></header>
          {booking ? <>
            <div className="cx-payment-film"><img src={imageFailed ? DEFAULT_POSTER : getPosterUrl(booking.posterUrl)} alt={booking.movieTitle} onError={() => setImageFailed(true)} />
              <div><span>{isCineMeetBooking ? "CineMeet" : "CINEMAX"}</span><h2>{booking.movieTitle}</h2><p>{booking.cinemaName}</p></div></div>
            <dl className="cx-payment-details"><div><dt>Ngày chiếu</dt><dd>{booking.showDate || "—"}</dd></div><div><dt>Giờ chiếu</dt><dd>{booking.showtime || "—"}</dd></div>
              <div><dt>Phòng chiếu</dt><dd>{booking.roomName || "—"}</dd></div><div><dt>Ghế ngồi</dt><dd className="cx-payment-seats">{booking.seatLabels?.map(seat => <span key={seat}>{seat}</span>)}</dd></div></dl>
            <div className="cx-payment-total"><span>{booking.ticketCount || booking.seatLabels?.length || 0} vé · Tổng thanh toán</span><strong>{Number(booking.totalAmount || 0).toLocaleString("vi-VN")} <small>đ</small></strong></div>
          </> : <div className="cx-payment-ticket-empty"><UiIcon name={status === "success" ? "ticket" : "clock"} /><p>{status === "success" ? "Vé đã được lưu trong tài khoản của bạn." : status === "pending" ? "Thông tin vé sẽ hiển thị khi giao dịch được xác nhận." : "Chưa có thông tin vé được xác nhận."}</p></div>}
          <footer><UiIcon name="lock" /><span>{status === "success" ? "Mang theo mã đặt vé khi đến rạp." : "Kết quả được kiểm tra từ hệ thống CINEMAX."}</span></footer>
        </aside>
      </div>
    </main><Footer /></div>;
}
