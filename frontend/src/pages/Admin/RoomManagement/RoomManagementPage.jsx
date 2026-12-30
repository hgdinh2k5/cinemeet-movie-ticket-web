import { displayStatus } from "../../../utils/displayLabels.js";
import { confirmAction } from "../../../utils/feedback.js";
import { useCallback, useEffect, useMemo, useState } from "react";
import { getAdminCinemas } from "../../../services/cinemaAdminService";
import {
  createAdminRoom,
  deleteAdminRoom,
  getAdminRooms,
  updateAdminRoom,
} from "../../../services/roomAdminService";
import { getApiErrorMessage } from "../../../utils/apiError";
import "./RoomManagementPage.css";

const ROOM_TYPE_OPTIONS = [
  { value: "STANDARD_2D", label: "Tiêu chuẩn 2D" },
  { value: "PREMIUM_3D", label: "Cao cấp 3D" },
  { value: "IMAX", label: "IMAX" },
  { value: "COUPLE_ROOM", label: "Phòng đôi" },
];

const STATUS_OPTIONS = [
  { value: "ACTIVE", label: "Đang hoạt động" },
  { value: "INACTIVE", label: "Tạm ngưng" },
  { value: "MAINTENANCE", label: "Bảo trì" },
];

const SEAT_TYPE_LABELS = {
  STANDARD: "Ghế Thường",
  VIP: "Ghế cao cấp",
  COUPLE: "Ghế Đôi",
  AISLE: "Lối đi",
};

const LAYOUT_PRESETS = [
  {
    key: "STANDARD_8X10",
    label: "Tiêu chuẩn 8×10",
    description: "8 hàng × 10 cột · 1 lối đi giữa",
    rows: 8,
    cols: 10,
    aisleCols: [5],
    defaultRoomType: "STANDARD_2D",
    getSeatType: (rowIndex) => {
      if (rowIndex === 7) return "COUPLE";
      if (rowIndex === 6) return "VIP";
      return "STANDARD";
    },
  },
  {
    key: "VIP_10X12",
    label: "Cao cấp 10×12",
    description: "10 hàng × 12 cột · 2 lối đi",
    rows: 10,
    cols: 12,
    aisleCols: [3, 10],
    defaultRoomType: "PREMIUM_3D",
    getSeatType: (rowIndex) => {
      if (rowIndex === 9) return "COUPLE";
      if (rowIndex >= 3 && rowIndex <= 8) return "VIP";
      return "STANDARD";
    },
  },
  {
    key: "IMAX_12X14",
    label: "IMAX 12×14",
    description: "12 hàng × 14 cột · Khán phòng lớn",
    rows: 12,
    cols: 14,
    aisleCols: [4, 11],
    defaultRoomType: "IMAX",
    getSeatType: (rowIndex) => {
      if (rowIndex >= 10) return "COUPLE";
      if (rowIndex >= 3 && rowIndex <= 9) return "VIP";
      return "STANDARD";
    },
  },
];

function buildPresetSeats(presetKey) {
  const preset =
    LAYOUT_PRESETS.find((item) => item.key === presetKey) || LAYOUT_PRESETS[0];
  const seats = [];
  for (let rowIndex = 0; rowIndex < preset.rows; rowIndex++) {
    const row = String.fromCharCode(65 + rowIndex);
    for (let col = 1; col <= preset.cols; col++) {
      const isAisle = preset.aisleCols.includes(col) && rowIndex < preset.rows - 1;
      const type = isAisle ? "AISLE" : preset.getSeatType(rowIndex);
      seats.push({
        seatCode: isAisle ? "" : `${row}${col}`,
        row,
        col,
        type,
      });
    }
  }
  return seats;
}

function summarizeSeats(seats = []) {
  return seats.reduce(
    (acc, seat) => {
      const type = seat.type || seat.seatType || "STANDARD";
      acc[type] = (acc[type] || 0) + 1;
      if (type !== "AISLE") acc.total += 1;
      return acc;
    },
    { total: 0, STANDARD: 0, VIP: 0, COUPLE: 0, AISLE: 0 }
  );
}

const ROOM_STATUS_LABELS = {
  ACTIVE: "Đang hoạt động",
  INACTIVE: "Tạm ngưng",
  MAINTENANCE: "Bảo trì",
};

const emptyForm = {
  cinemaId: "",
  name: "",
  layoutPreset: "STANDARD_8X10",
  roomType: "STANDARD_2D",
  status: "ACTIVE",
};

