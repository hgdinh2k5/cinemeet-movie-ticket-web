import ChatAvatar from "./ChatAvatar";

export default function HistorySection({ activities, loading, error, onRetry }) {
  return <section className="cinemeet-panel cinemeet-history-card cm-history">
    <div className="cm-side-heading"><div><p>NHỮNG LỜI QUAN TÂM</p><h2>Đã quan tâm</h2></div><span>{activities.length} hồ sơ</span></div>
    <div className="cm-history-list cinemeet-scroll">
      {loading ? <p className="cm-side-empty" role="status">Đang tải lịch sử…</p> :
        error ? <div className="cm-side-empty is-error" role="alert"><p>{error}</p><button type="button" onClick={onRetry}>Thử lại</button></div> :
        !activities.length ? <p className="cm-side-empty">Những người bạn quan tâm sẽ xuất hiện tại đây.</p> :
        activities.map((item) => <article key={item.id} className="cm-history-person">
          <ChatAvatar name={item.name || "Người dùng"} src={item.avatar} /><div><h3>{item.name}</h3><p>{item.relativeTime}</p></div>
          <span className="cm-history-status"><i aria-hidden="true" />Đã quan tâm</span>
        </article>)}
    </div>
  </section>;
}
