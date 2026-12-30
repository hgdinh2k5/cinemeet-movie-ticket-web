import { displayStatus } from "../../../utils/displayLabels.js";
import { confirmAction } from "../../../utils/feedback.js";
import { useCallback, useEffect, useMemo, useState } from "react";
import { getAdminCinemas } from "../../../services/cinemaAdminService";
import { getAdminMovies } from "../../../services/movieAdminService";
import { getAdminRooms } from "../../../services/roomAdminService";
import {
  createAdminShowtime,
  deleteAdminShowtime,
  getAdminShowtimes,
  getNextAvailableShowtimeSlot,
  updateAdminShowtime,
} from "../../../services/showtimeAdminService";
import FilterBar from "../../../components/common/FilterBar";
import { getApiErrorMessage } from "../../../utils/apiError";
import "./ShowtimeManagementPage.css";

const STATUS_OPTIONS = [
  { value: "AVAILABLE", label: "Đang mở bán" },
  { value: "SOLD_OUT", label: "Hết vé" },
  { value: "CANCELLED", label: "Đã hủy" },
  { value: "FINISHED", label: "Đã chiếu" },
];

const STATUS_LABELS = STATUS_OPTIONS.reduce((labels, option) => {
  labels[option.value] = option.label;
  return labels;
}, {});

const emptyForm = {
  movieId: "",
  cinemaId: "",
  roomId: "",
  startTime: "",
  basePrice: 85000,
  status: "AVAILABLE",
};

const isActiveItem = (item) => !item.status || String(item.status).trim().toUpperCase() === "ACTIVE";


const isActiveRoom = (room) => {
  if (!room.status) return true;
  const st = String(room.status).trim().toUpperCase();
  return !["INACTIVE", "MAINTENANCE", "DELETED", "CLOSED", "NGỪNG HOẠT ĐỘNG", "BẢO TRÌ"].includes(st);
};

const getRoomCinemaId = (room) => {
  const raw = room.cinemaId ?? room.cinema?._id ?? room.cinema?.id ?? room.cinema;
  return String(raw || "").trim();
};

function findFirstRoomForCinema(rooms, cinemaId) {
  return rooms.find((room) => getRoomCinemaId(room) === String(cinemaId) && isActiveRoom(room));
}

function buildCreateForm({ movies, cinemas, rooms, preferredCinemaId }) {
  const cinemaId = preferredCinemaId && preferredCinemaId !== "ALL"
    ? preferredCinemaId
    : cinemas.find(isActiveItem)?.id || cinemas[0]?.id || "";
  const roomId = cinemaId ? findFirstRoomForCinema(rooms, cinemaId)?.id || "" : "";

  return {
    ...emptyForm,
    movieId: movies[0]?.id || "",
    cinemaId,
    roomId,
  };
}

function toDateInputValue(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

function toDateTimeInputValue(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 16);
  const shifted = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  return shifted.toISOString().slice(0, 16);
}

function toVietnamIso(value) {
  if (!value) return "";
  const raw = String(value).trim();
  if (!raw) return "";
  if (/(Z|[+-]\d{2}:\d{2})$/i.test(raw)) return raw;
  return `${raw}+07:00`;
}

function formatDateTime(value) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date(value));
}

function formatCurrency(value) {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(value || 0);
}

