import { Link } from "react-router-dom";
import ProfileCard from "./ProfileCard";

export default function DiscoverSection({ profiles, loading, swipePending, locationStatus,
  onRefreshLocation, onRetry, onSkip, onLike, onReport }) {
  const activeProfile = profiles[0];
  const missingProfile = locationStatus.kind === "missing-profile";

  return (
    <section className="cinemeet-panel cinemeet-discover-card">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">CineMeet Discover</h1>
          <p className="text-sm text-[#b3b3b3]">Kết nối người có cùng gu xem phim</p>
        </div>
        <button data-testid="cinemeet-refresh-location" type="button" onClick={onRefreshLocation}
          disabled={loading}
          className="rounded-lg border border-[#3a3a3a] bg-[#2a2a2a] px-3 py-2 text-sm text-white transition hover:bg-[#333]">
          Tải lại từ Profile
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center pb-2">
          <div className="h-[410px] w-full max-w-[360px] animate-pulse rounded-2xl bg-[#222]" />
        </div>
      ) : missingProfile ? (
        <div className="rounded-xl border border-[#2a2a2a] bg-[#121212] p-6 text-sm text-[#b3b3b3]">
          <p>Chưa có vị trí Profile.</p>
          <Link to="/account" className="mt-3 inline-block text-[#ffc83b] underline underline-offset-2">Chỉnh sửa Profile</Link>
        </div>
      ) : !activeProfile ? (
        <div className="rounded-xl border border-[#2a2a2a] bg-[#121212] p-6 text-sm text-[#b3b3b3]">
          <p>Chưa có hồ sơ gần khu vực Profile của bạn hoặc phù hợp ở thời điểm này.</p>
          <button type="button" onClick={onRetry} className="mt-3 rounded-lg border border-[#555] px-3 py-2 text-white">Thử tìm lại</button>
        </div>
      ) : (
        <div className="flex justify-center pb-2">
          <ProfileCard key={activeProfile.customerId} profile={activeProfile} pending={swipePending}
            onSkip={() => onSkip(activeProfile)} onLike={() => onLike(activeProfile)}
            onReport={() => onReport(activeProfile)} />
        </div>
      )}
    </section>
  );
}
