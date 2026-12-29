import { Link } from "react-router-dom";
import ProfileCard from "./ProfileCard";

export default function DiscoverSection({ profiles, loading, swipePending, swipeDirection, discoverStatus,
  onRetry, onSkip, onLike }) {
  const active = profiles[0];
  return <section className="cinemeet-panel cinemeet-discover-card">
    <div className="cinemeet-section-heading"><div><p className="cinemeet-eyebrow">MỘT BỘ PHIM · MỘT KẾT NỐI MỚI</p>
      <h2>Cùng gu, cùng một suất chiếu</h2><p>Khám phá người bạn xem phim tiếp theo của bạn.</p></div>
    </div>
    {loading ? <div className="cinemeet-discover-loading" role="status">
      <p>Đang tìm hồ sơ gợi ý…</p>
      <div className="cinemeet-profile-skeleton" aria-hidden="true"><div /><p /><p /><p /></div>
    </div> :
      discoverStatus.kind === "error" ? <div className="cinemeet-empty cinemeet-discover-error" role="alert"><h3>Không tải được hồ sơ gợi ý</h3>
        <p>{discoverStatus.message}</p><div className="cinemeet-empty-actions"><button onClick={onRetry}>Tải lại hồ sơ</button></div></div> :
      !active ? <div className="cinemeet-empty cinemeet-no-candidates" data-testid="cinemeet-discover-empty">
        <div className="cinemeet-empty-cinema" aria-hidden="true">
          <svg viewBox="0 0 64 48" fill="none"><path d="M7 5h50M12 11h40" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            <path d="M9 23a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v11H9V23ZM39 23a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v11H39V23Z" stroke="currentColor" strokeWidth="2" />
            <path d="M6 29v11h22V29M36 29v11h22V29M10 40v4M24 40v4M40 40v4M54 40v4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
        </div>
        <h3>Chưa có bạn xem phim phù hợp</h3>
        <p>Hiện chưa có thêm hồ sơ đang bật CineMeet để gợi ý cho bạn.</p>
        <p className="cinemeet-empty-guidance">Bạn có thể cập nhật hồ sơ hoặc quay lại sau khi có người tham gia mới.</p>
        <div className="cinemeet-empty-actions"><Link to="/account?edit=profile">Chỉnh sửa hồ sơ</Link><button type="button" onClick={onRetry}>Tìm lại hồ sơ</button></div>
      </div> :
      <ProfileCard key={active.customerId} profile={active} pending={swipePending} exitDirection={swipeDirection}
        onSkip={() => onSkip(active)} onLike={() => onLike(active)} />}
  </section>;
}
