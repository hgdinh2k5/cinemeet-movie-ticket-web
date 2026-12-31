import { displayStatus } from "../../../utils/displayLabels.js";
import { confirmAction } from "../../../utils/feedback.js";
import authStorage from "../../../utils/authStorage.js";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  acceptMovieInvitation,
  cancelCineMeetGroup,
  cancelMovieInvitation,
  createMovieInvitation,
  getCineMeetShowtimes,
  getCineMeetGroupForMatch,
  getMatchInvitations,
  getMatchMessages,
  rejectMovieInvitation,
  selectGroupSeat,
  resetGroupSeats,
  sendMatchMessage,
  getGroupVNPayUrl,
  getGroupSeats,
} from "../../../services/cinemeetService";
import { cineMeetRealtime } from "../../../services/cineMeetRealtime";
import { sameId } from "../../../services/cineMeetIds";
import ChatAvatar from "./ChatAvatar";
import ChatIcon from "./ChatIcon";
import InvitationPicker from "./InvitationPicker";
import SeatPlan from "./SeatPlan";
import useDialogFocus from "../../../hooks/useDialogFocus";

const invitationLabels = {
  PROPOSED: "Đang chờ phản hồi",
  ACCEPTED: "Đã chấp nhận",
  REJECTED: "Đã từ chối",
  CANCELLED: "Đã hủy",
};

const formatDateTime = (value) =>
  value
    ? new Date(value).toLocaleString("vi-VN", {
        hour: "2-digit",
        minute: "2-digit",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      })
    : "";

