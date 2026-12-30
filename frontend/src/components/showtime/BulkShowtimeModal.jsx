import { useMemo, useState } from "react";
import {
  cloneAdminShowtimes,
  createBulkShowtimes,
  previewBulkShowtimes,
} from "../../services/showtimeAdminService";
import { getApiErrorMessage } from "../../utils/apiError";
import { DEFAULT_SEAT_SURCHARGES } from "../../utils/seatPricing";
import "./BulkShowtimeModal.css";

const PRESET_TIMES = ["09:00", "11:30", "14:00", "16:30", "19:00", "21:30"];
const WEEKDAYS = [
  { value: 1, label: "T2" },
  { value: 2, label: "T3" },
  { value: 3, label: "T4" },
  { value: 4, label: "T5" },
  { value: 5, label: "T6" },
  { value: 6, label: "T7" },
  { value: 0, label: "CN" },
];

function toVietnamDate(offsetDays = 0) {
  const shifted = new Date(Date.now() + (offsetDays * 24 + 7) * 60 * 60 * 1000);
  return shifted.toISOString().slice(0, 10);
}

function addDaysToDateStr(dateStr, offsetDays) {
  const base = new Date(`${dateStr}T12:00:00.000+07:00`);
  if (Number.isNaN(base.getTime())) return toVietnamDate(offsetDays);
  const next = new Date(base.getTime() + offsetDays * 24 * 60 * 60 * 1000);
  const shifted = new Date(next.getTime() + 7 * 60 * 60 * 1000);
  return shifted.toISOString().slice(0, 10);
}

function formatDateVi(dateStr) {
  if (!dateStr) return "";
  const parts = String(dateStr).slice(0, 10).split("-");
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : dateStr;
}

function formatDateTimeShort(iso) {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date(iso));
}

function getRoomCinemaId(room) {
  const raw = room.cinemaId ?? room.cinema?._id ?? room.cinema?.id ?? room.cinema;
  return String(raw || "").trim();
}

function isSchedulableRoom(room) {
  if (typeof room.seatCount === "number" && room.seatCount <= 0) return false;
  if (!room.status) return true;
  const st = String(room.status).trim().toUpperCase();
  return !["INACTIVE", "MAINTENANCE", "DELETED", "CLOSED"].includes(st);
}

function formatRoomLabel(room) {
  const code = String(room?.roomCode || "").trim();
  const name = String(room?.name || "").trim();
  if (code && name) return `${code} - ${name}`;
  return code || name || "Phòng chiếu";
}