export default function ShowtimeManagementPage() {
  const [showtimes, setShowtimes] = useState([]);
  const [movies, setMovies] = useState([]);
  const [cinemas, setCinemas] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [filters, setFilters] = useState({
    movieId: "ALL",
    cinemaId: "ALL",
    roomId: "ALL",
    fromDate: toDateInputValue(),
    toDate: toDateInputValue(),
    search: "",
    status: "ALL",
  });
  const [form, setForm] = useState(emptyForm);
  const [editingShowtime, setEditingShowtime] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, type = "success") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  }, []);

  const fetchShowtimes = useCallback(async () => {
    try {
      setLoading(true);
      const params = {};
      if (filters.movieId !== "ALL") params.movieId = filters.movieId;
      if (filters.cinemaId !== "ALL") params.cinemaId = filters.cinemaId;
      if (filters.roomId !== "ALL") params.roomId = filters.roomId;
      if (filters.fromDate) params.fromDate = filters.fromDate;
      if (filters.toDate) params.toDate = filters.toDate;
      if (filters.search) params.search = filters.search;
      if (filters.status !== "ALL") params.status = filters.status;

      const response = await getAdminShowtimes(params);
      setShowtimes(response.data || []);
    } catch (err) {
      console.error("Không thể tải danh sách lịch chiếu:", err);
      showToast("Không thể tải danh sách lịch chiếu", "error");
    } finally {
      setLoading(false);
    }
  }, [filters, showToast]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [cinemaResponse, roomResponse, movieResponse] = await Promise.all([
          getAdminCinemas(),
          getAdminRooms(),
          getAdminMovies({ page: 0, size: 200, sortDirection: "desc" }),
        ]);
        if (cancelled) return;

        const cinemaList = cinemaResponse.data || [];
        const roomList = roomResponse.data || [];
        const movieList = (movieResponse.data?.content || []).filter((movie) => movie.status !== "ENDED");

        setCinemas(cinemaList);
        setRooms(roomList);
        setMovies(movieList);
        setForm((current) => ({
          ...current,
          ...(current.cinemaId
            ? {}
            : buildCreateForm({
                movies: movieList,
                cinemas: cinemaList,
                rooms: roomList,
                preferredCinemaId: "ALL",
              })),
        }));
      } catch (err) {
        if (!cancelled) {
          console.error("Không thể tải dữ liệu nền cho lịch chiếu:", err);
          showToast("Không thể tải dữ liệu phim, rạp hoặc phòng", "error");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [showToast]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        const params = {};
        if (filters.movieId !== "ALL") params.movieId = filters.movieId;
        if (filters.cinemaId !== "ALL") params.cinemaId = filters.cinemaId;
        if (filters.roomId !== "ALL") params.roomId = filters.roomId;
        if (filters.fromDate) params.fromDate = filters.fromDate;
        if (filters.toDate) params.toDate = filters.toDate;
        if (filters.search) params.search = filters.search;
        if (filters.status !== "ALL") params.status = filters.status;

        const response = await getAdminShowtimes(params);
        if (!cancelled) setShowtimes(response.data || []);
      } catch (err) {
        if (!cancelled) {
          console.error("Không thể tải danh sách lịch chiếu:", err);
          showToast("Không thể tải danh sách lịch chiếu", "error");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [filters, showToast]);

  const formRooms = useMemo(() => {
    if (!form.cinemaId) return [];
    const active = rooms.filter(
      (room) => getRoomCinemaId(room) === String(form.cinemaId) && isActiveRoom(room)
    );
    if (
      editingShowtime?.roomId &&
      String(editingShowtime.cinemaId) === String(form.cinemaId) &&
      !active.some((r) => String(r.id) === String(editingShowtime.roomId))
    ) {
      const existing = rooms.find((r) => String(r.id) === String(editingShowtime.roomId));
      if (existing) return [existing, ...active];
      return [
        {
          id: editingShowtime.roomId,
          roomCode: editingShowtime.roomCode || "",
          name: editingShowtime.roomName || "Phòng hiện tại",
        },
        ...active,
      ];
    }
    return active;
  }, [form.cinemaId, rooms, editingShowtime]);

  const modalMovies = useMemo(() => {
    if (
      editingShowtime?.movieId &&
      !movies.some((m) => String(m.id) === String(editingShowtime.movieId))
    ) {
      return [
        {
          id: editingShowtime.movieId,
          title: editingShowtime.movieTitle || "Phim hiện tại",
          duration: editingShowtime.movieDuration || 0,
        },
        ...movies,
      ];
    }
    return movies;
  }, [movies, editingShowtime]);

  const filterRooms = useMemo(() => {
    if (filters.cinemaId === "ALL") return rooms;
    return rooms.filter((room) => getRoomCinemaId(room) === String(filters.cinemaId));
  }, [filters.cinemaId, rooms]);

  const selectedMovie = useMemo(
    () => modalMovies.find((movie) => String(movie.id) === String(form.movieId)),
    [form.movieId, modalMovies]
  );

  const previewEndTime = useMemo(() => {
    if (!form.startTime || !selectedMovie?.duration) return "";
    const endTime = new Date(toVietnamIso(form.startTime));
    if (Number.isNaN(endTime.getTime())) return "";
    endTime.setMinutes(endTime.getMinutes() + selectedMovie.duration + 15);
    return `${formatDateTime(endTime.toISOString())} (đã +15p dọn phòng)`;
  }, [form.startTime, selectedMovie]);

  const handleSharedFilterChange = useCallback((shared) => {
    setFilters((current) => ({
      ...current,
      search: shared.search || "",
      cinemaId: shared.cinemaId || "ALL",
      roomId:
        current.cinemaId !== (shared.cinemaId || "ALL")
          ? "ALL"
          : current.roomId,
      status: shared.status || "ALL",
      fromDate: shared.fromDate || "",
      toDate: shared.toDate || "",
    }));
  }, []);

  const suggestNextSlot = useCallback(
    async (roomId, dateValue, movieId) => {
      if (!roomId) return;
      try {
        const targetDate = dateValue || toDateInputValue();
        const res = await getNextAvailableShowtimeSlot({
          roomId,
          date: targetDate,
          movieId: movieId || undefined,
        });
        if (res.data?.suggestedStartTime) {
          setForm((current) => ({
            ...current,
            startTime: toDateTimeInputValue(res.data.suggestedStartTime),
          }));
        }
      } catch (err) {
        console.error("Không thể gợi ý giờ trống:", err);
      }
    },
    []
  );

  const stats = useMemo(
    () => ({
      total: showtimes.length,
      available: showtimes.filter((item) => item.status === "AVAILABLE").length,
      soldOut: showtimes.filter((item) => item.status === "SOLD_OUT").length,
      cancelled: showtimes.filter((item) => item.status === "CANCELLED").length,
    }),
    [showtimes]
  );

  const handleFilterChange = (event) => {
    const { name, value } = event.target;
    setFilters((current) => ({
      ...current,
      [name]: value,
      ...(name === "cinemaId" ? { roomId: "ALL" } : {}),
    }));
  };

  const handleFormChange = (event) => {
    const { name, value } = event.target;
    if (name === "cinemaId") {
      const firstRoom = findFirstRoomForCinema(rooms, value);
      const nextRoomId = firstRoom?.id || "";
      setForm((current) => ({
        ...current,
        cinemaId: value,
        roomId: nextRoomId,
      }));
      if (!editingShowtime && nextRoomId) {
        const datePart = form.startTime ? form.startTime.slice(0, 10) : filters.fromDate || toDateInputValue();
        suggestNextSlot(nextRoomId, datePart, form.movieId);
      }
      return;
    }

    if (name === "roomId" && !editingShowtime && value) {
      setForm((current) => ({ ...current, roomId: value }));
      const datePart = form.startTime ? form.startTime.slice(0, 10) : filters.fromDate || toDateInputValue();
      suggestNextSlot(value, datePart, form.movieId);
      return;
    }

    setForm((current) => ({
      ...current,
      [name]: value,
    }));
  };

  const openCreateModal = () => {
    setEditingShowtime(null);
    const nextForm = buildCreateForm({
      movies,
      cinemas,
      rooms,
      preferredCinemaId: filters.cinemaId,
    });
    setForm(nextForm);
    setModalOpen(true);
    if (nextForm.roomId) {
      suggestNextSlot(
        nextForm.roomId,
        filters.fromDate || toDateInputValue(),
        nextForm.movieId
      );
    }
  };

  const openEditModal = (showtime) => {
    setEditingShowtime(showtime);
    setForm({
      movieId: showtime.movieId || "",
      cinemaId: showtime.cinemaId || "",
      roomId: showtime.roomId || "",
      startTime: toDateTimeInputValue(showtime.startTime),
      basePrice: showtime.basePrice || 85000,
      status: showtime.status || "AVAILABLE",
    });
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditingShowtime(null);
    setForm(emptyForm);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!form.movieId || !form.cinemaId || !form.roomId || !form.startTime) {
      showToast("Vui lòng chọn đầy đủ phim, rạp, phòng và giờ bắt đầu", "error");
      return;
    }
    setSaving(true);

    const payload = {
      movieId: form.movieId,
      cinemaId: form.cinemaId,
      roomId: form.roomId,
      startTime: toVietnamIso(form.startTime),
      basePrice: Number(form.basePrice),
      status: form.status,
    };

    try {
      if (editingShowtime) {
        await updateAdminShowtime(editingShowtime.id, payload);
        showToast("Cập nhật lịch chiếu thành công");
      } else {
        await createAdminShowtime(payload);
        showToast("Tạo lịch chiếu thành công");
      }
      closeModal();
      fetchShowtimes();
    } catch (err) {
      showToast(getApiErrorMessage(err, "Không thể lưu lịch chiếu"), "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (showtime) => {
    const message = showtime.locked
      ? "Lịch chiếu đã có dữ liệu đặt vé. Hệ thống sẽ chuyển sang trạng thái Đã hủy."
      : `Bạn có chắc muốn xóa lịch chiếu "${showtime.movieTitle}" lúc ${formatDateTime(showtime.startTime)}?`;

    if (!await confirmAction(message)) return;

    try {
      await deleteAdminShowtime(showtime.id);
      showToast(showtime.locked ? "Đã hủy lịch chiếu" : "Xóa lịch chiếu thành công");
      fetchShowtimes();
    } catch (err) {
      showToast(getApiErrorMessage(err, "Không thể xóa lịch chiếu"), "error");
    }
  };

  return (
    <div className="showtime-management-page">
      {toast && <div className={`showtime-toast ${toast.type}`}>{toast.message}</div>}

      <div className="showtime-page-header">
        <h1 className="showtime-page-title">
          
          Quản lý Lịch chiếu
        </h1>
        <button className="btn-create-showtime" onClick={openCreateModal}>
          + Thêm lịch chiếu
        </button>
      </div>

      <div className="showtime-stats">
        <div className="showtime-stat">
          <span>{stats.total}</span>
          <p>Tổng suất</p>
        </div>
        <div className="showtime-stat">
          <span>{stats.available}</span>
          <p>Đang mở bán</p>
        </div>
        <div className="showtime-stat">
          <span>{stats.soldOut}</span>
          <p>Hết vé</p>
        </div>
        <div className="showtime-stat">
          <span>{stats.cancelled}</span>
          <p>Đã hủy</p>
        </div>
      </div>

      <FilterBar
        onFilterChange={handleSharedFilterChange}
        cinemas={cinemas}
        showCinema
        statusOptions={[
          { value: "ALL", label: "Tất cả trạng thái" },
          ...STATUS_OPTIONS,
        ]}
        showStatus
        showDateRange
        searchPlaceholder="Tìm theo tên phim, rạp, phòng..."
      />

      <div className="showtime-toolbar">
        <select name="roomId" value={filters.roomId} onChange={handleFilterChange}>
          <option value="ALL">Tất cả phòng</option>
          {filterRooms.map((room) => (
            <option key={room.id} value={room.id}>
              {room.roomCode} - {room.name}
            </option>
          ))}
        </select>
        <select name="movieId" value={filters.movieId} onChange={handleFilterChange}>
          <option value="ALL">Tất cả phim</option>
          {movies.map((movie) => (
            <option key={movie.id} value={movie.id}>
              {movie.title}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="showtime-loading">
          <div className="showtime-loading-spinner" />
          <p>Đang tải dữ liệu...</p>
        </div>
      ) : showtimes.length === 0 ? (
        <div className="showtime-empty">
          
          <h3>Chưa có lịch chiếu</h3>
          <p>Chọn ngày khác hoặc thêm lịch chiếu mới cho phim đang phát hành.</p>
        </div>
      ) : (
        <div className="showtime-table-wrapper">
          <table className="showtime-table">
            <thead>
              <tr>
                <th>Phim</th>
                <th>Rạp</th>
                <th>Phòng</th>
                <th>Bắt đầu</th>
                <th>Kết thúc</th>
                <th>Giá vé</th>
                <th>Trạng thái</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {showtimes.map((showtime) => (
                <tr key={showtime.id}>
                  <td>
                    <strong>{showtime.movieTitle}</strong>
                    <small>{showtime.movieDuration} phút</small>
                  </td>
                  <td>{showtime.cinemaName}</td>
                  <td>
                    <strong>{showtime.roomCode}</strong>
                    <small>{showtime.roomName}</small>
                  </td>
                  <td>{formatDateTime(showtime.startTime)}</td>
                  <td>{formatDateTime(showtime.endTime)}</td>
                  <td>{formatCurrency(showtime.basePrice)}</td>
                  <td>
                    <span className={`showtime-status ${showtime.status?.toLowerCase()}`}>
                      {STATUS_LABELS[showtime.status] || displayStatus(showtime.status)}
                    </span>
                  </td>
                  <td>
                    <div className="showtime-actions">
                      <button className="btn-showtime-action edit" onClick={() => openEditModal(showtime)}>
                        Sửa
                      </button>
                      <button className="btn-showtime-action delete" onClick={() => handleDelete(showtime)}>
                        {showtime.locked ? "Hủy" : "Xóa"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {modalOpen && (
        <div className="showtime-modal-overlay" onClick={closeModal}>
          <div className="showtime-modal" onClick={(event) => event.stopPropagation()}>
            <div className="showtime-modal-header">
              <h2>{editingShowtime ? "Sửa lịch chiếu" : "Thêm lịch chiếu"}</h2>
              <button type="button" className="showtime-modal-close" onClick={closeModal}>
                ×
              </button>
            </div>

            <form className="showtime-modal-form" onSubmit={handleSubmit}>
              {editingShowtime?.locked && (
                <div className="showtime-form-note">
                  Lịch chiếu đã có dữ liệu đặt vé, chỉ nên cập nhật giá vé hoặc trạng thái.
                </div>
              )}

              <label>
                Phim *
                <select
                  name="movieId"
                  value={form.movieId}
                  onChange={handleFormChange}
                  disabled={editingShowtime?.locked}
                  required
                >
                  <option value="">Chọn phim</option>
                  {modalMovies.length === 0 ? (
                    <option value="" disabled>Không có phim đang chiếu/sắp chiếu</option>
                  ) : null}
                  {modalMovies.map((movie) => (
                    <option key={movie.id} value={movie.id}>
                      {movie.title} ({movie.duration} phút)
                    </option>
                  ))}
                </select>
              </label>

              <div className="showtime-form-grid">
                <label>
                  Rạp *
                  <select
                    name="cinemaId"
                    value={form.cinemaId}
                    onChange={handleFormChange}
                    disabled={editingShowtime?.locked}
                    required
                  >
                    <option value="">Chọn rạp</option>
                    {cinemas.length === 0 ? (
                      <option value="" disabled>Không có rạp hoạt động</option>
                    ) : null}
                    {cinemas.map((cinema) => (
                      <option key={cinema.id} value={cinema.id}>
                        {cinema.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Phòng *
                  <select
                    name="roomId"
                    value={form.roomId}
                    onChange={handleFormChange}
                    disabled={editingShowtime?.locked}
                    required
                  >
                    <option value="">Chọn phòng</option>
                    {formRooms.length === 0 ? (
                      <option value="" disabled>Rạp này chưa có phòng hoạt động</option>
                    ) : null}
                    {formRooms.map((room) => (
                      <option key={room.id} value={room.id}>
                        {room.roomCode} - {room.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="showtime-form-grid">
                <label>
                  Giờ bắt đầu *
                  <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                    <input
                      type="datetime-local"
                      name="startTime"
                      value={form.startTime}
                      onChange={handleFormChange}
                      disabled={editingShowtime?.locked}
                      required
                      style={{ flex: 1 }}
                    />
                    {!editingShowtime?.locked && form.roomId && (
                      <button
                        type="button"
                        className="btn-showtime-cancel"
                        onClick={() =>
                          suggestNextSlot(
                            form.roomId,
                            form.startTime ? form.startTime.slice(0, 10) : filters.fromDate || toDateInputValue(),
                            form.movieId
                          )
                        }
                        title="Gợi ý giờ trống tiếp theo"
                      >
                        Gợi ý
                      </button>
                    )}
                  </div>
                </label>

                <label>
                  Giá vé cơ bản *
                  <input
                    type="number"
                    min="1000"
                    step="1000"
                    name="basePrice"
                    value={form.basePrice}
                    onChange={handleFormChange}
                    required
                  />
                </label>
              </div>

              <div className="showtime-form-grid">
                <label>
                  Trạng thái
                  <select name="status" value={form.status} onChange={handleFormChange}>
                    {STATUS_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="showtime-end-preview">
                  <span>Kết thúc dự kiến</span>
                  <strong>{previewEndTime || "Chọn phim và giờ bắt đầu"}</strong>
                </div>
              </div>

              <div className="showtime-modal-actions">
                <button type="button" className="btn-showtime-cancel" onClick={closeModal}>
                  Hủy
                </button>
                <button
                  className="btn-showtime-submit"
                  type="submit"
                  disabled={
                    saving ||
                    (!editingShowtime &&
                      (modalMovies.length === 0 || cinemas.length === 0 || formRooms.length === 0))
                  }
                >
                  {saving ? "Đang lưu..." : editingShowtime ? "Lưu thay đổi" : "Tạo lịch chiếu"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
