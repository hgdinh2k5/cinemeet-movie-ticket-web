import ChatAvatar from "./ChatAvatar";
import ChatIcon from "./ChatIcon";
import { uniqueLabels } from "../../../utils/displayLabels";

export default function MatchSection({ matches, loading, error, onRetry, disabled, onCloseMatch, onBlockMatch, onOpenChat, onReport }) {
  return <section className="cinemeet-panel cinemeet-match-card cm-connections">
    <div className="cm-side-heading"><div><p>KẾT NỐI HAI CHIỀU</p><h2>Bạn đã kết nối</h2></div><span>{matches.length}</span></div>
    <div className="cm-connection-list">
      {disabled ? <p className="cm-side-empty">Bật CineMeet để xem những người đã kết nối với bạn.</p> :
        error ? <div className="cm-side-empty is-error" role="alert"><p>{error}</p><button type="button" onClick={onRetry}>Thử lại</button></div> :
        loading ? <p className="cm-side-empty" role="status">Đang tải kết nối…</p> :
        !matches.length ? <p className="cm-side-empty">Chưa có kết nối hai chiều. Quan tâm một hồ sơ để bắt đầu.</p> :
        matches.map((match) => {
          const genres = uniqueLabels(match.favoriteGenres ?? match.peer?.favoriteGenres ?? []);
          return <article key={match.matchId} data-testid={`cinemeet-match-${match.matchId}`} className="cm-connection-card">
            <div className="cm-connection-person"><ChatAvatar name={match.peer?.name || "Người bạn mới"} src={match.peer?.avatar} />
              <div><h3>{match.peer?.name || "Người bạn mới"}</h3><p>{genres[0] ? `Thích phim ${genres[0].toLocaleLowerCase("vi-VN")}` : "Một lời chào cho buổi xem tiếp theo."}</p></div></div>
            {genres.length ? <div className="cm-connection-genres">{genres.slice(0, 4).map((genre) => <span key={genre}>{genre}</span>)}</div> : null}
            <button data-testid={`cinemeet-chat-${match.matchId}`} type="button" className="cm-connection-chat" onClick={() => onOpenChat(match)}>
              <ChatIcon name="message" />Bắt đầu trò chuyện</button>
            <div className="cm-connection-actions">
              <button data-testid={`cinemeet-close-${match.matchId}`} type="button" onClick={() => onCloseMatch(match.matchId)}>Kết thúc kết nối</button>
              <button data-testid={`cinemeet-block-${match.matchId}`} type="button" className="is-danger" onClick={() => onBlockMatch(match.matchId)}>Chặn</button>
              <button data-testid={`cinemeet-report-match-${match.matchId}`} type="button" className="cm-connection-report" onClick={() => onReport(match)} aria-label={`Báo cáo ${match.peer?.name || "người dùng"}`}><ChatIcon name="flag" />Báo cáo</button>
            </div>
          </article>;
        })}
    </div>
  </section>;
}
