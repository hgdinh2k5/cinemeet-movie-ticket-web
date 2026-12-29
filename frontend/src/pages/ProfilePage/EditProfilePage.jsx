import authStorage from "../../utils/authStorage.js";
import { useEffect, useMemo, useRef, useState } from "react";
import { updateProfile, updateAvatar } from "../../services/customerService";
import { getGenres } from "../../services/genreService";
import { getProvinces, getDistrictsByProvinceCode, getWardsByDistrictCode } from "sub-vn";
import "./ProfilePage.css";
import "./ProfileEditor.css";

const MAX_AVATAR_SIZE = 15 * 1024 * 1024;
const ADDRESS_FIELDS = ["address", "ward", "district", "city", "country"];
const addressOf = (data) => Object.fromEntries(ADDRESS_FIELDS.map((field) =>
  [field, data?.currentLocation?.[field] || (field === "country" ? "Vietnam" : "")]));

export default function EditProfilePage({ data, onSave, onCancel }) {
  const [form, setForm] = useState(() => ({ ...addressOf(data), fullName: data?.fullName || "",
    age: data?.profileCard?.age || "", bio: data?.profileCard?.bio || "" }));
  const originalAddress = useRef(addressOf(data));
  const [addressExpanded, setAddressExpanded] = useState(false);
  const [genreOptions, setGenreOptions] = useState(data?.profileCard?.favoriteGenres ?? []);
  const [favoriteGenreIds, setFavoriteGenreIds] = useState(() =>
    (data?.profileCard?.favoriteGenreIds ?? data?.profileCard?.favoriteGenres?.map((genre) => genre.id) ?? []).map(String));
  const [loadingGenres, setLoadingGenres] = useState(true);
  const [genreError, setGenreError] = useState("");
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [saveError, setSaveError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [avatar, setAvatar] = useState(null);
  const [preview, setPreview] = useState(data?.profileCard?.avatarUrl || "");
  const [avatarError, setAvatarError] = useState("");
  const fileRef = useRef(null);
  const objectUrl = useRef(null);
  const [provinces] = useState(() => getProvinces());
  const province = provinces.find((item) => item.name === form.city);
  const districts = useMemo(() => province ? getDistrictsByProvinceCode(province.code) : [], [province]);
  const district = districts.find((item) => item.name === form.district);
  const wards = useMemo(() => district ? getWardsByDistrictCode(district.code) : [], [district]);
  const initials = form.fullName.trim().split(/\s+/).slice(-2).map((word) => word[0]).join("").toUpperCase() || "T";

  useEffect(() => {
    let active = true;
    getGenres().then(({ data: genres }) => { if (active) setGenreOptions(genres ?? []); })
      .catch(() => { if (active) setGenreError("Không tải được danh sách thể loại phim."); })
      .finally(() => { if (active) setLoadingGenres(false); });
    return () => { active = false; };
  }, []);
  useEffect(() => () => { if (objectUrl.current) URL.revokeObjectURL(objectUrl.current); }, []);

  const genreGroups = useMemo(() => {
    const groups = new Map();
    for (const genre of genreOptions) {
      const id = genre.id ?? genre._id;
      const name = genre.name?.trim().replace(/\s+/g, " ");
      if (!id || !name) continue;
      const key = name.normalize("NFC").toLocaleLowerCase("vi-VN");
      if (!groups.has(key)) groups.set(key, { key, name, ids: [] });
      groups.get(key).ids.push(String(id));
    }
    return [...groups.values()];
  }, [genreOptions]);
  const selectedGenreCount = genreGroups.filter((group) => group.ids.some((id) => favoriteGenreIds.includes(id))).length;

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => ({ ...current, [name]: "" }));
    setSaveError("");
  };
  const changeCity = (event) => setForm((current) => ({ ...current, city: event.target.value, district: "", ward: "" }));
  const changeDistrict = (event) => setForm((current) => ({ ...current, district: event.target.value, ward: "" }));
  const toggleGenre = (group) => setFavoriteGenreIds((current) => group.ids.some((id) => current.includes(id))
    ? current.filter((id) => !group.ids.includes(id)) : [...current, group.ids[0]]);

  const handleAvatarChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    event.target.value = "";
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setAvatarError("Vui lòng chọn ảnh JPG, PNG hoặc WEBP."); return;
    }
    if (file.size > MAX_AVATAR_SIZE) { setAvatarError("Ảnh đại diện không được vượt quá 15MB."); return; }
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = URL.createObjectURL(file);
    setAvatar(file); setPreview(objectUrl.current); setAvatarError(""); setSaveError("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (savingRef.current) return;
    const nextErrors = {};
    if (!form.fullName.trim()) nextErrors.fullName = "Vui lòng nhập tên hiển thị.";
    const age = form.age === "" ? 0 : Number(form.age);
    if (form.age !== "" && (!Number.isInteger(age) || age < 1 || age > 120)) nextErrors.age = "Nhập tuổi từ 1 đến 120, hoặc để trống.";
    if (Object.keys(nextErrors).length) { setFieldErrors(nextErrors); return; }
    savingRef.current = true; setSaving(true); setSaveError("");
    try {
      const payload = { fullName: form.fullName.trim(), profileCard: { age, bio: form.bio.trim(), favoriteGenreIds } };
      if (ADDRESS_FIELDS.some((field) => form[field] !== originalAddress.current[field])) {
        payload.currentLocation = Object.fromEntries(ADDRESS_FIELDS.map((field) => [field, form[field].trim()]));
      }
      if (avatar) await updateAvatar(avatar);
      const { data: savedProfile } = await updateProfile(payload);
      const nextName = savedProfile?.fullName ?? savedProfile?.name ?? payload.fullName;
      try {
        const stored = JSON.parse(authStorage.getItem("user") || "{}");
        authStorage.setItem("user", JSON.stringify({ ...stored, fullName: nextName }));
        window.dispatchEvent(new Event("user-updated"));
      } catch { /* Profile saving remains successful if browser storage is unavailable. */ }
      onSave?.(savedProfile);
    } catch (error) {
      setSaveError(error?.response?.data?.message ?? "Không lưu được hồ sơ. Thông tin bạn vừa nhập vẫn được giữ lại.");
    } finally { savingRef.current = false; setSaving(false); }
  };

  return <section className="profile-editor pe-editor" aria-labelledby="profile-editor-title">
    <header className="pe-header"><span>HỒ SƠ THÀNH VIÊN</span><h2 id="profile-editor-title">Một chút về bạn.</h2>
      <p>Cập nhật diện mạo, giới thiệu bản thân và chia sẻ gu điện ảnh của mình.</p></header>
    <form onSubmit={handleSubmit} noValidate>
      <fieldset disabled={saving} className="pe-form-main">
        <div className="pe-avatar-section"><div className="pe-avatar-preview">
          {preview ? <img src={preview} alt="Ảnh đại diện của bạn" onError={() => setPreview("")} /> : <span aria-hidden="true">{initials}</span>}
        </div><div className="pe-avatar-copy"><h3>Ảnh đại diện</h3><p id="profile-avatar-help">Một tấm ảnh để người bạn mới dễ nhận ra bạn.</p>
          <div className="pe-avatar-controls"><button type="button" className="pe-upload-button" onClick={() => fileRef.current?.click()}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M12 16V4m-4 4 4-4 4 4M4 15v5h16v-5" strokeLinecap="round" strokeLinejoin="round" /></svg>
            {preview ? "Đổi ảnh đại diện" : "Tải ảnh lên"}</button><span>JPG, PNG, WEBP · Tối đa 15MB</span></div>
          {avatar ? <p className="pe-file-name" title={avatar.name}>{avatar.name}</p> : null}
          <input ref={fileRef} data-testid="profile-avatar-input" className="pe-file-input" type="file" accept="image/jpeg,image/png,image/webp"
            aria-label="Chọn ảnh đại diện" aria-describedby="profile-avatar-help" onChange={handleAvatarChange} />
          {avatarError ? <p className="pe-field-error" role="alert">{avatarError}</p> : null}
        </div></div>
        <div className="pe-section"><div className="pe-section-heading"><h3>Thông tin cá nhân</h3><p>Để mọi người biết nên gọi bạn thế nào.</p></div>
          <div className="pe-fields-row"><div className="pe-field"><label htmlFor="profile-full-name">Tên hiển thị <span>*</span></label>
            <input id="profile-full-name" data-testid="profile-full-name" name="fullName" value={form.fullName} onChange={handleChange}
              maxLength={100} placeholder="Tên bạn muốn mọi người biết đến" autoComplete="name" aria-invalid={Boolean(fieldErrors.fullName)} />
            {fieldErrors.fullName ? <p className="pe-field-error" role="alert">{fieldErrors.fullName}</p> : null}</div>
            <div className="pe-field"><label htmlFor="profile-age">Tuổi <small>Không bắt buộc</small></label>
              <input id="profile-age" data-testid="profile-age" name="age" type="number" min="1" max="120" inputMode="numeric"
                value={form.age} onChange={handleChange} placeholder="Tuổi của bạn" aria-invalid={Boolean(fieldErrors.age)} />
              {fieldErrors.age ? <p className="pe-field-error" role="alert">{fieldErrors.age}</p> : null}</div></div>
          <div className="pe-field pe-bio-field"><label htmlFor="profile-bio">Đôi nét về bạn <small>{form.bio.length}/500</small></label>
            <textarea id="profile-bio" data-testid="profile-bio" name="bio" value={form.bio} onChange={handleChange} rows={4} maxLength={500}
              placeholder="Bạn thích những bộ phim nào? Một buổi xem phim lý tưởng với bạn là gì?" />
            <p className="pe-field-hint">Một vài dòng chân thành là khởi đầu cho cuộc trò chuyện thú vị.</p></div>
        </div>
        <div className="pe-section"><div className="pe-section-heading pe-genre-heading"><div><h3>Gu điện ảnh của bạn</h3>
          <p>Chọn những thể loại bạn muốn cùng người khác khám phá.</p></div><span>{selectedGenreCount} đã chọn</span></div>
          <div className="pe-genre-options">{genreGroups.map((group) => {
            const selected = group.ids.some((id) => favoriteGenreIds.includes(id));
            return <button key={group.key} type="button" aria-pressed={selected} className={selected ? "is-selected" : ""} onClick={() => toggleGenre(group)}>
              {selected ? <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="m3 8 3 3 7-7" strokeLinecap="round" strokeLinejoin="round" /></svg> : <span aria-hidden="true">+</span>}{group.name}</button>;
          })}</div>
          {loadingGenres && !genreGroups.length ? <p className="pe-field-hint" role="status">Đang tải thể loại phim…</p> : null}
          {genreError ? <p className="pe-field-error" role="alert">{genreError}</p> : null}
        </div>
        <details className="pe-contact-details" open={addressExpanded} onToggle={(event) => setAddressExpanded(event.currentTarget.open)}>
          <summary><span><strong>Thông tin liên hệ</strong><small>Địa chỉ bổ sung, không dùng để tìm kết nối CineMeet.</small></span><span className="pe-details-chevron" aria-hidden="true">⌄</span></summary>
          <div className="pe-contact-fields"><div className="pe-contact-grid">
            <div className="pe-field"><label htmlFor="profile-city">Tỉnh / Thành phố</label><select id="profile-city" data-testid="profile-city" name="city" value={form.city} onChange={changeCity}>
              <option value="">Chọn tỉnh, thành phố</option>{form.city && !province ? <option value={form.city}>{form.city}</option> : null}
              {provinces.map((item) => <option key={item.code} value={item.name}>{item.name}</option>)}</select></div>
            <div className="pe-field"><label htmlFor="profile-district">Quận / Huyện</label><select id="profile-district" data-testid="profile-district" name="district" value={form.district} onChange={changeDistrict} disabled={!form.city}>
              <option value="">Chọn quận, huyện</option>{form.district && !district ? <option value={form.district}>{form.district}</option> : null}
              {districts.map((item) => <option key={item.code} value={item.name}>{item.name}</option>)}</select></div>
            <div className="pe-field"><label htmlFor="profile-ward">Phường / Xã</label><select id="profile-ward" data-testid="profile-ward" name="ward" value={form.ward} onChange={handleChange} disabled={!form.district}>
              <option value="">Chọn phường, xã</option>{form.ward && !wards.some((item) => item.name === form.ward) ? <option value={form.ward}>{form.ward}</option> : null}
              {wards.map((item) => <option key={item.code} value={item.name}>{item.name}</option>)}</select></div>
            <div className="pe-field"><label htmlFor="profile-country">Quốc gia</label><input id="profile-country" value={form.country === "Vietnam" ? "Việt Nam" : form.country} readOnly /></div>
          </div><div className="pe-field"><label htmlFor="profile-address">Số nhà, tên đường</label><input id="profile-address" data-testid="profile-address" name="address" value={form.address} onChange={handleChange} placeholder="Ví dụ: 123 Nguyễn Huệ" autoComplete="street-address" /></div></div>
        </details>
      </fieldset>
      {saveError ? <p role="alert" className="pe-save-error">{saveError}</p> : null}
      <footer className="pe-actions"><p>Thông tin được cập nhật khi bạn lưu thay đổi.</p><div>
        {onCancel ? <button data-testid="profile-cancel" type="button" className="pe-cancel-button" onClick={onCancel} disabled={saving}>Quay lại</button> : null}
        <button data-testid="profile-save" type="submit" className="pe-save-button" disabled={saving}>{saving ? "Đang lưu hồ sơ…" : "Lưu thay đổi"}</button>
      </div></footer>
    </form>
  </section>;
}