export default function ChatPanel({ match, onClose, onReport }) {
  const [messages, setMessages] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [group, setGroup] = useState(null);
  const [groupSeats, setGroupSeats] = useState([]);
  const [loadingSeats, setLoadingSeats] = useState(false);
  const [loadingShowtimes, setLoadingShowtimes] = useState(false);
  const [activePane, setActivePane] = useState("chat");
  const [showtimes, setShowtimes] = useState([]);
  const [selectedShowtimeId, setSelectedShowtimeId] = useState("");
  const [showInvitationForm, setShowInvitationForm] = useState(false);
  const [content, setContent] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const actionInFlight = useRef(false);
  const dialogRef = useDialogFocus(true, () => { if (!busy) onClose(); });
  const [error, setError] = useState("");
  const [hasMoreMessages, setHasMoreMessages] = useState(true);
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const scrollRef = useRef(null);
  const scrollAnchorRef = useRef(null);
  const seatLoadRequestRef = useRef(0);
  const groupLoadRequestRef = useRef(0);
  const nearBottomRef = useRef(true);
  const messageInputRef = useRef(null);
  const currentUser = JSON.parse(authStorage.getItem("user") || "{}");

  useEffect(() => {
    const previousFocus = document.activeElement;
    messageInputRef.current?.focus();
    return () => {
      previousFocus?.focus?.();
    };
  }, [match.matchId]);

  const loadMessages = useCallback(async () => {
    const { data } = await getMatchMessages(match.matchId);
    setMessages((previous) => {
      const merged = new Map(previous.map((message) => [message.id, message]));
      (data ?? []).forEach((message) => merged.set(message.id, message));
      return [...merged.values()].sort((a, b) => new Date(a.sentAt) - new Date(b.sentAt));
    });
    if (!data || data.length < 50) {
      setHasMoreMessages(false);
    } else {
      setHasMoreMessages(true);
    }
  }, [match.matchId]);

  const loadInvitations = useCallback(async () => {
    const { data } = await getMatchInvitations(match.matchId);
    setInvitations(data ?? []);
  }, [match.matchId]);

  const applyGroup = useCallback((data) => setGroup((previous) => {
    if (data && sameId(previous?.id, data.id)) {
      if ((data.seatSelectionVersion ?? 0) < (previous.seatSelectionVersion ?? 0)) return previous;
      if (["COMPLETED", "CANCELLED", "EXPIRED"].includes(previous.status) &&
          ["WAITING", "PROCESSING"].includes(data.status)) return previous;
    }
    return data ?? null;
  }), []);

  const loadGroupSeats = useCallback(async (groupId) => {
    if (!groupId) return;
    const request = ++seatLoadRequestRef.current;
    setLoadingSeats(true);
    try {
      const { data } = await getGroupSeats(groupId);
      if (request === seatLoadRequestRef.current) setGroupSeats(data?.availableSeats ?? []);
    } catch {
      if (request === seatLoadRequestRef.current) setError("Không thể tải sơ đồ ghế. Vui lòng thử lại.");
    } finally { if (request === seatLoadRequestRef.current) setLoadingSeats(false); }
  }, []);

  const loadGroup = useCallback(async () => {
    const request = ++groupLoadRequestRef.current;
    const { data } = await getCineMeetGroupForMatch(match.matchId);
    if (request !== groupLoadRequestRef.current) return;
    applyGroup(data);
    if (data?.id) {
      await loadGroupSeats(data.id);
    }
  }, [match.matchId, loadGroupSeats, applyGroup]);

  const loadConversation = useCallback(async () => {
    await Promise.all([loadMessages(), loadInvitations(), loadGroup()]);
  }, [loadMessages, loadInvitations, loadGroup]);

  const loadOlderMessages = async () => {
    if (messages.length === 0 || busy) return;
    setBusy(true);
    setError("");
    try {
      const firstMessageId = messages[0].id;
      const { data } = await getMatchMessages(match.matchId, firstMessageId);
      if (data && data.length > 0) {
        const area = scrollRef.current;
        if (area) scrollAnchorRef.current = { height: area.scrollHeight, top: area.scrollTop };
        setMessages((prev) => [...data, ...prev]);
        if (data.length < 50) {
          setHasMoreMessages(false);
        }
      } else {
        setHasMoreMessages(false);
      }
    } catch (err) {
      setError(err?.response?.data?.message ?? "Không tải được tin nhắn cũ.");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    let active = true;
    const bootstrap = async () => {
      try {
        await loadConversation();
      } catch (err) {
        if (active) setError(err?.response?.data?.message ?? "Không tải được cuộc trò chuyện.");
      } finally {
        if (active) setLoading(false);
      }
    };
    bootstrap();

    const unsubscribe = cineMeetRealtime.subscribe(
      `/topic/cinemeet/matches/${match.matchId}`,
      (event) => {
        if (event?.type === "MATCH_MESSAGE_CREATED" && event.payload) {
          setMessages((previous) =>
            previous.some((message) => message.id === event.payload.id)
              ? previous
              : [...previous, event.payload],
          );
          return;
        }
        if (event?.type?.startsWith("INVITATION_") || event?.type?.startsWith("MOVIE_DATE_")) {
          loadInvitations().catch(() => {});
          return;
        }
        if (event?.type === "GROUP_CREATED") {
          loadGroup().catch(() => {});
          return;
        }
      },
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [loadConversation, loadInvitations, loadGroup, match.matchId]);

  useEffect(() => cineMeetRealtime.onConnectionChange((connected) => {
    setRealtimeConnected(connected);
    if (connected) loadConversation().catch(() => {});
  }), [loadConversation]);

  useEffect(() => {
    if (realtimeConnected) return undefined;
    const timer = window.setInterval(() => loadConversation().catch(() => {}), 15000);
    return () => window.clearInterval(timer);
  }, [realtimeConnected, loadConversation]);

  useEffect(() => {
    if (!group?.id) return;
    const unsubscribe = cineMeetRealtime.subscribe(
      `/topic/cinemeet/groups/${group.id}`,
      (event) => {
        if (event?.type === "GROUP_UPDATED" && event.payload) {
          groupLoadRequestRef.current += 1;
          applyGroup(event.payload);
          loadGroupSeats(event.payload.id);
        }
      }
    );
    return () => unsubscribe();
  }, [group?.id, loadGroupSeats, applyGroup]);

  useEffect(() => {
    if (!group?.id || !["WAITING", "PROCESSING"].includes(group.status)) return;
    const refresh = () => {
      if (document.visibilityState === "visible") loadGroup().catch(() => {});
    };
    const timer = window.setInterval(refresh, 10000);
    window.addEventListener("focus", refresh);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, [group?.id, group?.status, loadGroup]);

  useLayoutEffect(() => {
    const area = scrollRef.current;
    if (!area) return;
    if (scrollAnchorRef.current) {
      area.scrollTop = scrollAnchorRef.current.top + area.scrollHeight - scrollAnchorRef.current.height;
      scrollAnchorRef.current = null;
    } else if (nearBottomRef.current) {
      area.scrollTop = area.scrollHeight;
    }
  }, [messages, invitations]);

  const runAction = async (action) => {
    if (actionInFlight.current) return;
    actionInFlight.current = true;
    setBusy(true);
    setError("");
    try {
      await action();
      await loadConversation();
    } catch (err) {
      setError(err?.response?.data?.message ?? "Không thể thực hiện thao tác.");
    } finally {
      actionInFlight.current = false;
      setBusy(false);
    }
  };

  const runGroupAction = async (action) => {
    if (actionInFlight.current) return;
    actionInFlight.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await action();
      if (!result?.data) return;
      const { data } = result;
      applyGroup(data);
      if (data?.id) {
        await loadGroupSeats(data.id);
      }
    } catch (err) {
      setError(err?.response?.data?.message ?? "Không thể thực hiện thao tác.");
      if (err?.response?.status === 409 && group?.id) await loadGroup().catch(() => {});
    } finally {
      actionInFlight.current = false;
      setBusy(false);
    }
  };

  const openInvitationForm = async () => {
    setError("");
    setSelectedShowtimeId("");
    setShowtimes([]);
    setShowInvitationForm(true);
    setActivePane("plan");
    setLoadingShowtimes(true);
    try {
      const { data } = await getCineMeetShowtimes();
      const upcoming = (data ?? []).filter((item) => new Date(item.startTime) > new Date());
      setShowtimes(upcoming);
    } catch (err) {
      setError(err?.response?.data?.message ?? "Không tải được danh sách suất chiếu.");
    } finally { setLoadingShowtimes(false); }
  };

  const handleCreateInvitation = () =>
    runAction(async () => {
      if (!selectedShowtimeId) throw new Error("Vui lòng chọn suất chiếu");
      const selectedShowtime = showtimes.find(st => sameId(st.id, selectedShowtimeId));
      await createMovieInvitation(match.matchId, selectedShowtimeId, selectedShowtime?.movieId);
      setShowInvitationForm(false);
    });

  const handleSubmit = async (event) => {
    event.preventDefault();
    const text = content.trim();
    if (!text || busy || actionInFlight.current) return;
    actionInFlight.current = true;
    setBusy(true);
    setError("");
    try {
      const { data } = await sendMatchMessage(match.matchId, text);
      setMessages((previous) =>
        previous.some((message) => message.id === data.id) ? previous : [...previous, data],
      );
      setContent("");
      nearBottomRef.current = true;
      messageInputRef.current?.focus();
    } catch (err) {
      setError(err?.response?.data?.message ?? "Không gửi được tin nhắn.");
    } finally {
      actionInFlight.current = false;
      setBusy(false);
    }
  };

  const pendingInvitation = invitations.find((item) => item.status === "PROPOSED");
  const canInvite = !pendingInvitation && (!group || ["CANCELLED", "EXPIRED", "COMPLETED"].includes(group.status));
  const hasPlan = showInvitationForm || Boolean(group);
  const peerName = match.peer?.name || "Người bạn xem phim";
  const timeline = [
    ...messages.map((data) => ({ type: "message", id: data.id, occurredAt: data.sentAt, data })),
    ...invitations.map((data) => ({ type: "invitation", id: data.id, occurredAt: data.proposedAt, data })),
  ].sort((a, b) => (new Date(a.occurredAt).getTime() || 0) - (new Date(b.occurredAt).getTime() || 0));
  const reportPeer = () => onReport?.({ type: "USER", userId: match.peer?.customerId, userName: peerName });
  const refreshPlan = () => loadGroup().catch(() => setError("Không thể cập nhật buổi xem. Vui lòng thử lại."));

  return <div className="cinemeet-chat-backdrop cm-chat-backdrop" onMouseDown={(event) => {
    if (event.target === event.currentTarget && !busy) onClose();
  }}>
    <section ref={dialogRef} data-testid="cinemeet-chat-panel" role="dialog" aria-modal="true"
      aria-label={`Cuộc trò chuyện với ${peerName}`} className="cinemeet-chat-dialog cm-chat">
      <header className="cm-chat-header">
        <div className="cm-chat-identity"><ChatAvatar name={peerName} src={match.peer?.avatar} />
          <div><span className="cm-overline">CINEMEET · KẾT NỐI CỦA BẠN</span><h3>{peerName}</h3>
            <p role="status"><i className={realtimeConnected ? "is-connected" : ""} />{realtimeConnected ? "Đã kết nối trò chuyện" : "Đang đồng bộ tin nhắn"}</p></div>
        </div>
        <div className="cm-chat-header-actions">
          {canInvite ? <button data-testid="cinemeet-invitation-open" type="button" className="cm-button cm-button-primary" aria-label="Rủ đi xem phim"
            disabled={loadingShowtimes || busy} onClick={openInvitationForm}><ChatIcon name="ticket" /><span>Rủ đi xem phim</span></button> :
            group ? <button type="button" className="cm-button cm-button-secondary" aria-label="Buổi xem của hai bạn" onClick={() => setActivePane("plan")}><ChatIcon name="seats" /><span>Buổi xem của hai bạn</span></button> : null}
          <button type="button" className="cm-icon-button cm-header-report" onClick={reportPeer} title="Báo cáo hồ sơ" aria-label="Báo cáo hồ sơ"><ChatIcon name="flag" /></button>
          <button type="button" className="cm-icon-button" disabled={busy} onClick={onClose} aria-label="Đóng cuộc trò chuyện"><ChatIcon name="close" /></button>
        </div>
      </header>
      {error ? <div className="cm-chat-error" role="alert"><p>{error}</p><button type="button" className="cm-icon-button" aria-label="Đóng thông báo lỗi" onClick={() => setError("")}><ChatIcon name="close" /></button></div> : null}
      {hasPlan ? <nav className="cm-chat-mobile-tabs" aria-label="Nội dung cuộc trò chuyện">
        <button type="button" className={activePane === "chat" ? "is-active" : ""} onClick={() => setActivePane("chat")}><ChatIcon name="message" />Trò chuyện</button>
        <button type="button" className={activePane === "plan" ? "is-active" : ""} onClick={() => setActivePane("plan")}><ChatIcon name="ticket" />{showInvitationForm ? "Gửi lời mời" : "Buổi xem"}</button>
      </nav> : null}
      <div className={`cm-chat-workspace ${hasPlan ? "has-plan" : ""}`} data-pane={activePane}>
        <div className="cm-chat-conversation">
          <div ref={scrollRef} className="cm-chat-timeline cinemeet-scroll" onScroll={(event) => {
            const area = event.currentTarget;
            nearBottomRef.current = area.scrollHeight - area.scrollTop - area.clientHeight < 80;
          }}>
            <div className="cm-conversation-intro"><span className="cm-intro-icon"><ChatIcon name="message" /></span>
              <strong>Một cuộc trò chuyện, một buổi xem mới.</strong><p>Hai bạn đã kết nối. Bắt đầu bằng một bộ phim yêu thích nhé.</p></div>
            {hasMoreMessages && !loading ? <button type="button" onClick={loadOlderMessages} disabled={busy} className="cm-load-older">Xem tin nhắn trước đó</button> : null}
            {loading ? <p className="cm-inline-empty" role="status">Đang tải cuộc trò chuyện…</p> : null}
            {!loading && !timeline.length ? <div className="cm-chat-starters">{["Chào bạn, bạn thích thể loại phim nào?", "Dạo này có phim nào bạn muốn xem không?"].map((text) =>
              <button type="button" key={text} onClick={() => { setContent(text); messageInputRef.current?.focus(); }}>{text}</button>)}</div> : null}
            {timeline.map((item, index) => {
              const day = new Date(item.occurredAt).toLocaleDateString("vi-VN");
              const previousDay = index ? new Date(timeline[index - 1].occurredAt).toLocaleDateString("vi-VN") : null;
              const message = item.type === "message" ? item.data : null;
              const mine = message && sameId(message.senderId, currentUser.id);
              return <div className="cm-timeline-entry" key={`${item.type}-${item.id}`}>
                {day !== previousDay ? <div className="cm-day-divider"><span>{day}</span></div> : null}
                {message ? <div className={`cm-message-row ${mine ? "is-mine" : "is-peer"}`}>
                  {!mine ? <ChatAvatar name={message.senderName || peerName} src={match.peer?.avatar} className="cm-message-avatar" /> : null}
                  <div className="cm-message-bubble"><p>{message.content}</p><time title={formatDateTime(message.sentAt)}>
                    {new Date(message.sentAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}{mine ? <ChatIcon name="check" /> : null}</time></div>
                  {!mine ? <button type="button" className="cm-message-report cm-icon-button" data-testid={`cinemeet-report-message-${message.id}`}
                    title="Báo cáo tin nhắn" aria-label="Báo cáo tin nhắn" onClick={() => onReport?.({ type: "MESSAGE", messageId: message.id,
                      messageContent: message.content, userId: message.senderId, userName: message.senderName })}><ChatIcon name="flag" /></button> : null}
                </div> : <InvitationCard invitation={item.data} currentUserId={currentUser.id} busy={busy}
                  onAccept={() => runAction(async () => { await acceptMovieInvitation(match.matchId, item.data.id); setActivePane("plan"); })}
                  onReject={() => runAction(() => rejectMovieInvitation(match.matchId, item.data.id))}
                  onCancel={() => runAction(() => cancelMovieInvitation(match.matchId, item.data.id))} />}
              </div>;
            })}
          </div>
          <form onSubmit={handleSubmit} className="cm-chat-composer"><div className="cm-composer-input">
            <textarea ref={messageInputRef} data-testid="cinemeet-message-input" rows={1} aria-label="Tin nhắn" value={content}
              onChange={(event) => setContent(event.target.value)} maxLength={1000} placeholder={`Nhắn cho ${peerName}…`}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault(); event.currentTarget.form?.requestSubmit();
                }
              }} />
            <button data-testid="cinemeet-message-send" type="submit" className="cm-send-button" disabled={!content.trim() || busy} aria-label="Gửi tin nhắn"><ChatIcon name="send" /></button>
          </div><p>Enter để gửi <span>·</span> Shift + Enter để xuống dòng</p></form>
        </div>
        {hasPlan ? <aside className="cm-chat-plan cinemeet-scroll" aria-label="Cùng lên lịch xem phim">
          {showInvitationForm ? <InvitationPicker showtimes={showtimes} selectedId={selectedShowtimeId} onSelect={setSelectedShowtimeId}
            onSubmit={handleCreateInvitation} onCancel={() => { setShowInvitationForm(false); setActivePane("chat"); }} busy={busy} loading={loadingShowtimes} /> :
            group ? <SeatPlan group={group} seats={groupSeats} currentUserId={currentUser.id} busy={busy} loadingSeats={loadingSeats}
              onSelect={(seatId) => runGroupAction(() => selectGroupSeat(group.id, seatId))}
              onReset={async () => { if (await confirmAction("Bỏ lựa chọn ghế của cả hai để chọn một cặp ghế khác?")) runGroupAction(() => resetGroupSeats(group.id)); }}
              onPay={() => runGroupAction(async () => {
                const { data } = await getGroupVNPayUrl(group.id);
                if (!data?.url) throw new Error("Không tạo được liên kết thanh toán.");
                window.location.assign(data.url);
              })} onCancel={async () => { if (await confirmAction("Hủy buổi xem này của hai bạn?")) runGroupAction(() => cancelCineMeetGroup(group.id)); }}
              onRefresh={refreshPlan} /> : null}
        </aside> : null}
      </div>
    </section>
  </div>;
}

