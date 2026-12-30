import { displayStatus } from "../../../utils/displayLabels.js";
import { confirmAction } from "../../../utils/feedback.js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import BulkShowtimeModal from "../../../components/showtime/BulkShowtimeModal";
import { getApiErrorMessage } from "../../../utils/apiError";
import { DEFAULT_SEAT_SURCHARGES, normalizeSeatSurcharges } from "../../../utils/seatPricing";
import "./ShowtimeManagementPage.css";

const STATUS_OPTIONS = [
  { value: "AVAILABLE", label: "Đang mở bán" },
  { value: "ONGOING", label: "Đang chiếu" },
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
  vipSurcharge: DEFAULT_SEAT_SURCHARGES.VIP,
  coupleSurcharge: DEFAULT_SEAT_SURCHARGES.COUPLE,
  status: "AVAILABLE",
};

const isActiveItem = (item) => !item.status || String(item.status).trim().toUpperCase() === "ACTIVE";


const isActiveRoom = (room) => {
  if (typeof room.seatCount === "number" && room.seatCount <= 0) {
    return false;
  }
  if (!room.status) return true;
  const st = String(room.status).trim().toUpperCase();
  return !["INACTIVE", "MAINTENANCE", "DELETED", "CLOSED", "NGỪNG HOẠT ĐỘNG", "BẢO TRÌ"].includes(st);
};

const getRoomCinemaId = (room) => {
  const raw = room.cinemaId ?? room.cinema?._id ?? room.cinema?.id ?? room.cinema;
  return String(raw || "").trim();
};

