import { useMemo, useState } from "react";
import ChatIcon from "./ChatIcon";
import { sameId } from "../../../services/cineMeetIds";

const formatDate = (value) => new Date(value).toLocaleString("vi-VN", {
  hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit",
});
const searchable = (value) => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/đ/g, "d");

export default function InvitationPicker({ showtimes, selectedId, onSelect, onSubmit, onCancel, busy, loading }) {
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => showtimes.filter((item) => searchable(`${item.movieTitle} ${item.cinemaName} ${item.roomName}`)
    .includes(searchable(query.trim()))), [showtimes, query]);
  const selected = showtimes.find((item) => sameId(item.id, selectedId));
  return <div className="cm-invite-picker">
    <div className="cm-plan-heading"><span className="cm-overline">MỘT LỜI HẸN ĐIỆN ẢNH</span>
      <h4>Chọn phim cho hai bạn</h4><p>Gửi một suất chiếu. Cùng đồng ý, cùng chọn ghế cạnh nhau.</p></div>
    <label className="cm-showtime-search"><ChatIcon name="search" />
      <input aria-label="Tìm phim hoặc rạp" placeholder="Tìm phim, rạp chiếu…" value={query} onChange={(event) => setQuery(event.target.value)} />
    </label>
    <div className="cm-showtime-results" data-testid="cinemeet-showtime-select" role="radiogroup" aria-label="Suất chiếu"
      onKeyDown={(event) => {
        if (!["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight"].includes(event.key)) return;
        const options = [...event.currentTarget.querySelectorAll('[role="radio"]:not(:disabled)')];
        if (!options.length) return;
        event.preventDefault();
        const direction = ["ArrowDown", "ArrowRight"].includes(event.key) ? 1 : -1;
        const index = options.indexOf(document.activeElement);
        const next = options[(index + direction + options.length) % options.length];
        next.focus(); next.click();
      }}>
      {filtered.map((item) => <button type="button" role="radio" aria-checked={sameId(item.id, selectedId)}
        key={item.id} className={`cm-showtime-option ${sameId(item.id, selectedId) ? "is-selected" : ""}`}
        onClick={() => onSelect(item.id)} disabled={busy}>
        <span className="cm-showtime-poster">{typeof item.moviePosterUrl === "string" && item.moviePosterUrl ?
          <img src={item.moviePosterUrl} alt="" loading="lazy" /> : <ChatIcon name="ticket" />}</span>
        <span className="cm-showtime-copy"><strong>{item.movieTitle}</strong><span>{item.cinemaName}</span>
          <small>{formatDate(item.startTime)} · {item.roomName}</small></span>
        <span className="cm-radio-dot">{sameId(item.id, selectedId) ? <ChatIcon name="check" /> : null}</span>
      </button>)}
      {loading ? <p className="cm-inline-empty" role="status">Đang tải suất chiếu…</p> : !filtered.length ? <p className="cm-inline-empty">{showtimes.length ? "Không có suất chiếu khớp tìm kiếm." : "Hiện chưa có suất chiếu khả dụng."}</p> : null}
    </div>
    <div className="cm-invite-footer">
      {selected ? <p>Lời mời đã chọn: <strong>{selected.movieTitle}</strong> · {formatDate(selected.startTime)}</p> : null}
      <button data-testid="cinemeet-invitation-submit" type="button" className="cm-button cm-button-primary"
        disabled={!selected || busy || loading} onClick={onSubmit}><ChatIcon name="send" />{busy ? "Đang gửi…" : "Gửi lời mời"}</button>
      <button type="button" className="cm-button cm-button-quiet" onClick={onCancel} disabled={busy}>Quay lại trò chuyện</button>
    </div>
  </div>;
}
