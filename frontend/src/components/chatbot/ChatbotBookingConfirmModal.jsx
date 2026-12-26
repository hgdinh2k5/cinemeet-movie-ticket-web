import { useEffect, useMemo, useState } from 'react';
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

const formatVnd = (amount) => `${Math.round(Number(amount) || 0).toLocaleString('vi-VN')} VNĐ`;

export default function ChatbotBookingConfirmModal({
  draft,
  initialVoucherCode = '',
  onClose,
  onDraftChange,
}) {
  const navigate = useNavigate();

  const [selectedSeats, setSelectedSeats] = useState(draft?.seats || []);
  const [isAutoPicked, setIsAutoPicked] = useState(Boolean(draft?.isAutoSelectedSeats));
  const [showSeatPicker, setShowSeatPicker] = useState(false);
  const [seatMapLoading, setSeatMapLoading] = useState(false);
  const [roomSeats, setRoomSeats] = useState([]);
  const [bookedSeatIds, setBookedSeatIds] = useState([]);

  const [allCombos, setAllCombos] = useState([]);
  const [showAllCombos, setShowAllCombos] = useState(false);
  const [comboQuantities, setComboQuantities] = useState(() => {
    const map = {};
    for (const c of draft?.combos || []) {
      map[c.comboId] = c.quantity;
    }
    return map;
  });

  const [voucherCode, setVoucherCode] = useState(initialVoucherCode || draft?.voucherCode || '');
  const [applicableVouchers, setApplicableVouchers] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const token = localStorage.getItem('token');
  const user = useMemo(() => {
    try {
      return token ? JSON.parse(localStorage.getItem('user') || 'null') : null;
    } catch {
      return null;
    }
  }, [token]);
  const isLoggedIn = Boolean(token && user?.id);

  // Sync when a brand-new draft arrives
  useEffect(() => {
    setSelectedSeats(draft?.seats || []);
    setIsAutoPicked(Boolean(draft?.isAutoSelectedSeats));
    const map = {};
    for (const c of draft?.combos || []) {
      map[c.comboId] = c.quantity;
    }
    setComboQuantities(map);
    setVoucherCode(initialVoucherCode || draft?.voucherCode || '');
    setErrorMsg('');
    setShowSeatPicker(false);
  }, [draft?.draftId]);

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
      byId.set(c.comboId, {
        id: c.comboId,
        name: c.name,
        price: c.unitPrice,
        imageUrl: c.imageUrl,
        description: '',
      });
    }
    for (const c of allCombos) {
      byId.set(c.id, {
        id: c.id,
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
    return selectedSeats.length * basePrice;
  }, [selectedSeats, draft?.showtime?.basePrice]);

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
    if (!draft?.showtime?.id) return;
    setSeatMapLoading(true);
    try {
      const res = await getShowtimeSeats(draft.showtime.id);
      setRoomSeats(res.seats || res.allSeats || []);
      setBookedSeatIds(res.bookedSeatIds || []);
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
    if (bookedSeatIds.includes(seat.id)) return;
    setIsAutoPicked(false);
    setErrorMsg('');
    const label = `${seat.rowLabel}${seat.columnNumber}`;
    setSelectedSeats((prev) => {
      const exists = prev.some((s) => s.id === seat.id);
      if (exists) return prev.filter((s) => s.id !== seat.id);
      if (prev.length >= 10) return prev;
      return [
        ...prev,
        {
          id: seat.id,
          rowLabel: seat.rowLabel,
          columnNumber: seat.columnNumber,
          label,
          seatType: seat.seatType,
        },
      ];
    });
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
    savePendingDraftForAuth();
    onClose();
    navigate(`${path}?from=chatbot`);
  };

  const handleConfirmCheckout = async () => {
    if (selectedSeats.length === 0) {
      setErrorMsg('Vui lòng chọn ít nhất 1 ghế ngồi trước khi thanh toán.');
      return;
    }

    if (!isLoggedIn) {
      savePendingDraftForAuth();
      setErrorMsg('Vui lòng đăng ký hoặc đăng nhập để xác nhận và thanh toán qua VNPay.');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    try {
      const combosPayload = Object.entries(comboQuantities)
        .filter(([, qty]) => qty > 0)
        .map(([comboId, quantity]) => ({ comboId, quantity }));

      const payload = {
        customerId: user.id,
        showtimeId: draft.showtime.id,
        seatIds: selectedSeats.map((s) => s.id),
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
        setErrorMsg(`${msg} Sơ đồ ghế đã được làm mới, vui lòng chọn ghế trống khác rồi bấm thanh toán lại.`);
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

  if (!draft) return null;

  return (
    <div className="cb-modal-backdrop" onClick={onClose}>
      <div className="cb-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="cb-modal-header">
          <div>
            <span className="cb-modal-badge">PHIẾU XÁC NHẬN ĐẶT VÉ</span>
            <h3>Kiểm tra thông tin &amp; thanh toán VNPay</h3>
          </div>
          <button type="button" className="cb-modal-close" onClick={onClose} aria-label="Đóng">
            ✕
          </button>
        </div>

        <div className="cb-modal-body">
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

          {errorMsg && <div className="cb-modal-alert error">{errorMsg}</div>}

          {/* Seats Section */}
          <div className="cb-confirm-section">
            <div className="cb-section-head">
              <h5>
                Ghế ngồi ({selectedSeats.length} vé)
                {isAutoPicked && (
                  <span className="cb-auto-tag">Gợi ý vị trí đẹp</span>
                )}
              </h5>
              <button
                type="button"
                className="cb-link-btn"
                onClick={handleToggleSeatPicker}
              >
                {showSeatPicker ? 'Ẩn sơ đồ ghế' : 'Đổi vị trí ghế'}
              </button>
            </div>

            <div className="cb-seat-chips">
              {selectedSeats.length > 0 ? (
                selectedSeats.map((s) => (
                  <span key={s.id} className="cb-seat-chip">
                    {s.label} ({s.seatType})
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
                          const booked = bookedSeatIds.includes(seat.id);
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
                  <span><i className="dot standard" /> Trống</span>
                  <span><i className="dot booked" /> Đã bán</span>
                </div>
              </div>
            )}
          </div>

          {/* Combos Section */}
          <div className="cb-confirm-section">
            <div className="cb-section-head">
              <h5>Combo bắp nước</h5>
              {comboItemsList.length > 0 && (
                <button
                  type="button"
                  className="cb-link-btn"
                  onClick={() => setShowAllCombos((v) => !v)}
                >
                  {showAllCombos ? 'Thu gọn' : '+ Thêm / đổi combo'}
                </button>
              )}
            </div>

            {visibleCombos.length === 0 ? (
              <p className="cb-muted">Chưa chọn combo bắp nước nào.</p>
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
            <h5>Mã ưu đãi (Voucher)</h5>
            <input
              type="text"
              className="cb-voucher-input"
              value={voucherCode}
              onChange={(e) => setVoucherCode(e.target.value)}
              placeholder="Nhập mã voucher (nếu có)"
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

          {/* Price Summary */}
          <div className="cb-price-summary">
            <div>
              <span>Tiền vé ({selectedSeats.length} ghế)</span>
              <span>{formatVnd(ticketSubtotal)}</span>
            </div>
            <div>
              <span>Combo bắp nước</span>
              <span>{formatVnd(comboSubtotal)}</span>
            </div>
            <div className="cb-total-row">
              <span>Tổng tạm tính</span>
              <strong>{formatVnd(estimatedTotal)}</strong>
            </div>
            {voucherCode.trim() && (
              <small className="cb-muted">
                Ưu đãi từ mã {voucherCode.trim().toUpperCase()} sẽ được hệ thống áp dụng chính xác khi chuyển sang cổng VNPay.
              </small>
            )}
          </div>

          {!isLoggedIn && (
            <div className="cb-guest-notice">
              <strong>Bạn chưa đăng nhập tài khoản.</strong> Hệ thống sẽ giữ tạm phiếu đặt vé này trong 15 phút để bạn tự đăng ký hoặc đăng nhập rồi quay lại thanh toán VNPay ngay!
            </div>
          )}
        </div>

        <div className="cb-modal-footer">
          <button type="button" className="cb-btn-ghost" onClick={onClose}>
            Quay lại trò chuyện
          </button>

          {isLoggedIn ? (
            <button
              type="button"
              className="cb-btn-vnpay"
              onClick={handleConfirmCheckout}
              disabled={submitting || selectedSeats.length === 0}
            >
              {submitting ? 'Đang kết nối VNPay...' : 'Xác nhận & Thanh toán qua VNPay'}
            </button>
          ) : (
            <div className="cb-guest-actions">
              <button
                type="button"
                className="cb-btn-primary"
                onClick={() => handleGoAuth('/register')}
              >
                Tự đăng ký tài khoản
              </button>
              <button
                type="button"
                className="cb-btn-vnpay"
                onClick={() => handleGoAuth('/login')}
              >
                Đăng nhập &amp; Thanh toán
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