function groupSeatsByRow(seats = []) {
  return seats.reduce((rows, seat) => {
    const rowLabel = seat.row || seat.rowLabel || "";
    if (!rows[rowLabel]) rows[rowLabel] = [];
    rows[rowLabel].push(seat);
    return rows;
  }, {});
}

function sortRowLabels(a, b) {
  return rowRank(a) - rowRank(b);
}

function rowRank(label = "") {
  return label.split("").reduce((value, char) => {
    return value * 26 + char.charCodeAt(0) - 64;
  }, 0);
}

export default function RoomManagementPage() {
  const [cinemas, setCinemas] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [selectedCinemaId, setSelectedCinemaId] = useState("ALL");
  const [search, setSearch] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [editingRoom, setEditingRoom] = useState(null);
  const [selectedRoom, setSelectedRoom] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);

  const showToast = useCallback((message, type = "success") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  }, []);

  const loadRooms = useCallback(async () => {
    try {
      setLoading(true);
      const params =
        selectedCinemaId === "ALL" ? {} : { cinemaId: selectedCinemaId };
      const response = await getAdminRooms(params);
      const roomList = response.data || [];
      setRooms(roomList);
      setSelectedRoom((current) => {
        if (current && roomList.some((room) => room.id === current.id)) {
          return roomList.find((room) => room.id === current.id);
        }
        return roomList[0] || null;
      });
    } catch (err) {
      console.error("Không thể tải danh sách phòng chiếu:", err);
      showToast("Không thể tải danh sách phòng chiếu", "error");
    } finally {
      setLoading(false);
    }
  }, [selectedCinemaId, showToast]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await getAdminCinemas();
        if (cancelled) return;
        const cinemaList = response.data || [];
        setCinemas(cinemaList);

        if (cinemaList.length > 0) {
          setForm((current) =>
            current.cinemaId
              ? current
              : {
                  ...current,
                  cinemaId: cinemaList[0].id,
                }
          );
        }
      } catch (err) {
        if (!cancelled) {
          console.error("Không thể tải danh sách rạp:", err);
          showToast("Không thể tải danh sách rạp", "error");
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
        const params =
          selectedCinemaId === "ALL" ? {} : { cinemaId: selectedCinemaId };
        const response = await getAdminRooms(params);
        if (cancelled) return;
        const roomList = response.data || [];
        setRooms(roomList);
        setSelectedRoom((current) => {
          if (current && roomList.some((room) => room.id === current.id)) {
            return roomList.find((room) => room.id === current.id);
          }
          return roomList[0] || null;
        });
      } catch (err) {
        if (!cancelled) {
          console.error("Không thể tải danh sách phòng chiếu:", err);
          showToast("Không thể tải danh sách phòng chiếu", "error");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedCinemaId, showToast]);

  const filteredRooms = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    if (!keyword) return rooms;

    return rooms.filter((room) =>
      [
        room.name,
        room.roomCode,
        room.cinemaName,
        room.roomType,
        room.status,
      ]
        .join(" ")
        .toLowerCase()
        .includes(keyword)
    );
  }, [rooms, search]);

  const stats = useMemo(() => {
    return {
      totalRooms: rooms.length,
      activeRooms: rooms.filter((room) => room.status === "ACTIVE").length,
      maintenanceRooms: rooms.filter((room) => room.status === "MAINTENANCE")
        .length,
      totalSeats: rooms.reduce((sum, room) => sum + (room.seatCount || 0), 0),
    };
  }, [rooms]);

  const selectedRows = useMemo(() => {
    const grouped = groupSeatsByRow(selectedRoom?.seats);
    return Object.keys(grouped)
      .sort(sortRowLabels)
      .map((rowLabel) => ({
        rowLabel,
        seats: grouped[rowLabel].sort(
          (a, b) => (a.col ?? a.columnNumber) - (b.col ?? b.columnNumber)
        ),
      }));
  }, [selectedRoom]);

  const selectedMaxCols = useMemo(
    () =>
      selectedRows.reduce((max, row) => Math.max(max, row.seats.length), 0),
    [selectedRows]
  );

  const previewSeats = useMemo(
    () => buildPresetSeats(form.layoutPreset),
    [form.layoutPreset]
  );

  const previewStats = useMemo(
    () => summarizeSeats(previewSeats),
    [previewSeats]
  );

  const previewRows = useMemo(() => {
    const grouped = groupSeatsByRow(previewSeats);
    return Object.keys(grouped)
      .sort(sortRowLabels)
      .map((rowLabel) => ({
        rowLabel,
        seats: grouped[rowLabel].sort((a, b) => a.col - b.col),
      }));
  }, [previewSeats]);

  const previewMaxCols = useMemo(
    () => previewRows.reduce((max, row) => Math.max(max, row.seats.length), 0),
    [previewRows]
  );

  const selectedSeatStats = useMemo(
    () => summarizeSeats(selectedRoom?.seats),
    [selectedRoom]
  );

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({
      ...current,
      [name]: value,
    }));
  };

  const handleSelectPreset = (preset) => {
    if (layoutLocked) return;
    setForm((current) => ({
      ...current,
      layoutPreset: preset.key,
      roomType: preset.defaultRoomType,
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);

    try {
      const payload = {
        cinemaId: form.cinemaId,
        name: form.name,
        layoutPreset: form.layoutPreset,
        roomType: form.roomType,
        status: form.status,
      };

      if (editingRoom) {
        await updateAdminRoom(editingRoom.id, payload);
        showToast("Cập nhật phòng chiếu thành công");
      } else {
        await createAdminRoom(payload);
        showToast("Tạo phòng chiếu thành công");
      }

      handleReset();
      loadRooms();
    } catch (err) {
      showToast(getApiErrorMessage(err, "Không thể lưu phòng chiếu"), "error");
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (room) => {
    setEditingRoom(room);
    setSelectedRoom(room);
    setForm({
      cinemaId: room.cinemaId,
      name: room.name || "",
      layoutPreset: room.layoutPreset || "STANDARD_8X10",
      roomType: room.roomType || "STANDARD_2D",
      status: room.status || "ACTIVE",
    });
    setModalOpen(true);
  };

  const handleDelete = async (room) => {
    if (room.hasShowtimes) {
      showToast("Phòng này đã có lịch chiếu nên không thể xóa.", "error");
      return;
    }

    const roomLabel = room.roomCode ? `${room.name} (${room.roomCode})` : room.name;
    if (!await confirmAction(`Bạn có chắc muốn xóa phòng "${roomLabel}"?`)) return;

    try {
      await deleteAdminRoom(room.id);
      showToast("Xóa phòng chiếu thành công");
      if (editingRoom?.id === room.id) handleReset();
      loadRooms();
    } catch (err) {
      showToast(getApiErrorMessage(err, "Không thể xóa phòng chiếu"), "error");
    }
  };

  const handleReset = () => {
    setEditingRoom(null);
    setModalOpen(false);
    setForm({
      ...emptyForm,
      cinemaId:
        selectedCinemaId !== "ALL"
          ? selectedCinemaId
          : cinemas[0]?.id || "",
    });
  };

  const handleCreate = () => {
    setEditingRoom(null);
    setForm({
      ...emptyForm,
      cinemaId:
        selectedCinemaId !== "ALL"
          ? selectedCinemaId
          : cinemas[0]?.id || "",
    });
    setModalOpen(true);
  };

  const layoutLocked = Boolean(editingRoom?.hasShowtimes);

  return (
    <div className="room-management-page">
      {toast && <div className={`room-toast ${toast.type}`}>{toast.message}</div>}

      <div className="room-page-header">
        <h1 className="room-page-title">
          <span className="room-page-title-icon">#</span>
          Quản lý Phòng chiếu
          <span className="room-count-badge">{stats.totalRooms} phòng</span>
        </h1>
        <button className="btn-create-room" onClick={handleCreate}>
          + Thêm phòng
        </button>
      </div>

      <div className="room-stats">
        <div className="room-stat">
          <span>{stats.totalRooms}</span>
          <p>Tổng phòng</p>
        </div>
        <div className="room-stat">
          <span>{stats.activeRooms}</span>
          <p>Đang hoạt động</p>
        </div>
        <div className="room-stat">
          <span>{stats.maintenanceRooms}</span>
          <p>Bảo trì</p>
        </div>
        <div className="room-stat">
          <span>{stats.totalSeats}</span>
          <p>Tổng ghế</p>
        </div>
      </div>

      <div className="room-toolbar">
        <select
          className="room-filter-select"
          value={selectedCinemaId}
          onChange={(event) => {
            const nextCinemaId = event.target.value;
            setSelectedCinemaId(nextCinemaId);
            if (!editingRoom && nextCinemaId !== "ALL") {
              setForm((current) => ({ ...current, cinemaId: nextCinemaId }));
            }
          }}
        >
          <option value="ALL">Tất cả rạp</option>
          {cinemas.map((cinema) => (
            <option key={cinema.id} value={cinema.id}>
              {cinema.name}
            </option>
          ))}
        </select>

        <div className="room-search">
          
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Tìm theo tên phòng, mã phòng, rạp..."
          />
        </div>
      </div>

      <div className="room-workspace">
        <section className="room-table-section">
          {loading ? (
            <div className="room-loading">
              <div className="room-loading-spinner" />
              <p>Đang tải dữ liệu...</p>
            </div>
          ) : filteredRooms.length === 0 ? (
            <div className="room-empty">
              <div className="room-empty-icon">[]</div>
              <h3>Chưa có phòng chiếu</h3>
              <p>Chọn rạp và thêm phòng đầu tiên để bắt đầu.</p>
            </div>
          ) : (
            <div className="room-table-wrapper">
              <table className="room-table">
                <thead>
                  <tr>
                    <th>Phòng</th>
                    <th>Rạp</th>
                    <th>Loại</th>
                    <th>Số ghế</th>
                    <th>Trạng thái</th>
                    <th>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRooms.map((room) => (
                    <tr
                      key={room.id}
                      className={selectedRoom?.id === room.id ? "selected" : ""}
                      onClick={() => setSelectedRoom(room)}
                    >
                      <td>
                        <strong>{room.name}</strong>
                        <small>{room.roomCode}</small>
                      </td>
                      <td>{room.cinemaName}</td>
                      <td>
                        <span className={`room-type ${room.roomType?.toLowerCase()}`}>
                          {ROOM_TYPE_OPTIONS.find((type) => type.value === room.roomType)
                            ?.label || room.roomType}
                        </span>
                      </td>
                      <td>{room.seatCount}</td>
                      <td>
                        <span className={`room-status ${room.status?.toLowerCase()}`}>
                          {ROOM_STATUS_LABELS[room.status] || displayStatus(room.status)}
                        </span>
                      </td>
                      <td>
                        <div className="room-actions">
                          <button
                            type="button"
                            className="btn-room-action edit"
                            onClick={(event) => {
                              event.stopPropagation();
                              handleEdit(room);
                            }}
                          >
                            Sửa
                          </button>
                          <button
                            type="button"
                            className={`btn-room-action delete ${room.hasShowtimes ? "is-locked" : ""}`}
                            aria-disabled={room.hasShowtimes}
                            title={
                              room.hasShowtimes
                                ? "Phòng đã có lịch chiếu nên không thể xóa"
                                : "Xóa phòng"
                            }
                            onClick={(event) => {
                              event.stopPropagation();
                              handleDelete(room);
                            }}
                          >
                            Xóa
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <aside className="room-side-panel">
          <div className="seat-preview">
            <div className="room-panel-heading">
              <h2>Sơ đồ ghế</h2>
              {selectedRoom && <span>{selectedRoom.seatCount} ghế</span>}
            </div>

            {!selectedRoom ? (
              <div className="seat-preview-empty">Chọn một phòng để xem ghế.</div>
            ) : (
              <>
                <div className="layout-stats-bar">
                  <span>Thường: <strong>{selectedSeatStats.STANDARD}</strong></span>
                  <span>Cao cấp: <strong>{selectedSeatStats.VIP}</strong></span>
                  <span>Ghế đôi: <strong>{selectedSeatStats.COUPLE}</strong></span>
                  <span>Lối đi: <strong>{selectedSeatStats.AISLE}</strong></span>
                </div>
                <div className="screen-label">MÀN HÌNH</div>
                <div
                  className={`seat-map ${selectedMaxCols >= 12 ? "seat-map--compact" : ""}`}
                >
                  <div className="seat-map-inner">
                    {selectedRows.map((row) => (
                      <div className="seat-row" key={row.rowLabel}>
                        <span className="seat-row-label">{row.rowLabel}</span>
                        <div className="seat-row-grid">
                          {row.seats.map((seat) => {
                            const seatType = seat.type || seat.seatType || "STANDARD";
                            const colNum = seat.col ?? seat.columnNumber;
                            const code = seat.seatCode || `${row.rowLabel}${colNum}`;
                            return (
                              <span
                                key={`${row.rowLabel}-${colNum}`}
                                className={`seat-dot ${seatType.toLowerCase()}`}
                                title={
                                  seatType === "AISLE"
                                    ? "Lối đi"
                                    : `${code} - ${SEAT_TYPE_LABELS[seatType] || seatType}`
                                }
                              >
                                {seatType === "AISLE" ? "" : colNum}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="seat-legend">
                  {Object.entries(SEAT_TYPE_LABELS).map(([type, label]) => (
                    <span key={type}>
                      <i className={`seat-dot ${type.toLowerCase()}`} />
                      {label}
                    </span>
                  ))}
                </div>
              </>
            )}
          </div>
        </aside>
      </div>

      {modalOpen && (
        <div className="room-modal-overlay" onClick={handleReset}>
          <div className="room-modal" onClick={(event) => event.stopPropagation()}>
            <div className="room-modal-header">
              <h2>{editingRoom ? "Sửa phòng chiếu" : "Thêm phòng chiếu mới"}</h2>
              <button type="button" className="room-modal-close" onClick={handleReset}>
                ×
              </button>
            </div>

            <form className="room-modal-form" onSubmit={handleSubmit}>
              <div className="room-modal-section-title">Thông tin phòng chiếu</div>

              {layoutLocked && (
                <div className="room-form-note">
                  Phòng đã có lịch chiếu, chỉ có thể sửa tên và trạng thái.
                </div>
              )}

              <div className="room-form-grid">
                <label>
                  Rạp *
                  <select
                    name="cinemaId"
                    value={form.cinemaId}
                    onChange={handleChange}
                    disabled={layoutLocked}
                    required
                  >
                    <option value="">Chọn rạp</option>
                    {cinemas.map((cinema) => (
                      <option key={cinema.id} value={cinema.id}>
                        {cinema.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Trạng thái
                  <select name="status" value={form.status} onChange={handleChange}>
                    {STATUS_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="room-form-grid">
                <label>
                  Tên phòng *
                  <input
                    name="name"
                    value={form.name}
                    onChange={handleChange}
                    placeholder="Phòng 01"
                    required
                  />
                </label>

                <label>
                  Loại phòng
                  <select
                    name="roomType"
                    value={form.roomType}
                    onChange={handleChange}
                    disabled={layoutLocked}
                  >
                    {ROOM_TYPE_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {editingRoom && (
                <div className="room-generated-code">
                  <span>Mã phòng</span>
                  <strong>{editingRoom.roomCode}</strong>
                </div>
              )}

              <div className="room-modal-section-title">Chọn mẫu layout cố định *</div>
              <div className="layout-preset-grid">
                {LAYOUT_PRESETS.map((preset) => (
                  <button
                    key={preset.key}
                    type="button"
                    className={`layout-preset-card ${
                      form.layoutPreset === preset.key ? "active" : ""
                    }`}
                    onClick={() => handleSelectPreset(preset)}
                    disabled={layoutLocked}
                  >
                    <strong>{preset.label}</strong>
                    <small>{preset.description}</small>
                  </button>
                ))}
              </div>

              <div className="layout-preview-box">
                <div className="layout-stats-bar">
                  <span>Tổng ghế: <strong>{previewStats.total}</strong></span>
                  <span>Thường: <strong>{previewStats.STANDARD}</strong></span>
                  <span>Cao cấp: <strong>{previewStats.VIP}</strong></span>
                  <span>Ghế đôi: <strong>{previewStats.COUPLE}</strong></span>
                  <span>Lối đi: <strong>{previewStats.AISLE}</strong></span>
                </div>
                <div className="screen-label">MÀN HÌNH CHIẾU</div>
                <div
                  className={`seat-map ${previewMaxCols >= 12 ? "seat-map--compact" : ""}`}
                >
                  <div className="seat-map-inner">
                    {previewRows.map((row) => (
                      <div className="seat-row" key={row.rowLabel}>
                        <span className="seat-row-label">{row.rowLabel}</span>
                        <div className="seat-row-grid">
                          {row.seats.map((seat) => (
                            <span
                              key={`${seat.row}-${seat.col}`}
                              className={`seat-dot ${seat.type.toLowerCase()}`}
                              title={
                                seat.type === "AISLE"
                                  ? "Lối đi"
                                  : `${seat.seatCode} - ${SEAT_TYPE_LABELS[seat.type]}`
                              }
                            >
                              {seat.type === "AISLE" ? "" : seat.col}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="seat-legend">
                  {Object.entries(SEAT_TYPE_LABELS).map(([type, label]) => (
                    <span key={type}>
                      <i className={`seat-dot ${type.toLowerCase()}`} />
                      {label}
                    </span>
                  ))}
                </div>
              </div>

              <div className="room-modal-actions">
                <button type="button" className="btn-room-cancel" onClick={handleReset}>
                  Hủy
                </button>
                <button className="btn-room-submit" type="submit" disabled={saving}>
                  {saving ? "Đang lưu..." : editingRoom ? "Lưu thay đổi" : "Tạo phòng"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
