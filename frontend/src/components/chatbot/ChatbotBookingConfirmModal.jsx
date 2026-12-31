import { displaySeatType } from "../../utils/displayLabels.js";
import authStorage from "../../utils/authStorage.js";
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { checkout, getShowtimeSeats } from '../../services/bookingService';
import { getActiveCombos } from '../../services/comboService';
import { getApplicableVouchers } from '../../services/voucherService';
import {
  DEFAULT_POSTER,
  formatDuration,
  getAgeRatingLabel,
  getPosterUrl,
} from '../../utils/movieUtils';
import './ChatbotBookingConfirmModal.css';

export const PENDING_DRAFT_KEY = 'cinemax_pending_booking_draft';

const OBJECT_ID_REGEX = /^[a-f\d]{24}$/i;
const getSeatId = (s) => String(s?.id || s?._id || '').trim();
const getComboId = (c) => String(c?.comboId || c?.id || c?._id || '').trim();
const formatVnd = (amount) => `${Math.round(Number(amount) || 0).toLocaleString('vi-VN')} VNĐ`;

export default function ChatbotBookingConfirmModal({
  draft,
  initialVoucherCode = '',
  onClose,
  onDraftChange,
}) {
  const navigate = useNavigate();
  const bodyRef = useRef(null);

  const requestedTicketCount = Math.max(
    1,
    Math.min(10, Number(draft?.requestedTicketCount) || draft?.seats?.length || 1)
  );
  const needsSeatPick = Boolean(draft?.requiresSeatSelection) || (draft?.seats?.length || 0) === 0;
  const initialStep = !needsSeatPick && (draft?.seats?.length || 0) > 0 ? 'REVIEW' : 'EDIT';

  const extractUnavailableSeatIds = (inv) => {
    const ids = new Set([
      ...(inv?.bookedSeatIds || []).map((x) => String(x || '').trim()).filter(Boolean),
      ...(inv?.heldSeatIds || []).map((x) => String(x || '').trim()).filter(Boolean),
    ]);
    for (const s of inv?.seats || []) {
      const sid = getSeatId(s);
      if (sid && (s.status === 'UNAVAILABLE' || s.isBooked || s.isHeld || s.isAvailable === false)) {
        ids.add(sid);
      }
    }
    return [...ids];
  };

  const normalizeSeatsList = (seats = []) =>
    (seats || [])
      .map((s) => ({
        ...s,
        id: getSeatId(s),
        label: s.label || `${s.rowLabel}${s.columnNumber}`,
      }))
      .filter((s) => Boolean(s.id));

  const [step, setStep] = useState(initialStep);
  const [selectedSeats, setSelectedSeats] = useState(() => normalizeSeatsList(draft?.seats));
  const [isAutoPicked, setIsAutoPicked] = useState(Boolean(draft?.isAutoSelectedSeats));
  const [showSeatPicker, setShowSeatPicker] = useState(needsSeatPick);
  const [seatMapLoading, setSeatMapLoading] = useState(false);
  const [roomSeats, setRoomSeats] = useState(() => normalizeSeatsList(draft?.seatInventory?.seats));
  const [bookedSeatIds, setBookedSeatIds] = useState(() => extractUnavailableSeatIds(draft?.seatInventory));

  const [allCombos, setAllCombos] = useState([]);
  const [showAllCombos, setShowAllCombos] = useState(false);
  const [comboQuantities, setComboQuantities] = useState(() => {
    const map = {};
    for (const c of draft?.combos || []) {
      const cid = getComboId(c);
      if (cid) map[cid] = c.quantity;
    }
    return map;
  });

  const [voucherCode, setVoucherCode] = useState(initialVoucherCode || draft?.voucherCode || '');
  const [applicableVouchers, setApplicableVouchers] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const token = authStorage.getItem('token');
  const user = useMemo(() => {
    try {
      return token ? JSON.parse(authStorage.getItem('user') || 'null') : null;
    } catch {
      return null;
    }
  }, [token]);
  const isLoggedIn = Boolean(token && user?.id);

  // Sync when a brand-new draft arrives (auto-open interactive seat map when seat selection is required)
  useEffect(() => {
    const normalizedSeats = normalizeSeatsList(draft?.seats);
    const requirePick = Boolean(draft?.requiresSeatSelection) || normalizedSeats.length === 0;
    setStep(!requirePick && normalizedSeats.length > 0 ? 'REVIEW' : 'EDIT');
    setSelectedSeats(normalizedSeats);
    setIsAutoPicked(Boolean(draft?.isAutoSelectedSeats));
    const map = {};
    for (const c of draft?.combos || []) {
      const cid = getComboId(c);
      if (cid) map[cid] = c.quantity;
    }
    setComboQuantities(map);
    setVoucherCode(initialVoucherCode || draft?.voucherCode || '');
    setErrorMsg('');
    setShowSeatPicker(requirePick);
    const invSeats = normalizeSeatsList(draft?.seatInventory?.seats);
    setRoomSeats(invSeats);
    setBookedSeatIds(extractUnavailableSeatIds(draft?.seatInventory));
    if (requirePick && invSeats.length === 0 && draft?.showtime?.id) {
      loadSeatMap();
    }
  }, [draft?.draftId]);

  const scrollBodyTop = () => {
    bodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Load active combos catalog once so user can tweak/add combos
  useEffect(() => {
    getActiveCombos()
      .then((list) => setAllCombos(Array.isArray(list) ? list : []))
      .catch(() => {
        // fallback to combos already in draft
      });
  }, []);

  const comboItemsList = useMemo(() => {
    const byId = new Map();
    for (const c of draft?.combos || []) {
      const cid = getComboId(c);
      if (!cid) continue;
      byId.set(cid, {
        id: cid,
        name: c.name,
        price: c.unitPrice,
        imageUrl: c.imageUrl,
        description: '',
      });
    }
    for (const c of allCombos) {
      const cid = getComboId(c);
      if (!cid) continue;
      byId.set(cid, {
        id: cid,
        name: c.name,
        price: c.price,
        imageUrl: c.imageUrl,
        description: c.description || '',
      });
    }
    return [...byId.values()];
  }, [allCombos, draft?.combos]);

  const ticketSubtotal = useMemo(() => {
    const basePrice = Number(draft?.showtime?.basePrice) || 0;
    const count = selectedSeats.length > 0 ? selectedSeats.length : requestedTicketCount;
    return count * basePrice;
  }, [selectedSeats.length, requestedTicketCount, draft?.showtime?.basePrice]);

  const comboSubtotal = useMemo(() => {
    let sum = 0;
    for (const c of comboItemsList) {
      const qty = Number(comboQuantities[c.id]) || 0;
      if (qty > 0) sum += qty * (Number(c.price) || 0);
    }
    return sum;
  }, [comboItemsList, comboQuantities]);

  const estimatedTotal = ticketSubtotal + comboSubtotal;

  // Fetch voucher suggestions when subtotal/ticket count changes
  useEffect(() => {
    if (selectedSeats.length === 0) {
      setApplicableVouchers([]);
      return;
    }
    getApplicableVouchers(estimatedTotal, selectedSeats.length)
      .then((res) => setApplicableVouchers(Array.isArray(res.data) ? res.data : []))
      .catch(() => setApplicableVouchers([]));
  }, [estimatedTotal, selectedSeats.length]);

  const loadSeatMap = async () => {
    const stId = String(draft?.showtime?.id || draft?.showtime?._id || '').trim();
    if (!stId) return;
    setSeatMapLoading(true);
    try {
      const res = await getShowtimeSeats(stId);
      const rawSeats = res.seats || res.allSeats || [];
      setRoomSeats(normalizeSeatsList(rawSeats));
      const nowMs = Date.now();
      const unavailable = new Set((res.bookedSeatIds || []).map((x) => String(x || '').trim()).filter(Boolean));
      for (const h of res.seatHolds || []) {
        const hid = String(h?.seatId || '').trim();
        const notExpired = !h?.expiresAt || new Date(h.expiresAt).getTime() > nowMs;
        if (hid && notExpired) unavailable.add(hid);
      }
      setBookedSeatIds([...unavailable]);
    } catch {
      setErrorMsg('Không thể tải sơ đồ ghế. Vui lòng thử lại.');
    } finally {
      setSeatMapLoading(false);
    }
  };

  const handleToggleSeatPicker = async () => {
    const next = !showSeatPicker;
    setShowSeatPicker(next);
    if (next && roomSeats.length === 0) {
      await loadSeatMap();
    }
  };

  const handleToggleSeat = (seat) => {
    const seatId = getSeatId(seat);
    if (!seatId || bookedSeatIds.includes(seatId)) return;
    setIsAutoPicked(false);
    const label = seat.label || `${seat.rowLabel}${seat.columnNumber}`;
    const alreadySelected = selectedSeats.some((s) => getSeatId(s) === seatId);
    if (alreadySelected) {
      setErrorMsg('');
      setSelectedSeats((prev) => prev.filter((s) => getSeatId(s) !== seatId));
      return;
    }
    if (selectedSeats.length >= requestedTicketCount) {
      setErrorMsg(
        `Bạn chỉ được chọn tối đa ${requestedTicketCount} ghế theo số vé đã yêu cầu. Hãy bỏ chọn 1 ghế nếu muốn đổi vị trí khác nhé.`
      );
      return;
    }
    setErrorMsg('');
    setSelectedSeats((prev) => [
      ...prev,
      {
        id: seatId,
        rowLabel: seat.rowLabel,
        columnNumber: seat.columnNumber,
        label,
        seatType: seat.seatType,
      },
    ]);
  };

  const handleComboDelta = (comboId, delta) => {
    setErrorMsg('');
    setComboQuantities((prev) => {
      const next = (prev[comboId] || 0) + delta;
      if (next < 0 || next > 10) return prev;
      return { ...prev, [comboId]: next };
    });
  };

  const buildUpdatedDraft = () => {
    const updatedCombos = comboItemsList
      .filter((c) => (comboQuantities[c.id] || 0) > 0)
      .map((c) => ({
        comboId: c.id,
        name: c.name,
        imageUrl: c.imageUrl || null,
        unitPrice: c.price,
        quantity: comboQuantities[c.id],
        totalPrice: comboQuantities[c.id] * c.price,
      }));

    return {
      ...draft,
      seats: selectedSeats,
      requestedTicketCount,
      requiresSeatSelection: selectedSeats.length !== requestedTicketCount,
      isAutoSelectedSeats: isAutoPicked,
      combos: updatedCombos,
      voucherCode: voucherCode.trim() || null,
      pricing: {
        ...draft.pricing,
        ticketSubtotal,
        comboSubtotal,
        subtotal: estimatedTotal,
        estimatedTotal,
      },
    };
  };

  const savePendingDraftForAuth = () => {
    const updated = buildUpdatedDraft();
    sessionStorage.setItem(
      PENDING_DRAFT_KEY,
      JSON.stringify({
        draft: updated,
        voucherCode: voucherCode.trim(),
        savedAt: Date.now(),
      })
    );
    if (onDraftChange) onDraftChange(updated);
  };

  const handleGoAuth = (path) => {
    if (selectedSeats.length !== requestedTicketCount) {
      setShowSeatPicker(true);
      setErrorMsg(
        selectedSeats.length === 0
          ? `Vui lòng chọn đúng ${requestedTicketCount} ghế ngồi trên sơ đồ trước khi tiếp tục.`
          : `Vui lòng chọn đúng ${requestedTicketCount} ghế theo số vé đã yêu cầu (hiện đang chọn ${selectedSeats.length} ghế).`
      );
      return;
    }
    savePendingDraftForAuth();
    onClose();
    navigate(`${path}?from=chatbot`);
  };

  const handleProceedToReview = () => {
    if (selectedSeats.length !== requestedTicketCount) {
      setShowSeatPicker(true);
      setErrorMsg(
        selectedSeats.length === 0
          ? `Vui lòng chọn đúng ${requestedTicketCount} ghế ngồi trên sơ đồ trước khi kiểm tra đơn vé.`
          : selectedSeats.length < requestedTicketCount
            ? `Bạn đã yêu cầu ${requestedTicketCount} vé — hiện mới chọn ${selectedSeats.length} ghế. Vui lòng chọn thêm ${requestedTicketCount - selectedSeats.length} ghế nữa nhé.`
            : `Bạn đã yêu cầu ${requestedTicketCount} vé — hiện đang chọn ${selectedSeats.length} ghế. Vui lòng bỏ bớt ${selectedSeats.length - requestedTicketCount} ghế nhé.`
      );
      return;
    }
    setErrorMsg('');
    setStep('REVIEW');
    scrollBodyTop();
  };

  const handleConfirmCheckout = async () => {
    if (selectedSeats.length !== requestedTicketCount) {
      setStep('EDIT');
      setShowSeatPicker(true);
      setErrorMsg(
        `Vui lòng chọn đúng ${requestedTicketCount} ghế ngồi theo số vé đã yêu cầu trước khi thanh toán (hiện đang chọn ${selectedSeats.length} ghế).`
      );
      return;
    }

    if (!isLoggedIn) {
      savePendingDraftForAuth();
      setErrorMsg('Vui lòng đăng ký hoặc đăng nhập để xác nhận và thanh toán qua VNPay.');
      return;
    }

    const showtimeId = String(
      draft?.showtime?.id || draft?.showtime?._id || draft?.checkoutPayload?.showtimeId || ''
    ).trim();
    if (!OBJECT_ID_REGEX.test(showtimeId)) {
      setErrorMsg('Mã suất chiếu không hợp lệ, vui lòng chọn lại suất chiếu.');
      return;
    }

    const seatIds = [
      ...new Set(selectedSeats.map(getSeatId).filter((id) => OBJECT_ID_REGEX.test(id))),
    ];
    if (seatIds.length !== selectedSeats.length || seatIds.length === 0) {
      setStep('EDIT');
      setShowSeatPicker(true);
      setErrorMsg('Dữ liệu ghế đã cũ, sơ đồ ghế đã được làm mới. Vui lòng chọn lại ghế nhé!');
      await loadSeatMap();
      return;
    }

    const combosPayload = Object.entries(comboQuantities)
      .filter(([cid, qty]) => OBJECT_ID_REGEX.test(cid) && Number(qty) > 0)
      .map(([comboId, quantity]) => ({ comboId, quantity: Number(quantity) }));

    setSubmitting(true);
    setErrorMsg('');
    try {
      const payload = {
        customerId: user?.id || user?._id || undefined,
        customerEmail: user?.email || undefined,
        showtimeId,
        seatIds,
        voucherCode: voucherCode.trim() ? voucherCode.trim() : null,
        combos: combosPayload,
      };

      const res = await checkout(payload);
      if (res?.paymentUrl) {
        sessionStorage.removeItem(PENDING_DRAFT_KEY);
        window.location.href = res.paymentUrl;
      } else {
        setErrorMsg('Không nhận được đường dẫn thanh toán VNPay. Vui lòng thử lại.');
      }
    } catch (err) {
      const status = err.response?.status;
      const msg = err.response?.data?.message || 'Có lỗi xảy ra khi khởi tạo thanh toán VNPay.';
      if (status === 409) {
        setStep('EDIT');
        setErrorMsg(`${msg} Sơ đồ ghế đã được làm mới, vui lòng chọn ghế trống khác rồi kiểm tra lại đơn nhé.`);
        setShowSeatPicker(true);
        await loadSeatMap();
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const seatRows = useMemo(() => {
    const map = {};
    for (const s of roomSeats) {
      if (!map[s.rowLabel]) map[s.rowLabel] = [];
      map[s.rowLabel].push(s);
    }
    return Object.keys(map)
      .sort()
      .map((row) => ({
        row,
        seats: map[row].sort((a, b) => a.columnNumber - b.columnNumber),
      }));
  }, [roomSeats]);

  const visibleCombos = showAllCombos
    ? comboItemsList
    : comboItemsList.filter((c) => (comboQuantities[c.id] || 0) > 0);

  const selectedCombosList = comboItemsList
    .filter((c) => (comboQuantities[c.id] || 0) > 0)
    .map((c) => ({ ...c, quantity: comboQuantities[c.id], total: comboQuantities[c.id] * (Number(c.price) || 0) }));

  if (!draft) return null;

  return (
    <div className="cb-modal-backdrop" onClick={onClose}>
      <div className="cb-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="cb-modal-header">
          <div>
            <span className="cb-modal-badge">
              {step === 'REVIEW' ? 'BƯỚC 2 / 2 • XÁC NHẬN ĐƠN VÉ' : 'BƯỚC 1 / 2 • CHỌN GHẾ & DỊCH VỤ'}
            </span>
            <h3>
              {step === 'REVIEW'
                ? 'Kiểm tra lại thông tin trước khi thanh toán VNPay'
                : "Chọn ghế ngồi, đồ ăn kèm & ưu đãi"}
            </h3>
          </div>
          <button type="button" className="cb-modal-close" onClick={onClose} aria-label="Đóng">
            ✕
          </button>
        </div>

        <div className="cb-modal-body" ref={bodyRef}>
          {/* 2-Step Indicator */}
          <div className="cb-stepper" aria-label="Tiến trình đặt vé">
            <button
              type="button"
              className={`cb-step-item ${step === 'EDIT' ? 'active' : 'done'}`}
              onClick={() => {
                setErrorMsg('');
                setStep('EDIT');
                scrollBodyTop();
              }}
            >
              <span className="cb-step-num">{step === 'REVIEW' ? '✓' : '1'}</span>
              <span>Chọn ghế &amp; dịch vụ</span>
            </button>
            <div className={`cb-step-divider ${step === 'REVIEW' ? 'done' : ''}`} />
            <div className={`cb-step-item ${step === 'REVIEW' ? 'active' : ''}`}>
              <span className="cb-step-num">2</span>
              <span>Kiểm tra &amp; thanh toán</span>
            </div>
          </div>

          {errorMsg && <div className="cb-modal-alert error">{errorMsg}</div>}

          {step === 'EDIT' ? (
            <>
              {/* Movie & Showtime info */}
              <div className="cb-confirm-hero">
                <img
                  src={getPosterUrl(draft.movie?.posterUrl)}
                  alt={draft.movie?.title}
                  className="cb-confirm-poster"
                  onError={(e) => {
                    e.currentTarget.src = DEFAULT_POSTER;
                  }}
                />
                <div className="cb-confirm-meta">
                  <h4>{draft.movie?.title}</h4>
                  <p>
                    <span>{getAgeRatingLabel(draft.movie?.ageRating)}</span>
                    <span>•</span>
                    <span>{formatDuration(draft.movie?.duration)}</span>
                  </p>
                  <div className="cb-confirm-grid">
                    <div>
                      <label>Rạp chiếu</label>
                      <strong>{draft.cinema?.name}</strong>
                      {draft.cinema?.address && <small>{draft.cinema.address}</small>}
                    </div>
                    <div>
                      <label>Phòng &amp; Suất chiếu</label>
                      <strong>
                        {draft.showtime?.time}
                        {draft.showtime?.endTimeStr ? ` – ${draft.showtime.endTimeStr}` : ''} •{' '}
                        {draft.showtime?.displayDate}
                      </strong>
                      <small>{draft.room?.name}</small>
                    </div>
                  </div>
                </div>
              </div>

              {/* Seats Section */}
              <div className="cb-confirm-section">
                <div className="cb-section-head">
                  <h5>
                    Ghế ngồi (Đã chọn {selectedSeats.length} / {requestedTicketCount} vé)
                    {selectedSeats.length === requestedTicketCount && selectedSeats.length > 0 && (
                      <span className="cb-seat-badge-done">Đã chọn đủ {requestedTicketCount} ghế</span>
                    )}
                  </h5>
                  <div className="cb-seat-head-actions">
                    {showSeatPicker && (
                      <button
                        type="button"
                        className="cb-link-btn"
                        onClick={loadSeatMap}
                        disabled={seatMapLoading}
                      >
                        Làm mới sơ đồ
                      </button>
                    )}
                    <button
                      type="button"
                      className="cb-link-btn"
                      onClick={handleToggleSeatPicker}
                    >
                      {showSeatPicker ? 'Ẩn sơ đồ ghế' : 'Chọn / đổi vị trí ghế'}
                    </button>
                  </div>
                </div>

                {selectedSeats.length === 0 ? (
                  <div className="cb-seat-prompt">
                    Vui lòng chọn đúng {requestedTicketCount} ghế trống trên sơ đồ bên dưới để tiếp tục.
                  </div>
                ) : selectedSeats.length < requestedTicketCount ? (
                  <div className="cb-seat-prompt info">
                    Bạn đã yêu cầu {requestedTicketCount} vé — hiện đang chọn {selectedSeats.length} ghế. Vui lòng chọn thêm {requestedTicketCount - selectedSeats.length} ghế nữa.
                  </div>
                ) : selectedSeats.length > requestedTicketCount ? (
                  <div className="cb-seat-prompt info">
                    Bạn đã yêu cầu {requestedTicketCount} vé — hiện đang chọn {selectedSeats.length} ghế. Vui lòng bỏ bớt {selectedSeats.length - requestedTicketCount} ghế.
                  </div>
                ) : null}

                <div className="cb-seat-chips">
                  {selectedSeats.length > 0 ? (
                    selectedSeats.map((s) => (
                      <span key={s.id} className="cb-seat-chip">
                        {s.label} ({displaySeatType(s.seatType)})
                      </span>
                    ))
                  ) : (
                    <span className="cb-muted">Chưa chọn ghế nào</span>
                  )}
                  <span className="cb-price-inline">
                    Đơn giá: {formatVnd(draft.showtime?.basePrice)} / vé
                  </span>
                </div>

                {showSeatPicker && (
                  <div className="cb-mini-seatmap">
                    <div className="cb-mini-screen">MÀN HÌNH</div>
                    {seatMapLoading ? (
                      <p className="cb-muted text-center">Đang tải sơ đồ ghế...</p>
                    ) : (
                      <div className="cb-mini-grid">
                        {seatRows.map(({ row, seats }) => (
                          <div key={row} className="cb-mini-row">
                            <span className="cb-mini-label">{row}</span>
                            {seats.map((seat) => {
                              const booked =
                                bookedSeatIds.includes(seat.id) || seat.status === 'UNAVAILABLE';
                              const selected = selectedSeats.some((s) => s.id === seat.id);
                              const cls = `cb-mini-seat ${booked ? 'booked' : selected ? 'selected' : seat.seatType?.toLowerCase() || 'standard'}`;
                              return (
                                <button
                                  key={seat.id}
                                  type="button"
                                  className={cls}
                                  disabled={booked}
                                  onClick={() => handleToggleSeat(seat)}
                                  title={`Ghế ${seat.rowLabel}${seat.columnNumber}`}
                                >
                                  {seat.columnNumber}
                                </button>
                              );
                            })}
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="cb-mini-legend">
                      <span><i className="dot selected" /> Đang chọn</span>
                      <span><i className="dot standard" /> Ghế thường</span>
                      <span><i className="dot vip" /> Cao cấp</span>
                      <span><i className="dot couple" /> Ghế đôi</span>
                      <span><i className="dot booked" /> Đã bán / Đang giữ</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Combos Section */}
              <div className="cb-confirm-section">
                <div className="cb-section-head">
                  <h5>Đồ ăn kèm bắp nước</h5>
                  {comboItemsList.length > 0 && (
                    <button
                      type="button"
                      className="cb-link-btn"
                      onClick={() => setShowAllCombos((v) => !v)}
                    >
                      {showAllCombos ? 'Thu gọn' : "+ Thêm / đổi đồ ăn kèm"}
                    </button>
                  )}
                </div>

                {visibleCombos.length === 0 ? (
                  <p className="cb-muted">Chưa chọn đồ ăn kèm bắp nước nào.</p>
                ) : (
                  <div className="cb-combo-list">
                    {visibleCombos.map((c) => {
                      const qty = comboQuantities[c.id] || 0;
                      return (
                        <div key={c.id} className="cb-combo-row">
                          <div className="cb-combo-meta">
                            <strong>{c.name}</strong>
                            <span>{formatVnd(c.price)}</span>
                          </div>
                          <div className="cb-qty-control">
                            <button type="button" onClick={() => handleComboDelta(c.id, -1)}>
                              -
                            </button>
                            <span>{qty}</span>
                            <button type="button" onClick={() => handleComboDelta(c.id, 1)}>
                              +
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Voucher Section */}
              <div className="cb-confirm-section">
                <h5>Mã ưu đãi (Mã giảm giá)</h5>
                <input
                  type="text"
                  className="cb-voucher-input"
                  value={voucherCode}
                  onChange={(e) => setVoucherCode(e.target.value)}
                  placeholder="Nhập mã mã giảm giá (nếu có)"
                />
                {applicableVouchers.length > 0 && (
                  <div className="cb-voucher-list">
                    {applicableVouchers.map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        className={`cb-voucher-chip ${voucherCode.trim().toUpperCase() === v.code?.toUpperCase() ? 'active' : ''}`}
                        onClick={() => setVoucherCode(v.code)}
                      >
                        <strong>{v.code}</strong> — {v.decoratorDescription || v.description}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Live Price Summary */}
              <div className="cb-price-summary">
                <div>
                  <span>
                    Tiền vé ({selectedSeats.length > 0 ? `${selectedSeats.length} ghế đã chọn` : `tạm tính ${requestedTicketCount} vé`})
                  </span>
                  <span>{formatVnd(ticketSubtotal)}</span>
                </div>
                <div>
                  <span>Đồ ăn kèm bắp nước</span>
                  <span>{formatVnd(comboSubtotal)}</span>
                </div>
                <div className="cb-total-row">
                  <span>Tổng tạm tính</span>
                  <strong>{formatVnd(estimatedTotal)}</strong>
                </div>
              </div>
            </>
          ) : (
            /* STEP 2: DEDICATED REVIEW-BEFORE-PAYMENT FORM */
            <>
              <div className="cb-review-banner">
                Vui lòng rà soát kỹ phim, rạp, suất chiếu và vị trí ghế bên dưới trước khi chuyển sang cổng thanh toán VNPay.
              </div>

              <div className="cb-review-card">
                <div className="cb-review-movie">
                  <img
                    src={getPosterUrl(draft.movie?.posterUrl)}
                    alt={draft.movie?.title}
                    className="cb-confirm-poster"
                    onError={(e) => {
                      e.currentTarget.src = DEFAULT_POSTER;
                    }}
                  />
                  <div className="cb-confirm-meta">
                    <span className="cb-review-label">Phim đã chọn</span>
                    <h4>{draft.movie?.title}</h4>
                    <p>
                      <span>{getAgeRatingLabel(draft.movie?.ageRating)}</span>
                      <span>•</span>
                      <span>{formatDuration(draft.movie?.duration)}</span>
                    </p>
                  </div>
                </div>

                <div className="cb-review-rows">
                  <div className="cb-review-row">
                    <span>Rạp &amp; phòng chiếu</span>
                    <div>
                      <strong>{draft.cinema?.name}</strong>
                      <small>{draft.room?.name}{draft.cinema?.address ? ` • ${draft.cinema.address}` : ''}</small>
                    </div>
                  </div>
                  <div className="cb-review-row">
                    <span>Ngày &amp; giờ chiếu</span>
                    <div>
                      <strong>
                        {draft.showtime?.time}
                        {draft.showtime?.endTimeStr ? ` – ${draft.showtime.endTimeStr}` : ''} •{' '}
                        {draft.showtime?.displayDate}
                      </strong>
                    </div>
                  </div>
                  <div className="cb-review-row">
                    <span>Ghế ngồi ({selectedSeats.length} vé)</span>
                    <div className="cb-review-seats">
                      {selectedSeats.map((s) => (
                        <span key={s.id} className="cb-seat-chip">
                          {s.label} ({displaySeatType(s.seatType)})
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="cb-review-row">
                    <span>Đồ ăn kèm bắp nước</span>
                    <div>
                      {selectedCombosList.length === 0 ? (
                        <span className="cb-muted">Không chọn đồ ăn kèm</span>
                      ) : (
                        <ul className="cb-review-combo-list">
                          {selectedCombosList.map((c) => (
                            <li key={c.id}>
                              {c.quantity} × {c.name} — <strong>{formatVnd(c.total)}</strong>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                  <div className="cb-review-row">
                    <span>Mã ưu đãi (Mã giảm giá)</span>
                    <div>
                      {voucherCode.trim() ? (
                        <strong className="cb-gold-text">{voucherCode.trim().toUpperCase()}</strong>
                      ) : (
                        <span className="cb-muted">Không áp dụng</span>
                      )}
                    </div>
                  </div>
                  {isLoggedIn && (
                    <div className="cb-review-row">
                      <span>Khách hàng đặt vé</span>
                      <div>
                        <strong>{user?.fullName || 'Khách hàng'}</strong>
                        {user?.email && <small>{user.email}</small>}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="cb-price-summary">
                <div>
                  <span>
                    Tiền vé ({selectedSeats.length} ghế × {formatVnd(draft.showtime?.basePrice)})
                  </span>
                  <span>{formatVnd(ticketSubtotal)}</span>
                </div>
                <div>
                  <span>Đồ ăn kèm bắp nước</span>
                  <span>{formatVnd(comboSubtotal)}</span>
                </div>
                <div className="cb-total-row">
                  <span>Tổng cộng tạm tính</span>
                  <strong>{formatVnd(estimatedTotal)}</strong>
                </div>
                <small className="cb-muted">
                  Thanh toán qua cổng VNPay (đơn chờ thanh toán giữ hiệu lực 15 phút).
                  {voucherCode.trim()
                    ? ` Ưu đãi từ mã ${voucherCode.trim().toUpperCase()} sẽ được áp dụng chính xác khi chuyển sang VNPay.`
                    : ''}
                </small>
              </div>

              {!isLoggedIn && (
                <div className="cb-guest-notice">
                  <strong>Bạn chưa đăng nhập tài khoản.</strong> Hệ thống sẽ giữ tạm đơn vé này trong 15 phút để bạn tự đăng ký hoặc đăng nhập rồi quay lại xác nhận thanh toán VNPay ngay!
                </div>
              )}
            </>
          )}
        </div>

        <div className="cb-modal-footer">
          {step === 'EDIT' ? (
            <>
              <button type="button" className="cb-btn-ghost" onClick={onClose}>
                Quay lại trò chuyện
              </button>
              <button
                type="button"
                className="cb-btn-vnpay"
                onClick={handleProceedToReview}
                disabled={selectedSeats.length !== requestedTicketCount}
              >
                Tiếp tục kiểm tra đơn vé →
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="cb-btn-ghost"
                onClick={() => {
                  setErrorMsg('');
                  setStep('EDIT');
                  scrollBodyTop();
                }}
                disabled={submitting}
              >
                ← Quay lại chỉnh sửa
              </button>

              {isLoggedIn ? (
                <button
                  type="button"
                  className="cb-btn-vnpay"
                  onClick={handleConfirmCheckout}
                  disabled={submitting || selectedSeats.length !== requestedTicketCount}
                >
                  {submitting ? 'Đang kết nối VNPay...' : 'Xác nhận & Thanh toán qua VNPay'}
                </button>
              ) : (
                <div className="cb-guest-actions">
                  <button
                    type="button"
                    className="cb-btn-primary"
                    onClick={() => handleGoAuth('/register')}
                    disabled={selectedSeats.length !== requestedTicketCount}
                  >
                    Tự đăng ký tài khoản
                  </button>
                  <button
                    type="button"
                    className="cb-btn-vnpay"
                    onClick={() => handleGoAuth('/login')}
                    disabled={selectedSeats.length !== requestedTicketCount}
                  >
                    Đăng nhập &amp; Thanh toán
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