export default function BulkShowtimeModal({
  movies,
  cinemas,
  rooms,
  preferredCinemaId,
  onClose,
  onSuccess,
}) {
  const activeCinemas = useMemo(
    () =>
      cinemas.filter(
        (c) => !c.status || String(c.status).trim().toUpperCase() === "ACTIVE"
      ),
    [cinemas]
  );

  const initialCinemaId =
    preferredCinemaId &&
    preferredCinemaId !== "ALL" &&
    activeCinemas.some((c) => String(c.id) === String(preferredCinemaId))
      ? preferredCinemaId
      : activeCinemas[0]?.id || "";

  const initialMovie = movies[0] || null;
  const initialFromDate = (() => {
    const tomorrow = toVietnamDate(1);
    const rel = initialMovie?.releaseDate ? String(initialMovie.releaseDate).slice(0, 10) : "";
    return rel && rel > tomorrow ? rel : tomorrow;
  })();

  const [tab, setTab] = useState("GENERATE"); // GENERATE | CLONE
  const [movieId, setMovieId] = useState(initialMovie?.id || "");
  const [cinemaId, setCinemaId] = useState(initialCinemaId);
  const [selectedRoomIds, setSelectedRoomIds] = useState(() => {
    const first = rooms.find(
      (r) => getRoomCinemaId(r) === String(initialCinemaId) && isSchedulableRoom(r)
    );
    return first ? [first.id] : [];
  });
  const [fromDate, setFromDate] = useState(initialFromDate);
  const [toDate, setToDate] = useState(() => addDaysToDateStr(initialFromDate, 2));
  const [sourceDate, setSourceDate] = useState(() => toVietnamDate(0));
  const [daysOfWeek, setDaysOfWeek] = useState([1, 2, 3, 4, 5, 6, 0]);
  const [timeMode, setTimeMode] = useState("TIMES"); // TIMES | AUTO
  const [startTimes, setStartTimes] = useState(["09:00", "14:00", "19:00"]);
  const [customTime, setCustomTime] = useState("21:00");
  const [firstStartTime, setFirstStartTime] = useState("08:30");
  const [lastStartTime, setLastStartTime] = useState("22:30");
  const [gapMinutes, setGapMinutes] = useState(15);
  const [slotsPerDay, setSlotsPerDay] = useState("5");
  const [basePrice, setBasePrice] = useState(85000);
  const [vipSurcharge, setVipSurcharge] = useState(DEFAULT_SEAT_SURCHARGES.VIP);
  const [coupleSurcharge, setCoupleSurcharge] = useState(DEFAULT_SEAT_SURCHARGES.COUPLE);

  const [preview, setPreview] = useState(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const availableRooms = useMemo(
    () =>
      rooms.filter(
        (r) => getRoomCinemaId(r) === String(cinemaId) && isSchedulableRoom(r)
      ),
    [rooms, cinemaId]
  );

  const selectedMovie = useMemo(
    () => movies.find((m) => String(m.id) === String(movieId)) || null,
    [movies, movieId]
  );

  const handleMovieChange = (nextMovieId) => {
    setMovieId(nextMovieId);
    const nextMovie = movies.find((m) => String(m.id) === String(nextMovieId));
    const rel = nextMovie?.releaseDate ? String(nextMovie.releaseDate).slice(0, 10) : "";
    if (rel && rel > fromDate) {
      setFromDate(rel);
      setToDate(addDaysToDateStr(rel, 2));
    }
    setPreview(null);
    setError("");
  };

  const handleCinemaChange = (nextId) => {
    setCinemaId(nextId);
    const nextRooms = rooms.filter(
      (r) => getRoomCinemaId(r) === String(nextId) && isSchedulableRoom(r)
    );
    setSelectedRoomIds(nextRooms[0] ? [nextRooms[0].id] : []);
    setPreview(null);
    setError("");
  };

  const toggleRoom = (id) => {
    setSelectedRoomIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
    setPreview(null);
  };

  const toggleAllRooms = () => {
    if (selectedRoomIds.length === availableRooms.length) {
      setSelectedRoomIds([]);
    } else {
      setSelectedRoomIds(availableRooms.map((r) => r.id));
    }
    setPreview(null);
  };

  const toggleWeekday = (day) => {
    setDaysOfWeek((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
    setPreview(null);
  };

  const toggleTimeChip = (timeStr) => {
    setStartTimes((prev) =>
      prev.includes(timeStr)
        ? prev.filter((t) => t !== timeStr)
        : [...prev, timeStr].sort()
    );
    setPreview(null);
  };

  const handleAddCustomTime = () => {
    const val = String(customTime || "").trim();
    if (!/^\d{2}:\d{2}$/.test(val)) return;
    const hour = Number(val.slice(0, 2));
    if (hour < 8) {
      setError("Không thể thêm khung giờ bắt đầu trong khoảng 00:00 – 07:59");
      return;
    }
    setError("");
    if (!startTimes.includes(val)) {
      setStartTimes((prev) => [...prev, val].sort());
    }
    setPreview(null);
  };

  const buildPayload = (dryRun = false) => {
    if (tab === "CLONE") {
      return {
        cinemaId,
        roomIds: selectedRoomIds,
        sourceDate,
        targetFromDate: fromDate,
        targetToDate: toDate,
        daysOfWeek,
        dryRun,
      };
    }

    return {
      movieId,
      cinemaId,
      roomIds: selectedRoomIds,
      fromDate,
      toDate,
      daysOfWeek,
      mode: timeMode,
      ...(timeMode === "TIMES"
        ? { startTimes }
        : {
            firstStartTime,
            lastStartTime,
            gapMinutes: Math.max(15, Number(gapMinutes) || 15),
            ...(String(slotsPerDay).trim() !== ""
              ? { slotsPerDay: Number(slotsPerDay) }
              : {}),
          }),
      basePrice: Number(basePrice),
      seatSurcharges: {
        STANDARD: 0,
        VIP: Math.max(0, Number(vipSurcharge) || 0),
        COUPLE: Math.max(0, Number(coupleSurcharge) || 0),
      },
      skipConflicts: true,
    };
  };

  const handlePreview = async () => {
    setError("");
    setLoadingPreview(true);
    try {
      const res =
        tab === "CLONE"
          ? await cloneAdminShowtimes(buildPayload(true))
          : await previewBulkShowtimes(buildPayload(true));
      setPreview(res.data);
    } catch (err) {
      setPreview(null);
      setError(getApiErrorMessage(err, "Không thể xem trước lịch chiếu hàng loạt"));
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleConfirmCreate = async () => {
    setError("");
    setSubmitting(true);
    try {
      const res =
        tab === "CLONE"
          ? await cloneAdminShowtimes(buildPayload(false))
          : await createBulkShowtimes(buildPayload(false));
      const { createdCount = 0, skippedCount = 0 } = res.data || {};
      const msg =
        skippedCount > 0
          ? `Đã tạo ${createdCount} suất chiếu (bỏ qua ${skippedCount} suất không hợp lệ/trùng)`
          : `Đã tạo thành công ${createdCount} suất chiếu hàng loạt`;
      onSuccess(msg);
    } catch (err) {
      setError(getApiErrorMessage(err, "Không thể tạo lịch chiếu hàng loạt"));
    } finally {
      setSubmitting(false);
    }
  };

  const allTimeChips = useMemo(
    () => [...new Set([...PRESET_TIMES, ...startTimes])].sort(),
    [startTimes]
  );

  return (
    <div className="showtime-modal-overlay" onClick={onClose}>
      <div
        className="showtime-modal bulk-showtime-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="showtime-modal-header">
          <h2>Xếp lịch chiếu hàng loạt</h2>
          <button type="button" className="showtime-modal-close" onClick={onClose}>
            ×
          </button>
        </div>

        <div className="bulk-tabs">
          <button
            type="button"
            className={`bulk-tab-btn ${tab === "GENERATE" ? "active" : ""}`}
            onClick={() => {
              setTab("GENERATE");
              setPreview(null);
              setError("");
            }}
          >
            Tạo theo khoảng ngày &amp; khung giờ
          </button>
          <button
            type="button"
            className={`bulk-tab-btn ${tab === "CLONE" ? "active" : ""}`}
            onClick={() => {
              setTab("CLONE");
              setPreview(null);
              setError("");
            }}
          >
            Nhân bản từ ngày mẫu
          </button>
        </div>

        <div className="showtime-modal-form bulk-form-body">
          {error && <div className="bulk-error-banner">{error}</div>}

          {tab === "GENERATE" ? (
            <>
              <div className="showtime-form-grid">
                <label>
                  Phim *
                  <select
                    name="bulkMovieId"
                    value={movieId}
                    onChange={(e) => handleMovieChange(e.target.value)}
                  >
                    <option value="">Chọn phim</option>
                    {movies.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title} ({m.duration} phút)
                      </option>
                    ))}
                  </select>
                  {selectedMovie?.releaseDate && (
                    <small className="bulk-field-hint">
                      Khởi chiếu: {formatDateVi(selectedMovie.releaseDate)} · Thời lượng:{" "}
                      {selectedMovie.duration} phút
                    </small>
                  )}
                </label>

                <label>
                  Rạp chiếu *
                  <select
                    name="bulkCinemaId"
                    value={cinemaId}
                    onChange={(e) => handleCinemaChange(e.target.value)}
                  >
                    <option value="">Chọn rạp</option>
                    {activeCinemas.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </>
          ) : (
            <div className="showtime-form-grid">
              <label>
                Rạp chiếu *
                <select
                  name="bulkCinemaId"
                  value={cinemaId}
                  onChange={(e) => handleCinemaChange(e.target.value)}
                >
                  <option value="">Chọn rạp</option>
                  {activeCinemas.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Ngày mẫu (nguồn) *
                <input
                  type="date"
                  name="sourceDate"
                  value={sourceDate}
                  onChange={(e) => {
                    setSourceDate(e.target.value);
                    setPreview(null);
                  }}
                />
              </label>
            </div>
          )}

          <div className="bulk-section">
            <div className="bulk-section-head">
              <span>
                Phòng chiếu {tab === "CLONE" ? "(bỏ trống = tất cả phòng có lịch)" : "*"}
              </span>
              {availableRooms.length > 0 && (
                <button
                  type="button"
                  className="bulk-link-btn"
                  onClick={toggleAllRooms}
                >
                  {selectedRoomIds.length === availableRooms.length
                    ? "Bỏ chọn tất cả"
                    : "Chọn tất cả"}
                </button>
              )}
            </div>
            {availableRooms.length === 0 ? (
              <p className="bulk-muted">Rạp này chưa có phòng hoạt động (có sơ đồ ghế).</p>
            ) : (
              <div className="bulk-chip-grid">
                {availableRooms.map((room) => {
                  const checked = selectedRoomIds.includes(room.id);
                  return (
                    <button
                      key={room.id}
                      type="button"
                      className={`bulk-chip ${checked ? "active" : ""}`}
                      onClick={() => toggleRoom(room.id)}
                    >
                      {formatRoomLabel(room)}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="showtime-form-grid">
            <label>
              {tab === "CLONE" ? "Từ ngày đích *" : "Từ ngày *"}
              <input
                type="date"
                name="bulkFromDate"
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setPreview(null);
                }}
              />
            </label>
            <label>
              {tab === "CLONE" ? "Đến ngày đích *" : "Đến ngày *"}
              <input
                type="date"
                name="bulkToDate"
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setPreview(null);
                }}
              />
            </label>
          </div>

          <div className="bulk-section">
            <div className="bulk-section-head">
              <span>Áp dụng cho các thứ trong tuần</span>
            </div>
            <div className="bulk-chip-grid">
              {WEEKDAYS.map((d) => (
                <button
                  key={d.value}
                  type="button"
                  className={`bulk-chip compact ${daysOfWeek.includes(d.value) ? "active" : ""}`}
                  onClick={() => toggleWeekday(d.value)}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          {tab === "GENERATE" && (
            <>
              <div className="bulk-section">
                <div className="bulk-section-head">
                  <span>Cách chia khung giờ (08:00 – 23:59)</span>
                  <div className="bulk-mode-toggle">
                    <button
                      type="button"
                      className={timeMode === "TIMES" ? "active" : ""}
                      onClick={() => {
                        setTimeMode("TIMES");
                        setPreview(null);
                      }}
                    >
                      Chọn khung giờ
                    </button>
                    <button
                      type="button"
                      className={timeMode === "AUTO" ? "active" : ""}
                      onClick={() => {
                        setTimeMode("AUTO");
                        setPreview(null);
                      }}
                    >
                      Tự chia liên tiếp
                    </button>
                  </div>
                </div>

                {timeMode === "TIMES" ? (
                  <>
                    <div className="bulk-chip-grid">
                      {allTimeChips.map((t) => (
                        <button
                          key={t}
                          type="button"
                          className={`bulk-chip compact ${startTimes.includes(t) ? "active" : ""}`}
                          onClick={() => toggleTimeChip(t)}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                    <div className="bulk-custom-time-row">
                      <input
                        type="time"
                        min="08:00"
                        max="23:59"
                        value={customTime}
                        onChange={(e) => setCustomTime(e.target.value)}
                      />
                      <button
                        type="button"
                        className="btn-showtime-cancel btn-suggest-slot"
                        onClick={handleAddCustomTime}
                      >
                        + Thêm giờ
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="bulk-four-col">
                    <label>
                      Giờ đầu tiên
                      <input
                        type="time"
                        min="08:00"
                        max="23:59"
                        value={firstStartTime}
                        onChange={(e) => {
                          setFirstStartTime(e.target.value);
                          setPreview(null);
                        }}
                      />
                    </label>
                    <label>
                      Giờ bắt đầu muộn nhất
                      <input
                        type="time"
                        min="08:00"
                        max="23:59"
                        value={lastStartTime}
                        onChange={(e) => {
                          setLastStartTime(e.target.value);
                          setPreview(null);
                        }}
                      />
                    </label>
                    <label>
                      Nghỉ dọn phòng (phút)
                      <input
                        type="number"
                        min="15"
                        step="5"
                        value={gapMinutes}
                        onChange={(e) => {
                          setGapMinutes(e.target.value);
                          setPreview(null);
                        }}
                      />
                    </label>
                    <label>
                      Số suất / ngày (trống = tối đa)
                      <input
                        type="number"
                        min="1"
                        max="20"
                        step="1"
                        name="slotsPerDay"
                        placeholder="Ví dụ: 5"
                        value={slotsPerDay}
                        onChange={(e) => {
                          setSlotsPerDay(e.target.value);
                          setPreview(null);
                        }}
                      />
                    </label>
                  </div>
                )}
              </div>

              <div className="bulk-three-col">
                <label>
                  Giá vé cơ bản (VNĐ) *
                  <input
                    type="number"
                    min="1000"
                    step="1000"
                    value={basePrice}
                    onChange={(e) => {
                      setBasePrice(e.target.value);
                      setPreview(null);
                    }}
                  />
                </label>
                <label>
                  Phụ thu ghế VIP (VNĐ)
                  <input
                    type="number"
                    min="0"
                    step="5000"
                    value={vipSurcharge}
                    onChange={(e) => {
                      setVipSurcharge(e.target.value);
                      setPreview(null);
                    }}
                  />
                </label>
                <label>
                  Phụ thu ghế Đôi (VNĐ)
                  <input
                    type="number"
                    min="0"
                    step="5000"
                    value={coupleSurcharge}
                    onChange={(e) => {
                      setCoupleSurcharge(e.target.value);
                      setPreview(null);
                    }}
                  />
                </label>
              </div>
            </>
          )}

          {preview && (
            <div className="bulk-preview-box">
              <div className="bulk-preview-summary">
                <span>
                  Tổng dự kiến: <strong>{preview.summary?.total || 0}</strong>
                </span>
                <span className="is-valid">
                  Hợp lệ: <strong>{preview.summary?.valid || 0}</strong>
                </span>
                <span className="is-skipped">
                  Bỏ qua: <strong>{preview.summary?.skipped || 0}</strong>
                </span>
              </div>

              <div className="bulk-preview-list">
                {(preview.validItems || []).map((item, idx) => (
                  <div key={`v-${idx}`} className="bulk-preview-item valid">
                    <div>
                      <strong>
                        {item.roomCode || item.roomName} · {formatDateTimeShort(item.startTime)}
                      </strong>
                      <small>
                        {item.movieTitle} → {formatDateTimeShort(item.endTime)}
                      </small>
                    </div>
                    <span className="bulk-item-tag valid">Sẽ tạo</span>
                  </div>
                ))}
                {(preview.skippedItems || []).map((item, idx) => (
                  <div key={`s-${idx}`} className="bulk-preview-item skipped">
                    <div>
                      <strong>
                        {item.roomCode || item.roomName} · {formatDateTimeShort(item.startTime)}
                      </strong>
                      <small>{item.reason}</small>
                    </div>
                    <span className="bulk-item-tag skipped">Bỏ qua</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="showtime-modal-actions bulk-modal-actions">
            <button type="button" className="btn-showtime-cancel" onClick={onClose}>
              Đóng
            </button>
            <button
              type="button"
              className="btn-showtime-secondary"
              disabled={loadingPreview || submitting}
              onClick={handlePreview}
            >
              {loadingPreview ? "Đang kiểm tra..." : "Xem trước lịch"}
            </button>
            <button
              type="button"
              className="btn-showtime-submit"
              disabled={
                submitting ||
                loadingPreview ||
                (preview ? (preview.summary?.valid || 0) === 0 : false)
              }
              onClick={handleConfirmCreate}
            >
              {submitting
                ? "Đang tạo..."
                : preview
                ? `Tạo ${preview.summary?.valid || 0} suất chiếu`
                : "Tạo hàng loạt"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
