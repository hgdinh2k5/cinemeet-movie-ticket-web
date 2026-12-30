import { useState } from "react";
import {
  createVoucher,
  updateVoucher,
} from "../../services/voucherService";
import { getApiErrorMessage } from "../../utils/apiError";
import "./VoucherFormModal.css";

// ============================================
// Voucher Type Options
// ============================================
const VOUCHER_TYPES = [
  {
    value: "PERCENT_DISCOUNT",
    label: "Giảm giá theo %",
    desc: "Giảm một phần trăm trên tổng giá vé (VD: giảm 20%)",
  },
  {
    value: "BUY_N_GET_FREE",
    label: "Mua N tặng M",
    desc: "Mua N vé thì được tặng thêm M vé miễn phí",
  },
  {
    value: "MIN_TICKET_DISCOUNT",
    label: "Giảm % khi mua tối thiểu N vé",
    desc: "Chỉ giảm giá khi khách mua đủ số lượng vé tối thiểu",
  },
  {
    value: "MAX_CAP_PERCENT_DISCOUNT",
    label: "Giảm % có mức trần tối đa",
    desc: "Giảm một phần trăm nhưng giới hạn số tiền giảm tối đa",
  },
];

// ============================================
// Initial form state
// ============================================
const INITIAL_FORM = {
  name: "",
  code: "",
  description: "",
  voucherType: "PERCENT_DISCOUNT",
  discountPercent: "",
  buyQuantity: "",
  freeQuantity: "",
  minTickets: "",
  maxDiscountAmount: "",
  minimumOrderAmount: "",
  usageLimit: "",
  startTime: "",
  endTime: "",
};

function toVietnamDateTimeInput(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value).substring(0, 16);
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

function buildInitialForm(voucher) {
  if (!voucher) return INITIAL_FORM;
  return {
    name: voucher.name || "",
    code: voucher.code || "",
    description: voucher.description || "",
    voucherType: voucher.voucherType || "PERCENT_DISCOUNT",
    discountPercent: voucher.discountPercent ?? "",
    buyQuantity: voucher.buyQuantity ?? "",
    freeQuantity: voucher.freeQuantity ?? "",
    minTickets: voucher.minTickets ?? "",
    maxDiscountAmount: voucher.maxDiscountAmount ?? "",
    minimumOrderAmount: voucher.minimumOrderAmount ?? "",
    usageLimit: voucher.usageLimit ?? "",
    startTime: toVietnamDateTimeInput(voucher.startTime),
    endTime: toVietnamDateTimeInput(voucher.endTime),
  };
}