function InvitationCard({ invitation, currentUserId, busy, onAccept, onReject, onCancel }) {
  const mine = sameId(invitation.proposerId, currentUserId);
  return <article className="cm-invitation-card"><span className="cm-overline"><ChatIcon name="ticket" />{mine ? "BẠN ĐÃ GỬI LỜI MỜI" : "MỘT LỜI HẸN DÀNH CHO BẠN"}</span>
    <div className="cm-invitation-film"><div><h4>{invitation.movieTitle}</h4><p>{invitation.cinemaName} · {invitation.roomName}</p>
      <time>{formatDateTime(invitation.startTime)}</time></div>
      {typeof invitation.moviePosterUrl === "string" && invitation.moviePosterUrl ? <img src={invitation.moviePosterUrl} alt="" /> : null}</div>
    <span className={`cm-invitation-status is-${invitation.status?.toLowerCase()}`}>{invitationLabels[invitation.status] ?? displayStatus(invitation.status)}</span>
    {invitation.status === "PROPOSED" ? <div className="cm-invitation-actions">{mine ?
      <button data-testid="cinemeet-invitation-cancel" type="button" className="cm-button cm-button-secondary" disabled={busy} onClick={onCancel}>Hủy lời mời</button> : <>
        <button data-testid="cinemeet-invitation-accept" type="button" className="cm-button cm-button-primary" disabled={busy} onClick={onAccept}><ChatIcon name="check" />Đồng ý cùng xem</button>
        <button data-testid="cinemeet-invitation-reject" type="button" className="cm-button cm-button-secondary" disabled={busy} onClick={onReject}>Để dịp khác</button>
      </>}</div> : null}
  </article>;
}
