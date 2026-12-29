import { confirmAction, notify } from "../../utils/feedback.js";
import { useCallback, useEffect, useRef, useState } from "react";
import Header from "../../components/layout/Header";
import Footer from "../../components/layout/Footer";
import { getProfile, updateProfile } from "../../services/customerService";
import {
  blockMatch,
  closeMatch,
  discoverProfiles,
  getLikedProfiles,
  getMyCineMeetReports,
  getMatches,
  swipeLeft,
  swipeRight,
} from "../../services/cinemeetService";
import DiscoverSection from "./components/DiscoverSection";
import HistorySection from "./components/HistorySection";
import MatchSection from "./components/MatchSection";
import ChatPanel from "./components/ChatPanel";
import MatchPopup from "./components/MatchPopup";
import CineMeetCurtain from "./components/CineMeetCurtain";
import ReportModal from "./components/ReportModal";
import MyReportsModal from "./components/MyReportsModal";
import "./CineMeetPage.css";
import "./CineMeetChat.css";
import useDialogFocus from "../../hooks/useDialogFocus";

const DISCOVER_REFILL_THRESHOLD = 2;
const CURTAIN_DURATION_MS = 1200;
const formatLikedAt = (value) =>
  value
    ? new Date(value).toLocaleString("vi-VN", {
        hour: "2-digit",
        minute: "2-digit",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      })
    : "Đã thích trước đó";