// ============================================
// Component
// ============================================
export default function VoucherFormModal({ voucher, onClose, onSuccess }) {
  const isEditing = !!voucher;
  const [form, setForm] = useState(() => buildInitialForm(voucher));
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});

  // ---- Handlers ----
  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    // Clear error khi user sửa
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: null }));
    }
  };

  const handleTypeChange = (type) => {
    setForm((prev) => ({
      ...prev,
      voucherType: type,
      // Reset các field type-specific
      discountPercent: "",
      buyQuantity: "",
      freeQuantity: "",
      minTickets: "",
      maxDiscountAmount: "",
    }));
    setErrors({});
  };

  // ---- Validate ----
  const validate = () => {
    const errs = {};

    if (!form.name.trim()) errs.name = "Vui lòng nhập tên voucher";
    if (!form.code.trim()) errs.code = "Vui lòng nhập mã voucher";
    if (!form.startTime) errs.startTime = "Vui lòng chọn ngày bắt đầu";
    if (!form.endTime) errs.endTime = "Vui lòng chọn ngày kết thúc";

    if (form.startTime && form.endTime && form.startTime >= form.endTime) {
      errs.endTime = "Ngày kết thúc phải sau ngày bắt đầu";
    }

    // Validate theo loại
    if (form.voucherType === "PERCENT_DISCOUNT") {
      const pct = Number(form.discountPercent);
      if (!form.discountPercent || pct <= 0 || pct > 100) {
        errs.discountPercent = "Phần trăm giảm phải từ 1 đến 100";
      }
    }

    if (form.voucherType === "BUY_N_GET_FREE") {
      if (!form.buyQuantity || Number(form.buyQuantity) < 1) {
        errs.buyQuantity = "Số vé mua phải ≥ 1";
      }
      if (!form.freeQuantity || Number(form.freeQuantity) < 1) {
        errs.freeQuantity = "Số vé tặng phải ≥ 1";
      }
    }

    if (form.voucherType === "MIN_TICKET_DISCOUNT") {
      if (!form.minTickets || Number(form.minTickets) < 1) {
        errs.minTickets = "Số vé tối thiểu phải ≥ 1";
      }
      const pct = Number(form.discountPercent);
      if (!form.discountPercent || pct <= 0 || pct > 100) {
        errs.discountPercent = "Phần trăm giảm phải từ 1 đến 100";
      }
    }

    if (form.voucherType === "MAX_CAP_PERCENT_DISCOUNT") {
      const pct = Number(form.discountPercent);
      if (!form.discountPercent || pct <= 0 || pct > 100) {
        errs.discountPercent = "Phần trăm giảm phải từ 1 đến 100";
      }
      if (!form.maxDiscountAmount || Number(form.maxDiscountAmount) <= 0) {
        errs.maxDiscountAmount = "Số tiền giảm tối đa phải > 0";
      }
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  // ---- Submit ----
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    const payload = {
      name: form.name.trim(),
      code: form.code.trim().toUpperCase(),
      description: form.description.trim(),
      voucherType: form.voucherType,
      discountPercent:
        form.voucherType === "PERCENT_DISCOUNT" ||
        form.voucherType === "MIN_TICKET_DISCOUNT" ||
        form.voucherType === "MAX_CAP_PERCENT_DISCOUNT"
          ? Number(form.discountPercent)
          : null,
      buyQuantity:
        form.voucherType === "BUY_N_GET_FREE"
          ? Number(form.buyQuantity)
          : null,
      freeQuantity:
        form.voucherType === "BUY_N_GET_FREE"
          ? Number(form.freeQuantity)
          : null,
      minTickets:
        form.voucherType === "MIN_TICKET_DISCOUNT"
          ? Number(form.minTickets)
          : null,
      maxDiscountAmount:
        form.voucherType === "MAX_CAP_PERCENT_DISCOUNT"
          ? Number(form.maxDiscountAmount)
          : null,
      minimumOrderAmount: form.minimumOrderAmount
        ? Number(form.minimumOrderAmount)
        : null,
      usageLimit: form.usageLimit ? Number(form.usageLimit) : null,
      startTime: toVietnamIso(form.startTime),
      endTime: toVietnamIso(form.endTime),
    };

    try {
      setSaving(true);
      if (isEditing) {
        await updateVoucher(voucher.id, payload);
        onSuccess("Cập nhật voucher thành công!");
      } else {
        await createVoucher(payload);
        onSuccess("Tạo voucher mới thành công!");
      }
    } catch (err) {
      setErrors({ submit: getApiErrorMessage(err, "Có lỗi xảy ra") });
    } finally {
      setSaving(false);
    }
  };

  // ---- Close on overlay click ----
  const handleOverlayClick = (e) => {
    if (e.target === e.currentTarget) onClose();
  };

  // ---- Render ----
  return (
    <div className="modal-overlay" onClick={handleOverlayClick}>
      <div className="modal-container">
        {/* Header */}
        <div className="modal-header">
          <h2 className="modal-title">
            {isEditing ? " Chỉnh sửa Mã giảm giá" : " Tạo Mã giảm giá Mới"}
          </h2>
          <button className="modal-close" onClick={onClose}>
            ✕
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            {/* Submit error */}
            {errors.submit && (
              <div className="form-error" style={{ fontSize: "0.85rem" }}>
                 {errors.submit}
              </div>
            )}

            {/* Tên */}
            <div className="form-group">
              <label className="form-label">Tên mã giảm giá</label>
              <input
                className="form-input"
                type="text"
                name="name"
                value={form.name}
                onChange={handleChange}
                placeholder="VD: Giảm 20% mua 2 vé"
              />
              {errors.name && <span className="form-error">{errors.name}</span>}
            </div>

            {/* Mã */}
            <div className="form-group">
              <label className="form-label">Mã mã giảm giá</label>
              <input
                className="form-input"
                type="text"
                name="code"
                value={form.code}
                onChange={handleChange}
                placeholder="VD: SALE20"
                style={{ textTransform: "uppercase", letterSpacing: "1px" }}
              />
              {errors.code && <span className="form-error">{errors.code}</span>}
            </div>

            {/* Mô tả */}
            <div className="form-group">
              <label className="form-label">Mô tả</label>
              <textarea
                className="form-textarea"
                name="description"
                value={form.description}
                onChange={handleChange}
                placeholder="Mô tả ngắn gọn về mã giảm giá..."
              />
            </div>

            {/* ===== Loại khuyến mãi ===== */}
            <div className="form-section">
              <div className="form-section-title">Loại khuyến mãi</div>
              <div className="voucher-type-options">
                {VOUCHER_TYPES.map((type) => (
                  <label
                    key={type.value}
                    className={`voucher-type-option ${
                      form.voucherType === type.value ? "selected" : ""
                    }`}
                  >
                    <input
                      type="radio"
                      name="voucherType"
                      value={type.value}
                      checked={form.voucherType === type.value}
                      onChange={() => handleTypeChange(type.value)}
                    />
                    <div className="voucher-type-option-content">
                      <div className="voucher-type-option-label">
                        {type.label}
                      </div>
                      <div className="voucher-type-option-desc">{type.desc}</div>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            {/* ===== Conditional Fields ===== */}
            <div className="type-specific-fields">
              {/* PERCENT_DISCOUNT */}
              {form.voucherType === "PERCENT_DISCOUNT" && (
                <div className="form-group">
                  <label className="form-label">Phần trăm giảm giá</label>
                  <div className="form-input-wrapper">
                    <input
                      className="form-input"
                      type="number"
                      name="discountPercent"
                      value={form.discountPercent}
                      onChange={handleChange}
                      placeholder="20"
                      min="1"
                      max="100"
                    />
                    <span className="form-input-suffix">%</span>
                  </div>
                  {errors.discountPercent && (
                    <span className="form-error">{errors.discountPercent}</span>
                  )}
                </div>
              )}

              {/* BUY_N_GET_FREE */}
              {form.voucherType === "BUY_N_GET_FREE" && (
                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Mua (N vé)</label>
                    <input
                      className="form-input"
                      type="number"
                      name="buyQuantity"
                      value={form.buyQuantity}
                      onChange={handleChange}
                      placeholder="1"
                      min="1"
                    />
                    {errors.buyQuantity && (
                      <span className="form-error">{errors.buyQuantity}</span>
                    )}
                  </div>
                  <div className="form-group">
                    <label className="form-label">Tặng (M vé)</label>
                    <input
                      className="form-input"
                      type="number"
                      name="freeQuantity"
                      value={form.freeQuantity}
                      onChange={handleChange}
                      placeholder="1"
                      min="1"
                    />
                    {errors.freeQuantity && (
                      <span className="form-error">{errors.freeQuantity}</span>
                    )}
                  </div>
                </div>
              )}

              {/* MIN_TICKET_DISCOUNT */}
              {form.voucherType === "MIN_TICKET_DISCOUNT" && (
                <>
                  <div className="form-group">
                    <label className="form-label">Số vé tối thiểu</label>
                    <input
                      className="form-input"
                      type="number"
                      name="minTickets"
                      value={form.minTickets}
                      onChange={handleChange}
                      placeholder="2"
                      min="1"
                    />
                    {errors.minTickets && (
                      <span className="form-error">{errors.minTickets}</span>
                    )}
                  </div>
                  <div className="form-group">
                    <label className="form-label">Phần trăm giảm giá</label>
                    <div className="form-input-wrapper">
                      <input
                        className="form-input"
                        type="number"
                        name="discountPercent"
                        value={form.discountPercent}
                        onChange={handleChange}
                        placeholder="20"
                        min="1"
                        max="100"
                      />
                      <span className="form-input-suffix">%</span>
                    </div>
                    {errors.discountPercent && (
                      <span className="form-error">
                        {errors.discountPercent}
                      </span>
                    )}
                  </div>
                </>
              )}

              {/* MAX_CAP_PERCENT_DISCOUNT */}
              {form.voucherType === "MAX_CAP_PERCENT_DISCOUNT" && (
                <>
                  <div className="form-group">
                    <label className="form-label">Phần trăm giảm giá</label>
                    <div className="form-input-wrapper">
                      <input
                        className="form-input"
                        type="number"
                        name="discountPercent"
                        value={form.discountPercent}
                        onChange={handleChange}
                        placeholder="20"
                        min="1"
                        max="100"
                      />
                      <span className="form-input-suffix">%</span>
                    </div>
                    {errors.discountPercent && (
                      <span className="form-error">
                        {errors.discountPercent}
                      </span>
                    )}
                  </div>
                  <div className="form-group">
                    <label className="form-label">Giảm tối đa (VNĐ)</label>
                    <input
                      className="form-input"
                      type="number"
                      name="maxDiscountAmount"
                      value={form.maxDiscountAmount}
                      onChange={handleChange}
                      placeholder="50000"
                      min="1"
                    />
                    {errors.maxDiscountAmount && (
                      <span className="form-error">
                        {errors.maxDiscountAmount}
                      </span>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* ===== Điều kiện áp dụng ===== */}
            <div className="form-section">
              <div className="form-section-title">Điều kiện áp dụng</div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Đơn tối thiểu (VNĐ)</label>
                <input
                  className="form-input"
                  type="number"
                  name="minimumOrderAmount"
                  value={form.minimumOrderAmount}
                  onChange={handleChange}
                  placeholder="0"
                  min="0"
                />
              </div>
              <div className="form-group">
                <label className="form-label">Giới hạn sử dụng</label>
                <input
                  className="form-input"
                  type="number"
                  name="usageLimit"
                  value={form.usageLimit}
                  onChange={handleChange}
                  placeholder="100"
                  min="1"
                />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Ngày bắt đầu</label>
                <input
                  className="form-input"
                  type="datetime-local"
                  name="startTime"
                  value={form.startTime}
                  onChange={handleChange}
                />
                {errors.startTime && (
                  <span className="form-error">{errors.startTime}</span>
                )}
              </div>
              <div className="form-group">
                <label className="form-label">Ngày kết thúc</label>
                <input
                  className="form-input"
                  type="datetime-local"
                  name="endTime"
                  value={form.endTime}
                  onChange={handleChange}
                />
                {errors.endTime && (
                  <span className="form-error">{errors.endTime}</span>
                )}
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="modal-footer">
            <button
              type="button"
              className="btn-modal-cancel"
              onClick={onClose}
            >
              Huỷ
            </button>
            <button
              type="submit"
              className="btn-modal-save"
              disabled={saving}
            >
              {saving
                ? "Đang lưu..."
                : isEditing
                ? "Cập nhật"
                : "Tạo Mã giảm giá"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
