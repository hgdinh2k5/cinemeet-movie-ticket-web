import { useState } from "react";
import { uniqueLabels } from "../../../utils/displayLabels";
import ChatIcon from "./ChatIcon";
import "../DiscoveryPerson.css";

export default function ProfileCard({ profile, pending, exitDirection, onSkip, onLike }) {
  const [imageFailed, setImageFailed] = useState(false);
  const name = profile.name || "Người bạn mới";
  const initials = name.trim().split(/\s+/).slice(-2).map((word) => word[0]).join("").toUpperCase();
  const genres = uniqueLabels(profile.favoriteGenres);
  const score = Number.isFinite(profile.compatibilityScore)
    ? Math.max(0, Math.min(100, Math.round(profile.compatibilityScore))) : null;
  return <article data-testid={`cinemeet-profile-${profile.customerId}`} aria-busy={pending}
    className={`cinemeet-person-card cm-discovery-person ${exitDirection ? "cinemeet-exit-" + exitDirection : ""}`}>
    <div className="cinemeet-person-portrait">
      {profile.avatar && !imageFailed ? <img src={profile.avatar} alt={name} loading="lazy" onError={() => setImageFailed(true)} /> :
        <div className="cm-discovery-placeholder" aria-hidden="true"><span className="cm-discovery-monogram">{initials}</span>
          <span className="cm-discovery-film"><ChatIcon name="ticket" />MỘT BỘ PHIM · MỘT KẾT NỐI</span></div>}
      <div className="cinemeet-person-title"><p>NGƯỜI BẠN XEM PHIM TIẾP THEO</p><h3>{name}</h3>
        {profile.age > 0 ? <span className="cm-discovery-age">{profile.age} tuổi</span> : null}</div>
    </div>
    <div className="cinemeet-person-details">
      {score !== null ? <div className="cm-discovery-score"><div><span>ĐỘ HỢP GU ĐIỆN ẢNH</span><strong>{score}<small>%</small></strong></div>
        <meter min="0" max="100" value={score} aria-label={`${score}% hợp gu phim`} /><p>Dựa trên sở thích phim của hai bạn</p></div> : null}
      <div className="cm-discovery-about"><span className="cm-discovery-label">ĐÔI NÉT VỀ BẠN ẤY</span>
        <p className="cinemeet-person-bio">{profile.bio || "Một bộ phim hay có thể là khởi đầu cho cuộc trò chuyện."}</p></div>
      {genres.length ? <div className="cinemeet-genre-chips">{genres.slice(0, 4).map((genre) => <span key={genre}>{genre}</span>)}</div> : null}
      {profile.frequentCinemas?.[0] ? <p className="cinemeet-person-cinema"><ChatIcon name="ticket" /><span>Rạp thường đến</span>{profile.frequentCinemas[0]}</p> : null}
      <div className="cinemeet-person-actions"><button data-testid={`cinemeet-skip-${profile.customerId}`} type="button" disabled={pending} onClick={onSkip}><ChatIcon name="close" />Bỏ qua</button>
        <button data-testid={`cinemeet-like-${profile.customerId}`} type="button" disabled={pending} onClick={onLike}><ChatIcon name="heart" />{pending ? "Đang xử lý…" : "Quan tâm"}</button></div>
    </div>
  </article>;
}