export default function CineMeetPage() {
  const [profileData, setProfileData] = useState(null);
  const [cineMeetEnabled, setCineMeetEnabled] = useState(true);
  const [savingCineMeet, setSavingCineMeet] = useState(false);
  const [discoverList, setDiscoverList] = useState([]);
  const [matches, setMatches] = useState([]);
  const [activities, setActivities] = useState([]);
  const [loadingDiscover, setLoadingDiscover] = useState(true);
  const [loadingMatches, setLoadingMatches] = useState(true);
  const [matchError, setMatchError] = useState("");
  const [historyError, setHistoryError] = useState("");
  const [historyLoading, setHistoryLoading] = useState(true);
  const [error, setError] = useState("");
  const [discoverStatus, setDiscoverStatus] = useState({ kind: "idle" });
  const [popup, setPopup] = useState(null);
  const popupRef = useDialogFocus(Boolean(popup), () => setPopup(null));
  const [activeChat, setActiveChat] = useState(null);
  const [discoverExhausted, setDiscoverExhausted] = useState(false);
  const [swipePending, setSwipePending] = useState(false);
  const [swipeDirection, setSwipeDirection] = useState("");
  const [reportTarget, setReportTarget] = useState(null);
  const stageRef = useRef(null);
  const curtainTimerRef = useRef(null);
  const curtainMovingRef = useRef(false);
  const [curtainMoving, setCurtainMoving] = useState(false);
  const [stageHeight, setStageHeight] = useState(null);
  const [myReports, setMyReports] = useState([]);
  const [reportsOpen, setReportsOpen] = useState(false);
  const [reportsLoading, setReportsLoading] = useState(false);
  const [reportsError, setReportsError] = useState("");
  const discoverFetchInFlightRef = useRef(null);
  const matchesFetchInFlightRef = useRef(null);
  const matchesGenerationRef = useRef(0);
  const swipeInFlightRef = useRef(false);
  const likedProfilesRef = useRef(new Set());
  const discoverGenerationRef = useRef(0);

  const buildProfilePayload = (enabled) => ({ profileCard: { cineMeetEnabled: enabled } });

  const fetchDiscover = useCallback(async ({ append = false, silent = false } = {}) => {
    const generation = discoverGenerationRef.current;
    if (discoverFetchInFlightRef.current === generation) {
      return [];
    }

    discoverFetchInFlightRef.current = generation;
    if (!silent) {
      setLoadingDiscover(true);
    }
    try {
      const { data } = await discoverProfiles();
      if (generation !== discoverGenerationRef.current) return [];
      const incoming = (data ?? []).filter((profile) => !likedProfilesRef.current.has(String(profile.customerId)));

      setDiscoverList((prev) => {
        if (!append) {
          return incoming;
        }

        const knownIds = new Set(prev.map((profile) => profile.customerId));
        const newProfiles = incoming.filter((profile) => !knownIds.has(profile.customerId));
        return [...prev, ...newProfiles];
      });
      setDiscoverExhausted(incoming.length === 0);
      setDiscoverStatus({ kind: "ready" });
      return incoming;
    } catch (err) {
      if (generation === discoverGenerationRef.current) {
        setDiscoverStatus({ kind: "error", message: err?.response?.data?.message ?? "Không tải được danh sách đề xuất CineMeet." });
      }
      return [];
    } finally {
      if (discoverFetchInFlightRef.current === generation) {
        discoverFetchInFlightRef.current = null;
      }
      if (!silent && generation === discoverGenerationRef.current) {
        setLoadingDiscover(false);
      }
    }
  }, []);

  const fetchMatches = useCallback(async ({ silent = false } = {}) => {
    const generation = matchesGenerationRef.current;
    if (matchesFetchInFlightRef.current === generation) return;
    matchesFetchInFlightRef.current = generation;
    if (!silent) {
      setLoadingMatches(true);
      setMatchError("");
    }
    try {
      const { data } = await getMatches();
      if (generation !== matchesGenerationRef.current) return;
      setMatches(data ?? []);
      setMatchError("");
      const peerIds = new Set((data ?? []).map((match) => String(match.peer?.customerId)));
      peerIds.forEach((id) => likedProfilesRef.current.add(id));
      setDiscoverList((current) => current.filter((profile) => !peerIds.has(String(profile.customerId))));
    } catch (err) {
      if (!silent && generation === matchesGenerationRef.current) {
        setMatchError(err?.response?.data?.message ?? "Không tải được danh sách kết nối.");
      }
    } finally {
      if (matchesFetchInFlightRef.current === generation) matchesFetchInFlightRef.current = null;
      if (generation === matchesGenerationRef.current) setLoadingMatches(false);
    }
  }, []);

  const fetchLikes = useCallback(async () => {
    setHistoryLoading(true);
    setHistoryError("");
    try {
      const { data } = await getLikedProfiles();
      setActivities((data ?? []).map((profile) => ({
        id: `like-${profile.customerId}`,
        customerId: profile.customerId,
        name: profile.name ?? "Người dùng",
        avatar: profile.avatar ?? null,
        type: "like",
        relativeTime: formatLikedAt(profile.likedAt),
      })));
    } catch (err) {
      if (err?.response?.status === 404) {
        setActivities([]);
        return;
      }
      setHistoryError(err?.response?.data?.message ?? "Không tải được danh sách đã thích.");
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  const fetchMyReports = useCallback(async () => {
    setReportsLoading(true);
    setReportsError("");
    try {
      const { data } = await getMyCineMeetReports();
      setMyReports(data ?? []);
    } catch (err) {
      setReportsError(err?.response?.data?.message ?? "Không tải được trạng thái báo cáo.");
    } finally {
      setReportsLoading(false);
    }
  }, []);

  useEffect(() => {
    const bootstrap = async () => {
      let enabled = false;

      try {
        const { data } = await getProfile();
        enabled = data?.profileCard?.cineMeetEnabled ?? false;
        setProfileData(data);
        setCineMeetEnabled(enabled);
      } catch (err) {
        setError(err?.response?.data?.message ?? "Không tải được thông tin CineMeet.");
      }

      if (!enabled) {
        setLoadingDiscover(false);
        setLoadingMatches(false);
        return;
      }
      fetchMatches();
      fetchLikes();
      fetchDiscover();
    };
    bootstrap();
  }, [fetchDiscover, fetchLikes, fetchMatches]);

  useEffect(() => {
    if (!profileData || !cineMeetEnabled) return;
    const refreshMatches = () => {
      if (document.visibilityState === "visible") fetchMatches({ silent: true });
    };
    const timer = window.setInterval(refreshMatches, 10000);
    window.addEventListener("focus", refreshMatches);
    document.addEventListener("visibilitychange", refreshMatches);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshMatches);
      document.removeEventListener("visibilitychange", refreshMatches);
    };
  }, [profileData, cineMeetEnabled, fetchMatches]);

  useEffect(() => {
    if (!cineMeetEnabled || discoverStatus.kind !== "ready" || loadingDiscover ||
        discoverExhausted || discoverFetchInFlightRef.current !== null) {
      return;
    }

    if (discoverList.length <= DISCOVER_REFILL_THRESHOLD) {
      const timer = window.setTimeout(() => fetchDiscover({ append: true, silent: true }), 0);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [cineMeetEnabled, discoverList.length, discoverExhausted, fetchDiscover,
    loadingDiscover, discoverStatus.kind]);

  const refreshCineMeetData = () => {
    fetchMatches();
    fetchLikes();
    fetchDiscover();
  };

  const finishCurtainMotion = useCallback(() => {
    window.clearTimeout(curtainTimerRef.current);
    curtainMovingRef.current = false;
    setCurtainMoving(false);
  }, []);

  const startCurtainMotion = useCallback(() => {
    const measuredHeight = stageRef.current?.getBoundingClientRect().height;
    if (measuredHeight) setStageHeight(previous => Math.max(previous || 0, measuredHeight));
    window.clearTimeout(curtainTimerRef.current);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      finishCurtainMotion();
      return;
    }
    curtainMovingRef.current = true;
    setCurtainMoving(true);
    // The transition end event owns completion. This is a fallback for a hidden
    // tab or a transition removed by browser preferences while it is running.
    curtainTimerRef.current = window.setTimeout(finishCurtainMotion, CURTAIN_DURATION_MS + 200);
  }, [finishCurtainMotion]);

  const handleToggleCineMeet = async () => {
    if (savingCineMeet || curtainMovingRef.current || !profileData) {
      return;
    }

    startCurtainMotion();
    const nextEnabled = !cineMeetEnabled;
    const previousEnabled = cineMeetEnabled;
    setSavingCineMeet(true);
    setCineMeetEnabled(nextEnabled);
    setActiveChat(null);
    setPopup(null);

    if (!nextEnabled) {
      discoverGenerationRef.current += 1;
      matchesGenerationRef.current += 1;
      setLoadingDiscover(false);
      setLoadingMatches(false);
    }

    try {
      const { data } = await updateProfile(buildProfilePayload(nextEnabled));
      setProfileData(data);
      if (nextEnabled) {
        refreshCineMeetData();
      } else {
        setDiscoverStatus({ kind: "idle" });
      }
    } catch (err) {
      setCineMeetEnabled(previousEnabled);
      setError(err?.response?.data?.message ?? "Không cập nhật được trạng thái CineMeet.");
      if (previousEnabled) refreshCineMeetData();
    } finally {
      setSavingCineMeet(false);
    }
  };

  const pushActivity = (profile, type) => {
    setActivities((prev) => {
      const activity = {
        id: `${Date.now()}-${Math.random()}`,
        customerId: profile.customerId,
        name: profile.name ?? "Người dùng",
        avatar: profile.avatar ?? null,
        type,
        relativeTime: "Vừa xong",
      };
      return [
        activity,
        ...prev.filter((item) => item.customerId !== profile.customerId),
      ];
    });
  };

  const handleRefreshDiscover = async () => {
    setError("");
    setDiscoverStatus({ kind: "loading" });
    discoverGenerationRef.current += 1;
    setDiscoverExhausted(false);
    setDiscoverList([]);
    await fetchDiscover();
  };

  const handleSwipeLeft = async (profile) => {
    if (!profile || !cineMeetEnabled || swipeInFlightRef.current) return;
    swipeInFlightRef.current = true;
    setSwipePending(true);
    try {
      await swipeLeft(profile.customerId);
      setDiscoverExhausted(false);
      setSwipeDirection("left");
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) await new Promise((resolve) => window.setTimeout(resolve, 180));
      setDiscoverList((prev) => {
        const remainingProfiles = prev.filter((it) => it.customerId !== profile.customerId);
        return remainingProfiles;
      });
    } catch (err) {
      setError(err?.response?.data?.message ?? "Không thể bỏ qua hồ sơ này.");
    } finally {
      swipeInFlightRef.current = false;
      setSwipeDirection("");
      setSwipePending(false);
    }
  };

  const handleSwipeRight = async (profile) => {
    if (!profile || !cineMeetEnabled || swipeInFlightRef.current) return;
    swipeInFlightRef.current = true;
    setSwipePending(true);
    try {
      const { data } = await swipeRight(profile.customerId);
      likedProfilesRef.current.add(String(profile.customerId));
      setSwipeDirection("right");
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) await new Promise((resolve) => window.setTimeout(resolve, 180));
      setDiscoverList((prev) => prev.filter((it) => it.customerId !== profile.customerId));
      pushActivity(profile, "like");
      if (data?.matched) {
        setPopup({
          matchId: data.matchId,
          conversationId: data.conversationId,
          message: data.message ?? "Hai bạn đã kết nối!",
          name: profile.name,
          avatar: profile.avatar,
          favoriteGenres: profile.favoriteGenres ?? [],
          customerId: profile.customerId,
        });
        fetchMatches();
      }
    } catch (err) {
      setError(err?.response?.data?.message ?? "Không thể thích hồ sơ này.");
    } finally {
      swipeInFlightRef.current = false;
      setSwipeDirection("");
      setSwipePending(false);
    }
  };

  const handleBlockMatch = async (matchId) => {
    const peer = matches.find((item) => item.matchId === matchId)?.peer;
    if (!await confirmAction(`Bạn sẽ không nhận thêm tin nhắn từ ${peer?.name || "người này"}. Kết nối hiện tại sẽ dừng lại.`,
      { title: "Chặn người dùng?", confirmText: "Chặn người này", cancelText: "Giữ kết nối" })) return;
    try {
      await blockMatch(matchId);
      matchesGenerationRef.current += 1;
      setMatches((current) => current.filter((item) => item.matchId !== matchId));
      setActiveChat((current) => current?.matchId === matchId ? null : current);
      notify("Đã chặn người dùng và dừng kết nối.", { tone: "success" });
      fetchMatches();
      setDiscoverExhausted(false);
      fetchDiscover();
    } catch (err) {
      notify(err?.response?.data?.message ?? "Không thể chặn kết nối.", { tone: "error" });
    }
  };

  const handleCloseMatch = async (matchId) => {
    const peer = matches.find((item) => item.matchId === matchId)?.peer;
    if (!await confirmAction(`Kết nối với ${peer?.name || "người bạn này"} sẽ kết thúc. Hai bạn sẽ không thể tiếp tục cuộc trò chuyện này.`,
      { title: "Kết thúc kết nối?", confirmText: "Kết thúc kết nối", cancelText: "Tiếp tục kết nối" })) return;
    try {
      await closeMatch(matchId);
      matchesGenerationRef.current += 1;
      setMatches((current) => current.filter((item) => item.matchId !== matchId));
      setActiveChat((current) => current?.matchId === matchId ? null : current);
      notify("Đã kết thúc kết nối.", { tone: "success" });
      fetchMatches();
      setDiscoverExhausted(false);
      fetchDiscover();
    } catch (err) {
      notify(err?.response?.data?.message ?? "Không thể kết thúc kết nối.", { tone: "error" });
    }
  };

  const reportMatch = (match) => setReportTarget({
    type: "USER",
    userId: match.peer?.customerId,
    userName: match.peer?.name,
  });

  const showNotice = (message) => notify(message, { tone: "success" });
  useEffect(() => () => window.clearTimeout(curtainTimerRef.current), []);

  const handleReportSuccess = (message, report) => {
    const hiddenUserId = report?.reportedUserId;
    if (hiddenUserId) {
      setDiscoverList((current) => current.filter((item) => String(item.customerId) !== String(hiddenUserId)));
      setMatches((current) => current.filter((item) => String(item.peer?.customerId) !== String(hiddenUserId)));
      setActivities((current) => current.filter((item) => String(item.customerId) !== String(hiddenUserId)));
      setActiveChat((current) => String(current?.peer?.customerId) === String(hiddenUserId) ? null : current);
    }
    showNotice(message);
    fetchMyReports();
  };

  const openMyReports = () => {
    setReportsOpen(true);
    fetchMyReports();
  };

  return (
    <div data-testid="cinemeet-page" className="min-h-screen bg-[#0d0d0d] text-white">
      <Header />
      <main className="container space-y-5 py-6">
        {error ? (
          <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {error}
          </div>
        ) : null}

        <section className={`cinemeet-toggle-card ${cineMeetEnabled ? "is-enabled" : "is-disabled"}`}>
          <div className="flex min-w-0 items-center gap-4">
            <div className="cinemeet-toggle-icon" aria-hidden="true">
              <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
                <rect x="4.5" y="10.5" width="23" height="17" rx="3" stroke="currentColor" strokeWidth="1.8" />
                <path d="M4.5 16h23M4.5 10.5v-3a2 2 0 0 1 2-2h19a2 2 0 0 1 2 2v3M10.5 5.5l-3 5m10.5-5-3 5m10.5-5-3 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                <path d="M16 24.3c-1.3-1.2-4.6-3.7-4.6-5.7a2.5 2.5 0 0 1 4.6-1.2 2.5 2.5 0 0 1 4.6 1.2c0 2-3.3 4.5-4.6 5.7Z" fill="currentColor" />
              </svg>
            </div>
            <div className="min-w-0">
              <h1 className="text-2xl font-bold text-white">CineMeet</h1>
            </div>
          </div>
          <div className="cinemeet-toggle-actions">
            <button data-testid="cinemeet-my-reports" type="button" className="cinemeet-my-reports-button" onClick={openMyReports}>
              Báo cáo của tôi
              {myReports.some((report) => report.status === "REVIEWING") ? <i /> : null}
            </button>
            <button
              data-testid="cinemeet-toggle"
              type="button"
              onClick={handleToggleCineMeet}
              disabled={savingCineMeet || curtainMoving || !profileData}
              aria-pressed={cineMeetEnabled}
              aria-label={cineMeetEnabled ? "Tắt CineMeet" : "Bật CineMeet"}
              className={`cinemeet-switch ${cineMeetEnabled ? "is-on" : "is-off"}`}
            >
              <span />
            </button>
          </div>
        </section>

        <div ref={stageRef} style={{ "--cm-curtain-duration": `${CURTAIN_DURATION_MS}ms`, ...(stageHeight ? { minHeight: stageHeight, ...(curtainMoving ? { height: stageHeight } : {}) } : {}) }} className={`cinemeet-stage ${cineMeetEnabled ? "curtain-open" : "curtain-closed"}${curtainMoving ? " is-curtain-moving" : ""}`}>
          <CineMeetCurtain open={cineMeetEnabled} onMotionStart={startCurtainMotion} onMotionEnd={finishCurtainMotion} />
          <div className="cinemeet-curtain-message" aria-hidden={cineMeetEnabled}>
              <h2>CineMeet đang tắt</h2>
              <p>Bật công tắc phía trên để kéo rèm mở lại phần khám phá và kết nối.</p>
          </div>

          <section className="cinemeet-layout" inert={!cineMeetEnabled} aria-hidden={!cineMeetEnabled}>
            <DiscoverSection
              profiles={discoverList}
              loading={loadingDiscover}
              swipePending={swipePending}
              swipeDirection={swipeDirection}
              discoverStatus={discoverStatus}
              onRetry={handleRefreshDiscover}
              onSkip={handleSwipeLeft}
              onLike={handleSwipeRight}
            />

            <HistorySection
              activities={activities}
              loading={historyLoading}
              error={historyError}
              onRetry={fetchLikes}
            />

            <MatchSection
              matches={matches}
              loading={loadingMatches}
              error={matchError}
              onRetry={fetchMatches}
              disabled={!cineMeetEnabled}
              onCloseMatch={handleCloseMatch}
              onBlockMatch={handleBlockMatch}
              onOpenChat={setActiveChat}
              onReport={reportMatch}
            />
          </section>
        </div>
      </main>

      {popup ? <MatchPopup popup={popup} profile={profileData} dialogRef={popupRef} onClose={() => setPopup(null)} onChat={() => {
        const matched = matches.find((item) => item.matchId === popup.matchId);
        setActiveChat(matched ?? { matchId: popup.matchId, conversationId: popup.conversationId,
          peer: { name: popup.name, avatar: popup.avatar, customerId: popup.customerId } });
        setPopup(null);
      }} /> : null}

      {activeChat && cineMeetEnabled ? (
        <ChatPanel
          key={activeChat.matchId}
          match={activeChat}
          onClose={() => setActiveChat(null)}
          onReport={setReportTarget}
        />
      ) : null}

      {reportTarget ? (
        <ReportModal
          target={reportTarget}
          onClose={() => setReportTarget(null)}
          onSuccess={handleReportSuccess}
        />
      ) : null}

      {reportsOpen ? (
        <MyReportsModal
          reports={myReports}
          loading={reportsLoading}
          error={reportsError}
          onClose={() => setReportsOpen(false)}
          onRefresh={fetchMyReports}
        />
      ) : null}

      <Footer />
    </div>
  );
}