const formatRoomLabel = (room) => {
  const code = String(room?.roomCode || "").trim();
  const name = String(room?.name || "").trim();
  if (code && name) return `${code} - ${name}`;
  return code || name || "Phòng chiếu";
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
  const shifted = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  return shifted.toISOString().slice(0, 10);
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
    fromDate: "",
    toDate: "",
    search: "",
    status: "ALL",
  });
  const [form, setForm] = useState(emptyForm);
  const [editingShowtime, setEditingShowtime] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [loadingMeta, setLoadingMeta] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);
  const slotRequestIdRef = useRef(0);

  const showToast = useCallback((message, type = "success") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  }, []);

  const fetchShowtimes = useCallback(async () => {
    if (filters.fromDate && filters.toDate && filters.fromDate > filters.toDate) {
      showToast("Ngày bắt đầu không được lớn hơn ngày kết thúc", "error");
      return;
    }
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
      showToast(getApiErrorMessage(err, "Không thể tải danh sách lịch chiếu"), "error");
    } finally {
      setLoading(false);
    }
  }, [filters, showToast]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoadingMeta(true);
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
      } finally {
        if (!cancelled) setLoadingMeta(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [showToast]);

  useEffect(() => {
    let cancelled = false;
    if (filters.fromDate && filters.toDate && filters.fromDate > filters.toDate) {
      showToast("Ngày bắt đầu không được lớn hơn ngày kết thúc", "error");
      return;
    }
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
          showToast(getApiErrorMessage(err, "Không thể tải danh sách lịch chiếu"), "error");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [filters, showToast]);

  const modalCinemas = useMemo(() => {
    const active = cinemas.filter(isActiveItem);
    if (
      editingShowtime?.cinemaId &&
      !active.some((c) => String(c.id) === String(editingShowtime.cinemaId))
    ) {
      const existing = cinemas.find((c) => String(c.id) === String(editingShowtime.cinemaId));
      if (existing) return [existing, ...active];
      return [
        { id: editingShowtime.cinemaId, name: editingShowtime.cinemaName || "Rạp hiện tại" },
        ...active,
      ];
    }
    return active;
  }, [cinemas, editingShowtime]);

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

  const handleSharedFilterReset = useCallback(() => {
    setFilters({
      movieId: "ALL",
      cinemaId: "ALL",
      roomId: "ALL",
      fromDate: "",
      toDate: "",
      search: "",
      status: "ALL",
    });
  }, []);

  const resolveSuggestedDate = useCallback(
    (baseDate, movieId) => {
      const target = baseDate || toDateInputValue();
      const movie = modalMovies.find((m) => String(m.id) === String(movieId));
      const releaseStr = movie?.releaseDate ? String(movie.releaseDate).slice(0, 10) : "";
      if (releaseStr && releaseStr > target) {
        return releaseStr;
      }
      return target;
    },
    [modalMovies]
  );

  const suggestNextSlot = useCallback(
    async (roomId, dateValue, movieId, excludeId = null) => {
      if (!roomId) return;
      const reqId = ++slotRequestIdRef.current;
      try {
        const targetDate = resolveSuggestedDate(dateValue, movieId);
        const res = await getNextAvailableShowtimeSlot({
          roomId,
          date: targetDate,
          movieId: movieId || undefined,
          ...(excludeId ? { excludeId } : {}),
        });
        if (reqId === slotRequestIdRef.current && res.data?.suggestedStartTime) {
          setForm((current) => ({
            ...current,
            startTime: toDateTimeInputValue(res.data.suggestedStartTime),
          }));
          if (res.data.movedToNextDay) {
            showToast("Phòng đã kín lịch ngày này, đã gợi ý khung giờ ngày kế tiếp");
          }
        }
      } catch (err) {
        console.error("Không thể gợi ý giờ trống:", err);
      }
    },
    [resolveSuggestedDate, showToast]
  );

  const stats = useMemo(
    () => ({
      total: showtimes.length,
      available: showtimes.filter((item) => item.status === "AVAILABLE").length,
      ongoing: showtimes.filter((item) => item.status === "ONGOING").length,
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

    if (name === "startTime") {
      slotRequestIdRef.current += 1;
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
    const surcharges = normalizeSeatSurcharges(showtime.seatSurcharges);
    setEditingShowtime(showtime);
    setForm({
      movieId: showtime.movieId || "",
      cinemaId: showtime.cinemaId || "",
      roomId: showtime.roomId || "",
      startTime: toDateTimeInputValue(showtime.startTime),
      basePrice: showtime.basePrice || 85000,
      vipSurcharge: surcharges.VIP,
      coupleSurcharge: surcharges.COUPLE,
      status: showtime.status || "AVAILABLE",
    });
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditingShowtime(null);
    setForm(emptyForm);
  };

  useEffect(() => {
    if (modalOpen && !editingShowtime && !loadingMeta && form.roomId && !form.startTime) {
      suggestNextSlot(
        form.roomId,
        filters.fromDate || toDateInputValue(),
        form.movieId
      );
    }
  }, [modalOpen, editingShowtime, loadingMeta, form.roomId, form.startTime, form.movieId, filters.fromDate, suggestNextSlot]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!form.movieId || !form.cinemaId || !form.roomId || !form.startTime) {
      showToast("Vui lòng chọn đầy đủ phim, rạp, phòng và giờ bắt đầu", "error");
      return;
    }
    const parsedStart = new Date(toVietnamIso(form.startTime));
    if (!editingShowtime && !Number.isNaN(parsedStart.getTime()) && parsedStart < new Date()) {
      showToast("Không thể tạo lịch chiếu trong quá khứ", "error");
      return;
    }
    const startHour = Number(String(form.startTime || "").slice(11, 13));
    if (!editingShowtime?.locked && Number.isFinite(startHour) && startHour < 8) {
      showToast(
        "Không thể tạo lịch chiếu bắt đầu trong khung 00:00 – 07:59 (giờ mở cửa từ 08:00 đến 23:59)",
        "error"
      );
      return;
    }
    const releaseStr = selectedMovie?.releaseDate
      ? String(selectedMovie.releaseDate).slice(0, 10)
      : "";
    if (!editingShowtime?.locked && releaseStr && form.startTime.slice(0, 10) < releaseStr) {
      showToast(`Không thể xếp lịch trước ngày khởi chiếu của phim (${releaseStr})`, "error");
      return;
    }
    setSaving(true);

    const payload = {
      movieId: form.movieId,
      cinemaId: form.cinemaId,
      roomId: form.roomId,
      startTime: toVietnamIso(form.startTime),
      basePrice: Number(form.basePrice),
      seatSurcharges: {
        STANDARD: 0,
        VIP: Math.max(0, Number(form.vipSurcharge) || 0),
        COUPLE: Math.max(0, Number(form.coupleSurcharge) || 0),
      },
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
        <div className="showtime-header-actions">
          <button
            type="button"
            className="btn-bulk-showtime"
            onClick={() => setBulkModalOpen(true)}
          >
            + Xếp lịch hàng loạt
          </button>
          <button className="btn-create-showtime" onClick={openCreateModal}>
            + Thêm lịch chiếu
          </button>
        </div>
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
          <span>{stats.ongoing}</span>
          <p>Đang chiếu</p>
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
        onReset={handleSharedFilterReset}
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
              {formatRoomLabel(room)}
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
                    {showtime.roomCode ? (
                      <>
                        <strong>{showtime.roomCode}</strong>
                        <small>{showtime.roomName}</small>
                      </>
                    ) : (
                      <strong>{showtime.roomName || "—"}</strong>
                    )}
                  </td>
                  <td className="showtime-cell-nowrap">{formatDateTime(showtime.startTime)}</td>
                  <td className="showtime-cell-nowrap">{formatDateTime(showtime.endTime)}</td>
                  <td className="showtime-cell-nowrap">
                    <strong>{formatCurrency(showtime.basePrice)}</strong>
                    <small>
                      VIP +{Math.round(normalizeSeatSurcharges(showtime.seatSurcharges).VIP / 1000)}k · Đôi +{Math.round(normalizeSeatSurcharges(showtime.seatSurcharges).COUPLE / 1000)}k
                    </small>
                  </td>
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
                      <button
                        className="btn-showtime-action delete"
                        disabled={Boolean(showtime.locked && showtime.status === "CANCELLED")}
                        title={
                          showtime.locked && showtime.status === "CANCELLED"
                            ? "Lịch chiếu đã ở trạng thái Đã hủy"
                            : showtime.locked
                            ? "Hủy lịch chiếu"
                            : "Xóa lịch chiếu"
                        }
                        onClick={() => handleDelete(showtime)}
                      >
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
              {(editingShowtime?.locked || editingShowtime?.status === "ONGOING") && (
                <div className="showtime-form-note">
                  {editingShowtime?.status === "ONGOING"
                    ? "Suất chiếu đang diễn ra, chỉ có thể cập nhật giá vé hoặc hủy khẩn cấp."
                    : "Lịch chiếu đã có dữ liệu đặt vé, chỉ nên cập nhật giá vé hoặc trạng thái."}
                </div>
              )}

              <label>
                Phim *
                <select
                  name="movieId"
                  value={form.movieId}
                  onChange={handleFormChange}
                  disabled={Boolean(
                    editingShowtime?.locked ||
                      editingShowtime?.status === "ONGOING" ||
                      editingShowtime?.status === "FINISHED"
                  )}
                  required
                >
                  <option value="">Chọn phim</option>
                  {loadingMeta ? (
                    <option value="" disabled>Đang tải danh sách phim...</option>
                  ) : modalMovies.length === 0 ? (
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
                    disabled={Boolean(
                      editingShowtime?.locked ||
                        editingShowtime?.status === "ONGOING" ||
                        editingShowtime?.status === "FINISHED"
                    )}
                    required
                  >
                    <option value="">Chọn rạp</option>
                    {loadingMeta ? (
                      <option value="" disabled>Đang tải danh sách rạp...</option>
                    ) : modalCinemas.length === 0 ? (
                      <option value="" disabled>Không có rạp hoạt động</option>
                    ) : null}
                    {modalCinemas.map((cinema) => (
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
                    disabled={Boolean(
                      editingShowtime?.locked ||
                        editingShowtime?.status === "ONGOING" ||
                        editingShowtime?.status === "FINISHED"
                    )}
                    required
                  >
                    <option value="">Chọn phòng</option>
                    {loadingMeta ? (
                      <option value="" disabled>Đang tải danh sách phòng...</option>
                    ) : formRooms.length === 0 ? (
                      <option value="" disabled>Rạp này chưa có phòng hoạt động</option>
                    ) : null}
                    {formRooms.map((room) => (
                      <option key={room.id} value={room.id}>
                        {formatRoomLabel(room)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="showtime-form-grid">
                <label>
                  Giờ bắt đầu *
                  <div className="showtime-start-time-row">
                    <input
                      type="datetime-local"
                      name="startTime"
                      value={form.startTime}
                      onChange={handleFormChange}
                      disabled={Boolean(
                        editingShowtime?.locked ||
                          editingShowtime?.status === "ONGOING" ||
                          editingShowtime?.status === "FINISHED"
                      )}
                      required
                    />
                    {!editingShowtime?.locked &&
                      editingShowtime?.status !== "ONGOING" &&
                      editingShowtime?.status !== "FINISHED" &&
                      form.roomId && (
                      <button
                        type="button"
                        className="btn-showtime-cancel btn-suggest-slot"
                        onClick={() =>
                          suggestNextSlot(
                            form.roomId,
                            form.startTime ? form.startTime.slice(0, 10) : filters.fromDate || toDateInputValue(),
                            form.movieId,
                            editingShowtime?.id || null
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
                  Phụ thu ghế VIP (VNĐ)
                  <input
                    type="number"
                    min="0"
                    step="5000"
                    name="vipSurcharge"
                    value={form.vipSurcharge}
                    onChange={handleFormChange}
                  />
                </label>
                <label>
                  Phụ thu ghế Đôi (VNĐ)
                  <input
                    type="number"
                    min="0"
                    step="5000"
                    name="coupleSurcharge"
                    value={form.coupleSurcharge}
                    onChange={handleFormChange}
                  />
                </label>
              </div>

              <div className="showtime-price-preview">
                <span>Giá theo loại ghế:</span>
                <strong>
                  Thường {formatCurrency(Number(form.basePrice) || 0)} · VIP{" "}
                  {formatCurrency((Number(form.basePrice) || 0) + (Number(form.vipSurcharge) || 0))}{" "}
                  · Ghế đôi{" "}
                  {formatCurrency((Number(form.basePrice) || 0) + (Number(form.coupleSurcharge) || 0))}
                </strong>
              </div>

              <div className="showtime-form-grid">
                <label>
                  Trạng thái
                  <select
                    name="status"
                    value={editingShowtime ? form.status : "AVAILABLE"}
                    onChange={handleFormChange}
                    disabled={!editingShowtime || editingShowtime?.status === "FINISHED"}
                  >
                    {(editingShowtime
                      ? editingShowtime.status === "ONGOING"
                        ? STATUS_OPTIONS.filter((opt) => opt.value !== "AVAILABLE" && opt.value !== "SOLD_OUT")
                        : STATUS_OPTIONS.filter((opt) => opt.value !== "ONGOING")
                      : STATUS_OPTIONS.filter((opt) => opt.value === "AVAILABLE")
                    ).map((option) => (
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
                    loadingMeta ||
                    (!editingShowtime &&
                      (modalMovies.length === 0 || modalCinemas.length === 0 || formRooms.length === 0))
                  }
                >
                  {saving ? "Đang lưu..." : editingShowtime ? "Lưu thay đổi" : "Tạo lịch chiếu"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {bulkModalOpen && (
        <BulkShowtimeModal
          movies={movies}
          cinemas={cinemas}
          rooms={rooms}
          preferredCinemaId={filters.cinemaId}
          onClose={() => setBulkModalOpen(false)}
          onSuccess={(message) => {
            setBulkModalOpen(false);
            showToast(message);
            fetchShowtimes();
          }}
        />
      )}
    </div>
  );
}
