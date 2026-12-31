import { confirmAction, notify } from "../../../utils/feedback.js";
import { useState, useEffect } from "react";
import {
  getAllCombos,
  createCombo,
  updateCombo,
  changeComboStatus,
  deleteCombo,
} from "../../../services/comboAdminService";
import { uploadImage } from "../../../services/uploadService";
import { getApiErrorMessage } from "../../../utils/apiError";
import "./ComboManagementPage.css";

const CATEGORY_OPTIONS = [
  { value: "COMBO", label: "Đồ ăn kèm" },
  { value: "POPCORN", label: "Bắp riêng" },
  { value: "DRINK", label: "Nước riêng" },
];

const CATEGORY_LABELS = {
  COMBO: "Đồ ăn kèm",
  POPCORN: "Bắp riêng",
  DRINK: "Nước riêng",
};

const SIZE_OPTIONS = ["S", "M", "L"];

export default function ComboManagementPage() {
  const [fileInputKey, setFileInputKey] = useState(0);
  const [combos, setCombos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [formData, setFormData] = useState({
    name: "",
    description: "",
    price: 0,
    imageUrl: "",
    category: "COMBO",
    size: "M",
    isActive: true,
  });
  const [errorMsg, setErrorMsg] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const fetchCombos = async () => {
    try {
      setLoading(true);
      const res = await getAllCombos();
      setCombos(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      if (err.response?.status !== 404) {
        console.error("Lỗi khi tải danh sách combo:", err);
      } else {
        setCombos([]);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        const res = await getAllCombos();
        if (!cancelled) setCombos(Array.isArray(res.data) ? res.data : []);
      } catch (err) {
        if (!cancelled) {
          if (err.response?.status === 404) {
            setCombos([]);
          } else {
            console.error("Lỗi khi tải danh sách combo:", err);
          }
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleOpenModal = (combo = null) => {
    setErrorMsg("");
    if (combo) {
      setEditingId(combo.id);
      setFormData({
        name: combo.name,
        description: combo.description || "",
        price: combo.price,
        imageUrl: combo.imageUrl || "",
        category: combo.category || "COMBO",
        size: combo.size || "M",
        isActive: combo.isActive,
      });
    } else {
      setEditingId(null);
      setFormData({
        name: "",
        description: "",
        price: 0,
        imageUrl: "",
        category: "COMBO",
        size: "M",
        isActive: true,
      });
    }
    setShowModal(true);
  };

  const handleCloseModal = () => {
    setShowModal(false);
    setEditingId(null);
  };

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const handleFileChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    try {
      setIsUploading(true);
      setErrorMsg("");
      const response = await uploadImage(file);
      setFormData((prev) => ({
        ...prev,
        imageUrl: response.data.url,
      }));
    } catch (err) {
      console.error("Upload error:", err);
      setErrorMsg(getApiErrorMessage(err, "Không kết nối được dịch vụ tải ảnh. Vui lòng thử lại."));
    } finally {
      setIsUploading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg("");

    // Validate theo luồng ngoại lệ 6.1
    if (!formData.name.trim()) {
      setErrorMsg("Tên đồ ăn kèm không được để trống");
      return;
    }
    const priceNum = Number(formData.price);
    if (formData.price === "" || Number.isNaN(priceNum) || priceNum < 0) {
      setErrorMsg("Giá đồ ăn kèm phải lớn hơn hoặc bằng 0");
      return;
    }

    const payload = {
      ...formData,
      name: formData.name.trim(),
      description: formData.description.trim(),
      price: priceNum,
    };

    try {
      setSaving(true);
      if (editingId) {
        await updateCombo(editingId, payload);
        notify("Cập nhật thành công!", { tone: "success" });
      } else {
        await createCombo(payload);
        notify("Thêm mới thành công!", { tone: "success" });
      }
      handleCloseModal();
      fetchCombos();
    } catch (err) {
      setErrorMsg(
        getApiErrorMessage(err, "Cập nhật thông tin combo thất bại. Vui lòng thử lại sau.")
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (id, currentStatus) => {
    try {
      await changeComboStatus(id, !currentStatus);
      fetchCombos();
    } catch (err) {
      notify(
        getApiErrorMessage(err, "Cập nhật thông tin đồ ăn thất bại. Vui lòng thử lại sau."),
        { tone: "error" }
      );
    }
  };

  const handleDelete = async (combo) => {
    if (!await confirmAction(`Bạn có chắc chắn muốn xóa combo "${combo.name}"?`)) return;

    try {
      const res = await deleteCombo(combo.id);
      notify(res.data?.message || "Đã xóa thành công!", { tone: "success" });
      fetchCombos();
    } catch (err) {
      notify(
        getApiErrorMessage(err, "Không thể xóa combo này, có thể combo đang được sử dụng."),
        { tone: "error" }
      );
    }
  };

  const filteredCombos =
    categoryFilter === "ALL"
      ? combos
      : combos.filter((item) => (item.category || "COMBO") === categoryFilter);

  if (loading) return <div>Đang tải dữ liệu...</div>;

  return (
    <div className="combo-management-page">
      <div className="page-header">
        <h2 className="page-title">
          
          Quản lý Đồ ăn kèm Bắp Nước
        </h2>
        <button className="btn-create" onClick={() => handleOpenModal()}>
          Thêm mới F&amp;B
        </button>
      </div>

      <div style={{ display: "flex", gap: "8px", marginBottom: "16px", flexWrap: "wrap" }}>
        {[
          { value: "ALL", label: "Tất cả" },
          ...CATEGORY_OPTIONS,
        ].map((tab) => (
          <button
            key={tab.value}
            type="button"
            onClick={() => setCategoryFilter(tab.value)}
            className={categoryFilter === tab.value ? "btn-create" : "btn-cancel"}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="combo-list">
        {filteredCombos.length === 0 ? (
          <div className="no-data">Không có dữ liệu</div>
        ) : (
          <table className="combo-table">
            <thead>
              <tr>
                <th>STT</th>
                <th>Tên sản phẩm</th>
                <th>Loại</th>
                <th>Kích cỡ</th>
                <th>Giá</th>
                <th>Mô tả</th>
                <th>Trạng thái</th>
                <th>Hành động</th>
              </tr>
            </thead>
            <tbody>
              {filteredCombos.map((combo, index) => (
                <tr key={combo.id}>
                  <td>{index + 1}</td>
                  <td className="font-semibold">{combo.name}</td>
                  <td>{CATEGORY_LABELS[combo.category] || "Combo"}</td>
                  <td>{combo.size || "M"}</td>
                  <td className="text-primary font-bold">
                    {(combo.price ?? 0).toLocaleString("vi-VN")} đ
                  </td>
                  <td>{combo.description}</td>
                  <td>
                    <span className={`status-badge ${combo.isActive ? "active" : "inactive"}`}>
                      {combo.isActive ? "Đang bán" : "Ngừng bán"}
                    </span>
                  </td>
                  <td>
                    <div className="action-buttons">
                      <button className="btn-edit" onClick={() => handleOpenModal(combo)}>
                         Sửa
                      </button>
                      <button
                        className={`btn-toggle ${combo.isActive ? "btn-danger" : "btn-success"}`}
                        onClick={() => handleToggleStatus(combo.id, combo.isActive)}
                      >
                        {combo.isActive ? "⏹ Ngừng bán" : "Mở bán lại"}
                      </button>
                      <button className="btn-action btn-danger" onClick={() => handleDelete(combo)}>
                         Xóa
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {showModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <h3>{editingId ? "Chỉnh sửa Đồ ăn kèm" : "Thêm mới Đồ ăn kèm"}</h3>
            {errorMsg && <div className="error-message">{errorMsg}</div>}
            
            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label>Tên sản phẩm (*)</label>
                <input
                  type="text"
                  name="name"
                  value={formData.name}
                  onChange={handleChange}
                  placeholder="Ví dụ: Đồ ăn kèm 2 Bắp 1 Nước"
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                <div className="form-group">
                  <label>Loại sản phẩm</label>
                  <select
                    name="category"
                    value={formData.category}
                    onChange={handleChange}
                  >
                    {CATEGORY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label>Kích cỡ</label>
                  <select
                    name="size"
                    value={formData.size}
                    onChange={handleChange}
                  >
                    {SIZE_OPTIONS.map((sz) => (
                      <option key={sz} value={sz}>
                        Kích cỡ {sz}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="form-group">
                <label>Mô tả</label>
                <textarea
                  name="description"
                  value={formData.description}
                  onChange={handleChange}
                  rows="3"
                ></textarea>
              </div>

              <div className="form-group">
                <label>Giá (VNĐ) (*)</label>
                <input
                  type="number"
                  name="price"
                  value={formData.price}
                  onChange={handleChange}
                  min="0"
                />
              </div>

              <div className="form-group">
                <label>Hình ảnh</label>
                <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
                  <input
                    key={fileInputKey}
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    disabled={isUploading}
                    className="file-input"
                  />
                  {isUploading && <span className="upload-loading">Đang tải...</span>}
                </div>
                {formData.imageUrl && (
                  <div className="image-preview" style={{ marginTop: "10px", display: "flex", alignItems: "center", gap: "12px" }}>
                    <img src={formData.imageUrl} alt="Xem trước" style={{ height: "60px", borderRadius: "4px" }} />
                    <button
                      type="button"
                      className="btn-cancel"
                      disabled={isUploading}
                      onClick={() => {
                        setFormData((prev) => ({ ...prev, imageUrl: "" }));
                        setFileInputKey((key) => key + 1);
                      }}
                    >
                      Xóa ảnh
                    </button>
                  </div>
                )}
              </div>

              <div className="form-group-checkbox">
                <label>
                  <input
                    type="checkbox"
                    name="isActive"
                    checked={formData.isActive}
                    onChange={handleChange}
                  />
                  Đang mở bán
                </label>
              </div>

              <div className="modal-actions">
                <button type="button" className="btn-cancel" onClick={handleCloseModal}>
                  Hủy
                </button>
                <button type="submit" className="btn-submit" disabled={saving || isUploading}>
                  {isUploading ? "Đang tải ảnh..." : saving ? "Đang lưu..." : "Lưu"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
