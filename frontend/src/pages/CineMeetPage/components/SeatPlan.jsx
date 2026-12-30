import { displayStatus } from "../../../utils/displayLabels.js";
import { useEffect, useState } from "react";
import { areSeatsAdjacent, buildSeatRows, findAdjacentSeatIds, findPairStartSeatIds } from "../../../services/cineMeetSeats";
import { normalizeId, sameId } from "../../../services/cineMeetIds";
import ChatAvatar from "./ChatAvatar";
import ChatIcon from "./ChatIcon";

const formatMoney = (value) => Number(value ?? 0).toLocaleString("vi-VN") + " ₫";
const formatDate = (value) => value ? new Date(value).toLocaleString("vi-VN", {
  hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit",
}) : "";
const statusLabels = { WAITING: "Chọn ghế", PROCESSING: "Đang đặt vé", COMPLETED: "Đã đặt vé", CANCELLED: "Đã hủy", EXPIRED: "Đã hết hạn" };

export default function SeatPlan({ group, seats, currentUserId, busy, loadingSeats, onSelect, onPay, onCancel, onRefresh, onReset }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const active = ["WAITING", "PROCESSING"].includes(group.status) && (!group.expiresAt || new Date(group.expiresAt).getTime() > now);
  const members = (group.members ?? []).map((member) => member.status !== "PAID" && member.seatHoldExpiresAt &&
    new Date(member.seatHoldExpiresAt).getTime() <= now ? { ...member, seatId: null, seatLabel: null } : member);
  const me = members.find((member) => sameId(member.customerId, currentUserId));
  const companion = members.find((member) => !sameId(member.customerId, currentUserId));
  const byId = new Map(seats.map((seat) => [normalizeId(seat.id), seat]));
  const companionSeat = byId.get(normalizeId(companion?.seatId));
  const mine = byId.get(normalizeId(me?.seatId));
  const adjacent = Boolean(me?.seatId && companion?.seatId && areSeatsAdjacent(mine, companionSeat));
  const allowed = companionSeat ? findAdjacentSeatIds(companionSeat, seats, members) : findPairStartSeatIds(seats);
  const canChange = active && !busy && me?.status !== "PAID" && !me?.paymentPending;
  const owners = new Map(members.filter((member) => member.seatId).map((member) => [normalizeId(member.seatId), member]));
  const rows = buildSeatRows(seats);
  const columns = Math.max(0, ...rows.flatMap((row) => row.seats.map((seat) => seat.columnNumber)));
  const remaining = me?.seatHoldExpiresAt ? Math.max(0, Math.floor((new Date(me.seatHoldExpiresAt).getTime() - now) / 1000)) : null;
  const canPay = active && Boolean(me?.seatId) && me?.status !== "PAID" && !busy && (remaining === null || remaining >= 30);
  const hint = me?.paymentPending ? "Vé của bạn đang chờ thanh toán. Bạn có thể tiếp tục giao dịch của mình." :
    adjacent ? `Hai bạn đã ngồi cạnh nhau: ${me.seatLabel} và ${companion.seatLabel}. Mỗi người thanh toán vé của mình.` :
    companion?.seatId ? `${companion.displayName || "Người đi cùng"} đã chọn ${companion.seatLabel}. Bạn cần chọn một ghế liền bên cạnh, cùng hàng và không qua lối đi.` :
    me?.seatId ? `Bạn đã chọn ${me.seatLabel}. Bạn có thể thanh toán vé của mình.` :
    "Một người chọn trước, người còn lại chọn ghế liền bên cạnh. Cả hai cùng thấy lựa chọn tại đây.";
  return <div className="cm-seat-plan">
    <div className="cm-plan-heading"><span className="cm-overline">BUỔI XEM CỦA HAI BẠN</span>
      <h4>Cùng phim. Cạnh nhau.</h4><span className="cm-plan-status">{statusLabels[group.status] ?? displayStatus(group.status)}</span></div>
    <div className="cm-plan-film"><span className="cm-plan-film-icon"><ChatIcon name="ticket" /></span><div>
      <strong>{group.movieTitle}</strong><p>{group.cinemaName} · {group.roomName}</p><span>{formatDate(group.startTime)}</span></div></div>
    <ol className="cm-plan-steps" aria-label="Tiến trình đặt vé"><li className="is-done"><ChatIcon name="check" />Đồng ý</li>
      <li className={adjacent ? "is-done" : "is-current"}><span>2</span>Ghế liền kề</li>
      <li className={group.status === "COMPLETED" ? "is-done" : ""}><span>3</span>Thanh toán</li></ol>
    <div className="cm-pair-summary" aria-live="polite" aria-atomic="true">
      {[me, companion].filter(Boolean).map((member) => <div key={member.customerId}
        className={`cm-member-seat ${sameId(member.customerId, currentUserId) ? "is-mine" : "is-companion"}`}>
        <div className="cm-member-seat-person"><ChatAvatar name={member.displayName || "Bạn"} src={member.avatarUrl} />
          <span>{sameId(member.customerId, currentUserId) ? "Bạn" : member.displayName || "Người đi cùng"}</span></div>
        <strong>{member.seatLabel || "—"}</strong><small>{member.status === "PAID" ? "Đã thanh toán" : member.seatId ? "Đang giữ ghế" : "Chưa chọn ghế"}</small>
      </div>)}
    </div>
    <div className={`cm-pair-notice ${adjacent ? "is-ready" : ""}`} role="status"><ChatIcon name={adjacent ? "check" : "seats"} /><p>{hint}</p></div>
    {active ? <>
      <div className="cm-seat-section-heading"><h5>Chọn ghế trên sơ đồ</h5><button type="button" onClick={onRefresh} disabled={busy || loadingSeats}>Cập nhật</button></div>
      <div className="cinemeet-seat-picker cm-shared-seat-picker" aria-busy={loadingSeats}>
        <div className="cinemeet-screen"><span>MÀN HÌNH</span></div>
        <div className="cm-seat-map-scroll cinemeet-scroll"><div className="cinemeet-seat-map" aria-label="Sơ đồ chọn hai ghế liền nhau">
          {rows.map((row) => <div className="cinemeet-seat-row" key={row.rowLabel}><span className="cinemeet-seat-row-label">{row.rowLabel}</span>
            <div className="cinemeet-seat-row-grid" style={{ gridTemplateColumns: `repeat(${columns}, var(--cm-seat-size, 30px))` }}>
              {row.seats.map((seat) => {
                const isMine = sameId(me?.seatId, seat.id);
                const owner = owners.get(normalizeId(seat.id));
                const isCompanion = owner && !isMine;
                const eligible = allowed.has(normalizeId(seat.id));
                const disabled = !canChange || isCompanion || (!isMine && (!seat.available || !eligible));
                const title = owner ? `${seat.label} · ${isMine ? "Ghế của bạn" : `Ghế của ${owner.displayName}`}` :
                  !seat.available ? `${seat.label} · Đã được giữ hoặc đặt` : !eligible ? `${seat.label} · ${companionSeat ? "Cần chọn ghế liền cạnh người đi cùng" : "Không còn ghế trống liền bên cạnh"}` : `${seat.label} · Chọn ghế này`;
                return <button key={seat.id} type="button" data-testid={`cinemeet-seat-${seat.id}`} title={title} aria-label={title}
                  aria-pressed={isMine} disabled={disabled} onClick={() => onSelect(seat.id)} style={{ gridColumn: seat.columnNumber }}
                  className={["cinemeet-seat", seat.seatType?.toLowerCase(), isMine ? "is-mine" : isCompanion ? "is-companion" :
                    !seat.available ? "is-unavailable" : eligible ? "is-available" : "is-ineligible", companionSeat && eligible ? "is-recommended" : ""].filter(Boolean).join(" ")}>
                  <span>{seat.label}</span></button>;
              })}
            </div></div>)}
          {!rows.length ? <p className="cm-inline-empty">{loadingSeats ? "Đang tải sơ đồ ghế…" : "Chưa tải được sơ đồ ghế. Bấm Cập nhật để thử lại."}</p> : null}
        </div></div>
        <div className="cinemeet-seat-legend"><span><i className="cinemeet-seat-swatch is-available" />Còn trống</span>
          <span><i className="cinemeet-seat-swatch is-mine" />Bạn</span><span><i className="cinemeet-seat-swatch is-companion" />Người đi cùng</span>
          <span><i className="cinemeet-seat-swatch is-unavailable" />Không thể chọn</span></div>
      </div>
      {companionSeat && !adjacent && !allowed.size && !loadingSeats ? <p className="cm-seat-warning">Không còn ghế trống cạnh {companion.seatLabel}. Hai bạn hãy trao đổi để người chọn trước đổi sang cặp ghế khác.</p> : null}
      {members.some((member) => member.seatId) && members.every((member) => member.status !== "PAID") ?
        <button type="button" className="cm-button cm-button-quiet cm-reset-seats" onClick={onReset}
          disabled={busy || group.seatSelectionLocked}>Chọn lại cặp ghế</button> : null}
      <div className="cm-plan-checkout"><div><span>Vé của bạn {me?.seatLabel ? `· ${me.seatLabel}` : ""}</span><strong>{formatMoney(me?.amount)}</strong></div>
        {remaining !== null && me?.seatId && me?.status !== "PAID" ? <span className="cm-hold-time">Giữ ghế {String(Math.floor(remaining / 60)).padStart(2, "0")}:{String(remaining % 60).padStart(2, "0")}</span> : null}
        <button type="button" data-testid="cinemeet-group-pay" className="cm-button cm-button-primary" disabled={!canPay} onClick={onPay}>
          <ChatIcon name={me?.status === "PAID" ? "check" : "ticket"} />{me?.status === "PAID" ? "Bạn đã thanh toán" : me?.paymentPending ? "Tiếp tục thanh toán" : "Thanh toán vé của bạn"}</button>
        <p>{me?.status === "PAID" ? "Chờ người đi cùng hoàn tất thanh toán." : me?.seatId ? "Thanh toán an toàn qua VNPay." : "Chọn ghế của bạn trước khi thanh toán."}</p>
        <button type="button" className="cm-button cm-button-quiet" onClick={onCancel} disabled={busy}>Hủy buổi xem</button>
      </div>
    </> : <p className="cm-inline-empty">{group.status === "COMPLETED" ? "Vé đã sẵn sàng. Hẹn hai bạn ở rạp!" : "Buổi xem đã kết thúc. Hai bạn có thể gửi một lời mời mới."}</p>}
  </div>;
}
