import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import supportRequestService from "../../services/supportRequestService";
import { displayStatus } from "../../utils/displayLabels";
import Header from "../../components/layout/Header";
import Footer from "../../components/layout/Footer";
import UiIcon from "../../components/common/UiIcon";
import useDialogFocus from "../../hooks/useDialogFocus";
import "./SupportPage.css";

const ISSUE_TYPES = ["Tài khoản", "Đặt vé", "Thanh toán", "Phim", "Lỗi hệ thống", "Khác"];
const emptyForm = { title: "", content: "", issueType: "" };
const statusLabel = (status) => status && /[À-ỹ]/.test(status) ? status : displayStatus(status || "PENDING");
const statusClass = (status) => {
  const label = statusLabel(status).toLocaleLowerCase("vi-VN");
  return /giải quyết|hoàn tất|đã xử lý/.test(label) ? "is-resolved" : /đang/.test(label) ? "is-processing" : "is-pending";
};
const formatDate = (value) => {
  const date = new Date(value);
  return !value || Number.isNaN(date.getTime()) ? "Chưa cập nhật" : date.toLocaleString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
};

export default function SupportPage() {
  const isAdmin = useLocation().pathname.startsWith("/admin");
  const [activeTab, setActiveTab] = useState("create");
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(false);
  const sending = useRef(false);
  const [successInfo, setSuccessInfo] = useState(null);
  const [error, setError] = useState("");
  const [myRequests, setMyRequests] = useState([]);
  const [loadingRequests, setLoadingRequests] = useState(true);
  const [historyError, setHistoryError] = useState("");
  const [selectedTicket, setSelectedTicket] = useState(null);
  const fetchMyRequests = useCallback(async () => {
    setLoadingRequests(true); setHistoryError("");
    try { const data = await supportRequestService.getMyRequests(); setMyRequests(Array.isArray(data) ? data : []); }
    catch { setHistoryError("Chưa tải được lịch sử yêu cầu. Vui lòng thử lại."); }
    finally { setLoadingRequests(false); }
  }, []);
  useEffect(() => { fetchMyRequests(); }, [fetchMyRequests]);
  const change = (event) => { const { name, value } = event.target; setForm((current) => ({ ...current, [name]: value })); setError(""); };
  const submit = async (event) => {
    event.preventDefault();
    if (sending.current) return;
    setSuccessInfo(null); setError("");
    if (!form.title.trim()) { setError("Vui lòng nhập tiêu đề yêu cầu."); return; }
    if (!form.issueType) { setError("Vui lòng chọn loại vấn đề."); return; }
    if (!form.content.trim()) { setError("Vui lòng mô tả vấn đề cần hỗ trợ."); return; }
    if (form.content.length > 5000) { setError("Nội dung không được vượt quá 5000 ký tự."); return; }
    sending.current = true; setLoading(true);
    try {
      const response = await supportRequestService.create({ ...form, title: form.title.trim(), content: form.content.trim() });
      if (!response || !(response.success || response.id)) throw new Error("Unconfirmed request");
      setSuccessInfo({ id: response.id, status: response.status || "Chờ xử lý", message: response.message || "Đã gửi yêu cầu hỗ trợ" });
      setForm(emptyForm); fetchMyRequests();
    } catch (failure) { setError(failure.response?.data?.message || "Chưa gửi được yêu cầu. Thông tin vừa nhập vẫn được giữ lại."); }
    finally { sending.current = false; setLoading(false); }
  };
  const openHistory = () => { setActiveTab("history"); fetchMyRequests(); };
  return <div className={`cx-page cx-support-page ${isAdmin ? "cx-support-embedded" : ""}`}>
    {!isAdmin ? <Header /> : null}
    <main className="cx-container cx-support-main"><header className="cx-support-heading"><div><span className="cx-eyebrow">CÙNG BẠN TRỌN VẸN BUỔI XEM</span><h1>Bạn cần CINEMAX hỗ trợ?</h1><p>Gửi yêu cầu, theo dõi phản hồi và để chúng tôi giúp trải nghiệm của bạn suôn sẻ hơn.</p></div><span className="cx-support-emblem"><UiIcon name="headphones" /></span></header>
      <div className="cx-support-layout"><aside className="cx-support-guide"><section className="cx-panel"><span className="cx-eyebrow">TRƯỚC KHI GỬI YÊU CẦU</span><h2>Một vài gợi ý nhỏ.</h2><p>Thông tin càng rõ ràng, chúng tôi càng dễ tìm đúng vấn đề bạn đang gặp.</p>
        <ul><li><UiIcon name="ticket" /><div><strong>Liên quan đến đặt vé?</strong><p>Thêm mã đặt vé, tên phim và suất chiếu vào nội dung yêu cầu.</p></div></li>
          <li><UiIcon name="message" /><div><strong>Gặp lỗi khi sử dụng?</strong><p>Mô tả thao tác và thông báo lỗi bạn nhìn thấy.</p></div></li></ul></section>
        <section className="cx-panel cx-support-faq"><h2>Có thể bạn đang tìm</h2>
          <details><summary>Tôi xem lại vé ở đâu?</summary><p>{isAdmin ? "Bạn có thể tra cứu thông tin trong mục quản lý đặt vé." : <>Mở <Link to="/my-tickets">Vé của tôi</Link> để kiểm tra những đơn đặt vé đã thanh toán.</>}</p></details>
          <details><summary>Tôi theo dõi yêu cầu thế nào?</summary><p>Chọn “Yêu cầu đã gửi”, rồi mở yêu cầu để xem nội dung và trạng thái hiện tại.</p></details>
          <details><summary>Tôi cần tìm phim và suất chiếu?</summary><p>{isAdmin ? "Thông tin phim và lịch chiếu được quản lý trong các mục tương ứng." : <>Khám phá <Link to="/movies">danh sách phim</Link> hoặc hỏi trợ lý CINEMAX để được gợi ý.</>}</p></details>
        </section></aside>
        <section className="cx-support-workspace"><nav className="cx-support-tabs" aria-label="Nội dung hỗ trợ"><button type="button" aria-pressed={activeTab === "create"} className={activeTab === "create" ? "is-active" : ""} onClick={() => setActiveTab("create")}><UiIcon name="send" />Gửi yêu cầu mới</button>
          <button type="button" aria-pressed={activeTab === "history"} className={activeTab === "history" ? "is-active" : ""} onClick={openHistory}><UiIcon name="clock" />Yêu cầu đã gửi<span>{myRequests.length}</span></button></nav>
          {activeTab === "create" ? <div className="cx-panel cx-support-form-card"><h2>Chúng tôi đang lắng nghe.</h2><p className="cx-support-form-intro">Chia sẻ vấn đề của bạn bên dưới.</p>
            {successInfo ? <div className="cx-alert is-success" role="status"><UiIcon name="check" /><div><strong>{successInfo.message}</strong><p>Mã yêu cầu: #{successInfo.id} · {statusLabel(successInfo.status)}</p><button type="button" onClick={openHistory}>Theo dõi yêu cầu <UiIcon name="arrow" /></button></div></div> : null}
            {error ? <p className="cx-alert" role="alert">{error}</p> : null}
            <form onSubmit={submit} noValidate aria-busy={loading}><fieldset disabled={loading}>
              <div className="cx-support-field-row"><div className="cx-field"><label htmlFor="support-title">Tiêu đề yêu cầu <span>*</span></label><input id="support-title" name="title" value={form.title} onChange={change} maxLength={150} placeholder="Ví dụ: Chưa nhận được vé sau thanh toán" /></div>
                <div className="cx-field"><label htmlFor="support-issue">Loại vấn đề <span>*</span></label><select id="support-issue" name="issueType" value={form.issueType} onChange={change}><option value="">Chọn loại vấn đề</option>{ISSUE_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}</select></div></div>
              <div className="cx-field"><label htmlFor="support-content">Nội dung cần hỗ trợ <span>{form.content.length}/5000</span></label><textarea id="support-content" name="content" rows={7} value={form.content} onChange={change} maxLength={5000} placeholder="Điều gì đã xảy ra? Bạn đang cần chúng tôi giúp gì?" /></div>
            </fieldset><footer><p>Bạn có thể theo dõi trạng thái sau khi gửi.</p><div><button type="button" className="cx-button cx-button-secondary" disabled={loading} onClick={() => { setForm(emptyForm); setError(""); setSuccessInfo(null); }}>Xóa nội dung</button>
              <button type="submit" className="cx-button cx-button-primary" disabled={loading}><UiIcon name="send" />{loading ? "Đang gửi…" : "Gửi yêu cầu"}</button></div></footer></form>
          </div> : <div className="cx-panel cx-support-history"><div className="cx-support-history-heading"><h2>Những yêu cầu của bạn</h2><button type="button" className="cx-icon-button" onClick={fetchMyRequests} disabled={loadingRequests} aria-label="Làm mới danh sách yêu cầu"><UiIcon name="refresh" /></button></div>
            {loadingRequests ? <div className="cx-state" role="status"><p>Đang tải lịch sử yêu cầu…</p></div> : historyError ? <div className="cx-state" role="alert"><p>{historyError}</p><button type="button" className="cx-button cx-button-secondary" onClick={fetchMyRequests}>Thử lại</button></div> :
              !myRequests.length ? <div className="cx-state"><UiIcon name="message" /><h3>Chưa có yêu cầu hỗ trợ</h3><p>Mỗi yêu cầu bạn gửi sẽ được lưu tại đây để tiện theo dõi.</p><button type="button" className="cx-button cx-button-secondary" onClick={() => setActiveTab("create")}>Gửi yêu cầu đầu tiên</button></div> :
                <div className="cx-support-request-list">{myRequests.map((request) => <button key={request.id} type="button" className="cx-support-request" onClick={() => setSelectedTicket(request)}>
                  <span className="cx-support-request-icon"><UiIcon name="message" /></span><span className="cx-support-request-copy"><strong>{request.title}</strong><span>{request.issueType} · {formatDate(request.createdAt)}</span></span>
                  <span className={`cx-support-status ${statusClass(request.status)}`}>{statusLabel(request.status)}</span><UiIcon name="right" /></button>)}</div>}
          </div>}
        </section>
      </div>
    </main>
    {selectedTicket ? <SupportTicketDialog ticket={selectedTicket} onClose={() => setSelectedTicket(null)} /> : null}
    {!isAdmin ? <Footer /> : null}
  </div>;
}

function SupportTicketDialog({ ticket, onClose }) {
  const ref = useDialogFocus(true, onClose);
  return <div className="cx-support-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section ref={ref} className="cx-support-dialog" role="dialog" aria-modal="true" aria-labelledby="support-ticket-heading">
    <header><span className="cx-eyebrow">YÊU CẦU #{ticket.id}</span><button type="button" className="cx-icon-button" onClick={onClose} aria-label="Đóng yêu cầu hỗ trợ"><UiIcon name="close" /></button></header>
    <h2 id="support-ticket-heading">{ticket.title}</h2><div className="cx-support-ticket-meta"><span>{ticket.issueType}</span><span>{formatDate(ticket.createdAt)}</span><span className={`cx-support-status ${statusClass(ticket.status)}`}>{statusLabel(ticket.status)}</span></div>
    <div className="cx-support-ticket-content">{ticket.content || "Chưa có nội dung chi tiết."}</div><footer><button type="button" className="cx-button cx-button-secondary" onClick={onClose}>Quay lại danh sách</button></footer>
  </section></div>;
}
