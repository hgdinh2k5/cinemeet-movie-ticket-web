import ChatAvatar from "./ChatAvatar";
import ChatIcon from "./ChatIcon";

export default function MatchPopup({ popup, profile, dialogRef, onClose, onChat }) {
  const genres = [...new Map((popup.favoriteGenres ?? []).map((genre) => [genre.trim().toLocaleLowerCase("vi-VN"), genre])).values()];
  return <div className="cm-match-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section ref={dialogRef} data-testid="cinemeet-match-popup" role="dialog" aria-modal="true"
      aria-label="Hai bạn đã kết nối!" className="cinemeet-match-popup cm-match-popup">
      <button type="button" className="cm-icon-button cm-match-close" onClick={onClose} aria-label="Đóng thông báo kết nối"><ChatIcon name="close" /></button>
      <span className="cm-overline">MỘT KẾT NỐI MỚI · MỘT CÂU CHUYỆN MỚI</span>
      <div className="cm-match-portraits"><div><ChatAvatar name={profile?.fullName || "Bạn"} src={profile?.profileCard?.avatarUrl} /><span>Bạn</span></div>
        <span className="cm-match-heart"><ChatIcon name="heart" /></span>
        <div><ChatAvatar name={popup.name} src={popup.avatar} /><span>{popup.name}</span></div></div>
      <h3>Hai bạn đã kết nối!</h3><p className="cm-match-copy">Bạn và <strong>{popup.name}</strong> cùng muốn kết nối.<br />Một bộ phim hay đang chờ hai bạn.</p>
      {genres.length ? <div className="cm-match-interests"><p>GU PHIM CỦA NGƯỜI BẠN MỚI</p><div>{genres.slice(0, 5).map((genre) => <span key={genre}>{genre}</span>)}</div></div> : null}
      <div className="cm-match-actions"><button type="button" className="cm-button cm-button-primary" onClick={onChat}><ChatIcon name="message" />Bắt đầu trò chuyện</button>
        <button type="button" className="cm-button cm-button-quiet" onClick={onClose}>Tiếp tục khám phá</button></div>
    </section>
  </div>;
}
