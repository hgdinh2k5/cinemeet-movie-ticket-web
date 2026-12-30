import { useCallback, useEffect, useMemo, useState } from "react";
import Header from "../../components/layout/Header";
import Footer from "../../components/layout/Footer";
import {
  checkinPosTicket,
  createPosWalkInBooking,
  deliverPosFnbOrder,
  getPosBranchShowtimes,
  getPosFnbOrders,
} from "../../services/posService";
import { getShowtimeSeats } from "../../services/bookingService";
import { getActiveCombos } from "../../services/comboService";
import { getApiErrorMessage } from "../../utils/apiError";
import { calculateSeatsTotal, getSeatPrice } from "../../utils/seatPricing";
import "./StaffPosPage.css";

const TABS = [
  { key: "CHECKIN", label: " Check-in Vé" },
  { key: "FNB", label: " Giao Bắp Nước" },
  { key: "WALKIN", label: " Đặt Vé Tại Quầy" },
];

export default function StaffPosPage() {
  const [activeTab, setActiveTab] = useState("CHECKIN");
  const [toast, setToast] = useState(null);

  // Tab 1: Check-in
  const [checkinCode, setCheckinCode] = useState("");
  const [checkinLoading, setCheckinLoading] = useState(false);
  const [checkinResult, setCheckinResult] = useState(null);

  // Tab 2: F&B
  const [fnbOrders, setFnbOrders] = useState([]);
  const [fnbLoading, setFnbLoading] = useState(false);

  // Tab 3: Walk-in Booking
  const [showtimes, setShowtimes] = useState([]);
  const [selectedMovieId, setSelectedMovieId] = useState("");
  const [selectedShowtime, setSelectedShowtime] = useState(null);
  const [seats, setSeats] = useState([]);
  const [bookedSeatIds, setBookedSeatIds] = useState([]);
  const [selectedSeats, setSelectedSeats] = useState([]);
  const [combos, setCombos] = useState([]);
  const [selectedCombos, setSelectedCombos] = useState({});
  const [paymentMethod, setPaymentMethod] = useState("CASH");
  const [customerName, setCustomerName] = useState("");
  const [walkInLoading, setWalkInLoading] = useState(false);
  const [walkInResult, setWalkInResult] = useState(null);

  const showToast = useCallback((message, type = "success") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  }, []);

  const fetchFnbOrders = useCallback(async () => {
    try {
      setFnbLoading(true);
      const res = await getPosFnbOrders();
      setFnbOrders(res.data || []);
    } catch (err) {
      showToast(getApiErrorMessage(err, "Không thể tải danh sách đơn bắp nước"), "error");
    } finally {
      setFnbLoading(false);
    }
  }, [showToast]);

  const fetchWalkInLookups = useCallback(async () => {
    try {
      const [stRes, comboData] = await Promise.all([
        getPosBranchShowtimes(),
        getActiveCombos(),
      ]);
      const stList = stRes.data || [];
      setShowtimes(stList);
      if (stList.length > 0 && !selectedMovieId) {
        setSelectedMovieId(stList[0].movieId);
      }
      setCombos(Array.isArray(comboData) ? comboData : comboData?.data || []);
    } catch (err) {
      showToast(getApiErrorMessage(err, "Không thể tải suất chiếu tại quầy"), "error");
    }
  }, [selectedMovieId, showToast]);

  useEffect(() => {
    if (activeTab === "FNB") fetchFnbOrders();
    if (activeTab === "WALKIN") fetchWalkInLookups();
  }, [activeTab, fetchFnbOrders, fetchWalkInLookups]);

  // Tab 1 handler
  const handleCheckin = async (e) => {
    e.preventDefault();
    if (!checkinCode.trim()) return;
    setCheckinLoading(true);
    setCheckinResult(null);
    try {
      const res = await checkinPosTicket(checkinCode.trim());
      setCheckinResult(res.data);
      setCheckinCode("");
      showToast("Check-in vé thành công!");
    } catch (err) {
      showToast(getApiErrorMessage(err, "Check-in thất bại"), "error");
    } finally {
      setCheckinLoading(false);
    }
  };

  // Tab 2 handler
  const handleDeliverFnb = async (bookingId) => {
    try {
      await deliverPosFnbOrder(bookingId);
      showToast("Đã xác nhận giao bắp nước!");
      fetchFnbOrders();
    } catch (err) {
      showToast(getApiErrorMessage(err, "Không thể xác nhận giao bắp nước"), "error");
    }
  };

  // Tab 3 helpers
  const movieOptions = useMemo(() => {
    const map = new Map();
    for (const st of showtimes) {
      if (st.movieId && !map.has(st.movieId)) {
        map.set(st.movieId, st.movieTitle);
      }
    }
    return Array.from(map.entries()).map(([id, title]) => ({ id, title }));
  }, [showtimes]);

  const filteredShowtimes = useMemo(
    () => showtimes.filter((st) => !selectedMovieId || st.movieId === selectedMovieId),
    [showtimes, selectedMovieId]
  );

  const handleSelectShowtime = async (st) => {
    setSelectedShowtime(st);
    setSelectedSeats([]);
    setWalkInResult(null);
    try {
      const data = await getShowtimeSeats(st.id);
      setSeats(data.seats || []);
      setBookedSeatIds(data.bookedSeatIds || []);
    } catch (err) {
      showToast(getApiErrorMessage(err, "Không thể tải sơ đồ ghế"), "error");
    }
  };

  const toggleSeat = (seat) => {
    if (bookedSeatIds.includes(seat.id)) return;
    setSelectedSeats((prev) =>
      prev.some((s) => s.id === seat.id)
        ? prev.filter((s) => s.id !== seat.id)
        : [...prev, seat]
    );
  };

  const updateComboQty = (comboId, delta) => {
    setSelectedCombos((prev) => {
      const nextQty = Math.max(0, (prev[comboId] || 0) + delta);
      return { ...prev, [comboId]: nextQty };
    });
  };

  const totalAmount = useMemo(() => {
    const ticketSum = selectedShowtime
      ? calculateSeatsTotal(selectedShowtime, selectedSeats)
      : 0;
    const comboSum = combos.reduce(
      (sum, c) => sum + (selectedCombos[c.id] || 0) * (c.price || 0),
      0
    );
    return ticketSum + comboSum;
  }, [selectedShowtime, selectedSeats, combos, selectedCombos]);

  const handleWalkInSubmit = async () => {
    if (!selectedShowtime || selectedSeats.length === 0) return;
    setWalkInLoading(true);
    try {
      const comboList = Object.entries(selectedCombos)
        .filter(([, qty]) => qty > 0)
        .map(([comboId, quantity]) => ({ comboId, quantity }));

      const res = await createPosWalkInBooking({
        showtimeId: selectedShowtime.id,
        seatIds: selectedSeats.map((s) => s.id),
        combos: comboList,
        paymentMethod,
        customerName,
      });

      if (res.data?.paymentUrl) {
        window.location.href = res.data.paymentUrl;
        return;
      }

      setWalkInResult(res.data);
      setSelectedSeats([]);
      setSelectedCombos({});
      showToast("Xuất vé tại quầy thành công!");
      const refreshed = await getShowtimeSeats(selectedShowtime.id);
      setBookedSeatIds(refreshed.bookedSeatIds || []);
    } catch (err) {
      showToast(getApiErrorMessage(err, "Đặt vé tại quầy thất bại"), "error");
    } finally {
      setWalkInLoading(false);
    }
  };

  return (
    <div className="pos-page-shell">
      <Header />
      <main className="pos-workspace">
        {toast && <div className={`pos-toast ${toast.type}`}>{toast.message}</div>}

        <div className="pos-header">
          <h1>Quầy bán vé tại rạp</h1>
          <div className="pos-tabs">
            {TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                className={`pos-tab-btn ${activeTab === tab.key ? "active" : ""}`}
                onClick={() => setActiveTab(tab.key)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {activeTab === "CHECKIN" && (
          <section className="pos-card">
            <h2>Check-in Vé Khách Hàng</h2>
            <form className="pos-checkin-form" onSubmit={handleCheckin}>
              <input
                type="text"
                placeholder="Nhập mã đặt vé…"
                value={checkinCode}
                onChange={(e) => setCheckinCode(e.target.value)}
                required
              />
              <button type="submit" disabled={checkinLoading}>
                {checkinLoading ? "Đang kiểm tra..." : "Xác nhận Check-in"}
              </button>
            </form>

            {checkinResult && (
              <div className="pos-result-box">
                <p><strong>Mã đơn:</strong> {checkinResult.bookingId}</p>
                <p><strong>Phim:</strong> {checkinResult.movieTitle}</p>
                <p><strong>Rạp / Phòng:</strong> {checkinResult.cinemaName} - {checkinResult.roomName}</p>
                <p><strong>Ghế:</strong> {checkinResult.seats?.join(", ")}</p>
                <p><strong>Trạng thái vé:</strong> {checkinResult.ticketStatus}</p>
              </div>
            )}
          </section>
        )}

        {activeTab === "FNB" && (
          <section className="pos-card">
            <div className="pos-card-head">
              <h2>Đơn Bắp Nước Tại Chi Nhánh</h2>
              <button type="button" onClick={fetchFnbOrders}>Làm mới</button>
            </div>
            {fnbLoading ? (
              <p>Đang tải...</p>
            ) : fnbOrders.length === 0 ? (
              <p>Chưa có đơn bắp nước nào tại chi nhánh.</p>
            ) : (
              <div className="pos-fnb-list">
                {fnbOrders.map((order) => (
                  <div key={order.bookingId} className="pos-fnb-item">
                    <div>
                      <strong>#{order.bookingId}</strong> — {order.customerName}
                      <p>{order.movieTitle} ({order.roomName})</p>
                      <ul>
                        {order.combos.map((c) => (
                          <li key={c.id}>{c.name} × {c.quantity}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <span className={`pos-badge ${order.fnbStatus?.toLowerCase()}`}>
                        {order.fnbStatus === "DELIVERED" ? "Đã giao" : "Chờ giao"}
                      </span>
                      {order.fnbStatus !== "DELIVERED" && (
                        <button
                          type="button"
                          className="pos-deliver-btn"
                          onClick={() => handleDeliverFnb(order.bookingId)}
                        >
                          Xác nhận đã giao
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {activeTab === "WALKIN" && (
          <section className="pos-walkin-grid">
            <div className="pos-card">
              <h2>1. Chọn Phim &amp; Suất Chiếu</h2>
              <select
                className="pos-select"
                value={selectedMovieId}
                onChange={(e) => {
                  setSelectedMovieId(e.target.value);
                  setSelectedShowtime(null);
                  setSeats([]);
                  setSelectedSeats([]);
                }}
              >
                {movieOptions.map((m) => (
                  <option key={m.id} value={m.id}>{m.title}</option>
                ))}
              </select>

              <div className="pos-showtime-list">
                {filteredShowtimes.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    className={`pos-showtime-btn ${selectedShowtime?.id === st.id ? "active" : ""}`}
                    onClick={() => handleSelectShowtime(st)}
                  >
                    <strong>
                      {new Date(st.startTime).toLocaleTimeString("vi-VN", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </strong>
                    <small>{st.roomName} · {(st.basePrice || 0).toLocaleString("vi-VN")}đ</small>
                  </button>
                ))}
              </div>

              {selectedShowtime && (
                <>
                  <h3>2. Chọn Ghế ({selectedSeats.length} ghế)</h3>
                  <div className="pos-seat-grid">
                    {seats.map((seat) => {
                      const booked = bookedSeatIds.includes(seat.id);
                      const selected = selectedSeats.some((s) => s.id === seat.id);
                      const seatPrice = getSeatPrice(selectedShowtime, seat);
                      return (
                        <button
                          key={seat.id}
                          type="button"
                          disabled={booked}
                          title={`${seat.rowLabel}${seat.columnNumber} (${seat.seatType || "STANDARD"}) · ${seatPrice.toLocaleString("vi-VN")}đ`}
                          className={`pos-seat-btn ${booked ? "booked" : ""} ${selected ? "selected" : ""}`}
                          onClick={() => toggleSeat(seat)}
                        >
                          {seat.rowLabel}{seat.columnNumber}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>

            <div className="pos-card">
              <h2>3. Bắp Nước &amp; Thanh Toán</h2>
              <div className="pos-combo-list">
                {combos.map((combo) => (
                  <div key={combo.id} className="pos-combo-row">
                    <div>
                      <strong>{combo.name}</strong>
                      <small>{(combo.price || 0).toLocaleString("vi-VN")} đ</small>
                    </div>
                    <div className="pos-qty-ctrl">
                      <button type="button" onClick={() => updateComboQty(combo.id, -1)}>-</button>
                      <span>{selectedCombos[combo.id] || 0}</span>
                      <button type="button" onClick={() => updateComboQty(combo.id, 1)}>+</button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="pos-checkout-box">
                <input
                  type="text"
                  placeholder="Tên khách hàng (tùy chọn)"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                />
                <div className="pos-payment-methods">
                  <label>
                    <input
                      type="radio"
                      name="posPay"
                      checked={paymentMethod === "CASH"}
                      onChange={() => setPaymentMethod("CASH")}
                    />
                    Tiền mặt (Xác nhận ngay)
                  </label>
                  <label>
                    <input
                      type="radio"
                      name="posPay"
                      checked={paymentMethod === "VNPAY"}
                      onChange={() => setPaymentMethod("VNPAY")}
                    />
                    VNPay
                  </label>
                </div>

                <div className="pos-total">
                  Tổng tiền: <strong>{totalAmount.toLocaleString("vi-VN")} VNĐ</strong>
                </div>

                <button
                  type="button"
                  className="pos-submit-btn"
                  disabled={!selectedShowtime || selectedSeats.length === 0 || walkInLoading}
                  onClick={handleWalkInSubmit}
                >
                  {walkInLoading ? "Đang xử lý..." : "Thanh toán & Xuất vé"}
                </button>
              </div>

              {walkInResult && (
                <div className="pos-result-box">
                  <p><strong>Xuất vé thành công!</strong></p>
                  <p><strong>Mã đơn:</strong> {walkInResult.bookingId}</p>
                  <p><strong>Ghế:</strong> {walkInResult.seats?.join(", ")}</p>
                  <p><strong>Thu ngân:</strong> {walkInResult.receivedByStaff}</p>
                </div>
              )}
            </div>
          </section>
        )}
      </main>
      <Footer />
    </div>
  );
}
