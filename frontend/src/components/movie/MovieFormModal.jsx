import { useState, useEffect } from "react";
import {
  createAdminMovie,
  updateAdminMovie,
  getAdminMovieById,
} from "../../services/movieAdminService";
import { getGenres } from "../../services/genreService";
import { uploadImage, uploadVideo } from "../../services/uploadService";
import TagInput from "../common/TagInput";
import MultiSelect from "../common/MultiSelect";
import { getApiErrorMessage } from "../../utils/apiError";
import {
  getPosterUrl,
  getTrailerMedia,
  getAdminDisplayStatus,
} from "../../utils/movieUtils";
import {
  COUNTRY_OPTIONS,
  LANGUAGE_OPTIONS,
  AGE_RATING_OPTIONS,
  STATUS_OPTIONS,
} from "../../constants/movieFormConstants";
import "./MovieFormModal.css";

const INITIAL_FORM = {
  title: "",
  englishTitle: "",
  description: "",
  posterUrl: "",
  bannerUrl: "",
  trailerUrl: "",
  duration: "",
  releaseDate: "",
  country: "",
  language: "",
  genreIds: [],
  directorNames: [],
  actorNames: [],
  ageRestriction: "",
  status: "COMING_SOON",
};

const MAX_IMAGE_SIZE = 10 * 1024 * 1024;
const MAX_VIDEO_SIZE = 100 * 1024 * 1024;

function extractMediaFileName(url, fallback) {
  if (!url) return "";
  try {
    const cleanPath = url.split("?")[0];
    const segment = cleanPath.substring(cleanPath.lastIndexOf("/") + 1);
    return decodeURIComponent(segment) || fallback;
  } catch {
    return fallback;
  }
}

export default function MovieFormModal({ movie, onClose, onSuccess }) {
  const isEditing = !!movie;
  const [form, setForm] = useState(INITIAL_FORM);
  const [fileNames, setFileNames] = useState({
    posterUrl: "",
    bannerUrl: "",
    trailerUrl: "",
  });
  const [genreOptions, setGenreOptions] = useState([]);
  const [loadingGenres, setLoadingGenres] = useState(true);
  const [loadingMovie, setLoadingMovie] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingField, setUploadingField] = useState(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    const fetchGenres = async () => {
      try {
        setLoadingGenres(true);
        const res = await getGenres();
        setGenreOptions(res.data || []);
      } catch (err) {
        setErrors((prev) => ({
          ...prev,
          submit: getApiErrorMessage(err, "Không thể tải danh sách thể loại"),
        }));
      } finally {
        setLoadingGenres(false);
      }
    };
    fetchGenres();
  }, []);

  useEffect(() => {
    if (!movie?.id) return;

    const fetchMovieDetail = async () => {
      try {
        setLoadingMovie(true);
        const res = await getAdminMovieById(movie.id);
        const data = res.data;
        setForm({
          title: data.title || "",
          englishTitle: data.englishTitle || "",
          description: data.description || "",
          posterUrl: data.posterUrl || "",
          bannerUrl: data.bannerUrl || "",
          trailerUrl: data.trailerUrl || "",
          duration: data.duration ?? "",
          releaseDate: data.releaseDate || "",
          country: data.country || "",
          language: data.language || "",
          genreIds: data.genreIds || [],
          directorNames: data.directorNames || [],
          actorNames: data.actorNames || [],
          ageRestriction: data.ageRestriction || "",
          status: getAdminDisplayStatus(data.status),
        });
      } catch (err) {
        setErrors((prev) => ({
          ...prev,
          submit: getApiErrorMessage(err, "Không thể tải thông tin phim"),
        }));
      } finally {
        setLoadingMovie(false);
      }
    };

    fetchMovieDetail();
  }, [movie]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: null, submit: null }));
    }
  };

  const handleClearMedia = (fieldName) => {
    setForm((prev) => ({ ...prev, [fieldName]: "" }));
    setFileNames((prev) => ({ ...prev, [fieldName]: "" }));
    if (errors[fieldName]) {
      setErrors((prev) => ({ ...prev, [fieldName]: null, submit: null }));
    }
  };

  const handleImageUpload = async (fieldName, e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setErrors((prev) => ({
        ...prev,
        [fieldName]: "Vui lòng chọn tệp hình ảnh hợp lệ (JPG, PNG, WebP...)",
      }));
      e.target.value = "";
      return;
    }

    if (file.size > MAX_IMAGE_SIZE) {
      setErrors((prev) => ({
        ...prev,
        [fieldName]: "Ảnh tải lên vượt quá giới hạn 10MB",
      }));
      e.target.value = "";
      return;
    }

    setUploadingField(fieldName);
    setErrors((prev) => ({ ...prev, [fieldName]: null, submit: null }));
    try {
      const res = await uploadImage(file);
      const url = res.data?.url;
      if (!url) {
        throw new Error("Không nhận được URL ảnh từ máy chủ");
      }
      setForm((prev) => ({ ...prev, [fieldName]: url }));
      setFileNames((prev) => ({ ...prev, [fieldName]: file.name }));
    } catch (err) {
      setErrors((prev) => ({
        ...prev,
        [fieldName]: getApiErrorMessage(err, "Không thể tải ảnh lên"),
      }));
    } finally {
      e.target.value = "";
      setUploadingField(null);
    }
  };

  const handleVideoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("video/")) {
      setErrors((prev) => ({
        ...prev,
        trailerUrl: "Vui lòng chọn tệp video hợp lệ (MP4, WebM, MOV...)",
      }));
      e.target.value = "";
      return;
    }

    if (file.size > MAX_VIDEO_SIZE) {
      setErrors((prev) => ({
        ...prev,
        trailerUrl: "Video tải lên vượt quá giới hạn 100MB",
      }));
      e.target.value = "";
      return;
    }

    setUploadingField("trailerUrl");
    setUploadProgress(0);
    setErrors((prev) => ({ ...prev, trailerUrl: null, submit: null }));
    try {
      const res = await uploadVideo(file, (percent) => setUploadProgress(percent));
      const url = res.data?.url;
      if (!url) {
        throw new Error("Không nhận được URL video từ máy chủ");
      }
      setForm((prev) => ({ ...prev, trailerUrl: url }));
      setFileNames((prev) => ({ ...prev, trailerUrl: file.name }));
    } catch (err) {
      setErrors((prev) => ({
        ...prev,
        trailerUrl: getApiErrorMessage(err, "Không thể tải video lên"),
      }));
    } finally {
      e.target.value = "";
      setUploadingField(null);
      setUploadProgress(0);
    }
  };

  const validate = () => {
    const errs = {};

    if (!form.title.trim()) errs.title = "Tên phim không được để trống";
    if (!form.posterUrl.trim()) errs.posterUrl = "Vui lòng tải lên ảnh áp phích từ máy";
    if (!form.genreIds || form.genreIds.length === 0) {
      errs.genreIds = "Vui lòng chọn ít nhất một thể loại";
    }
    if (!form.duration || Number(form.duration) <= 0) {
      errs.duration = "Thời lượng phải lớn hơn 0";
    }
    if (!form.releaseDate) errs.releaseDate = "Ngày khởi chiếu không được để trống";
    if (!form.status) errs.status = "Vui lòng chọn trạng thái";

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    const payload = {
      title: form.title.trim(),
      englishTitle: form.englishTitle.trim() || null,
      description: form.description.trim() || null,
      posterUrl: form.posterUrl.trim(),
      bannerUrl: form.bannerUrl.trim() || null,
      trailerUrl: form.trailerUrl.trim() || null,
      duration: Number(form.duration),
      releaseDate: form.releaseDate,
      country: form.country || null,
      language: form.language || null,
      genreIds: form.genreIds,
      directorNames: form.directorNames,
      actorNames: form.actorNames,
      ageRestriction: form.ageRestriction || null,
      status: form.status,
    };

    setSaving(true);
    try {
      if (isEditing) {
        await updateAdminMovie(movie.id, payload);
        onSuccess("Cập nhật phim thành công!");
      } else {
        await createAdminMovie(payload);
        onSuccess("Thêm phim mới thành công!");
      }
    } catch (err) {
      setErrors((prev) => ({
        ...prev,
        submit: getApiErrorMessage(err, "Không thể lưu phim"),
      }));
    } finally {
      setSaving(false);
    }
  };

  const posterPreview = getPosterUrl(form.posterUrl);
  const trailerMedia = getTrailerMedia(form.trailerUrl);
  const isLoading = loadingGenres || loadingMovie;
  const isUploading = Boolean(uploadingField);

  return (
    <div className="movie-modal-overlay" onClick={onClose}>
      <div className="movie-modal" onClick={(e) => e.stopPropagation()}>
        <div className="movie-modal-header">
          <h2>{isEditing ? "Chỉnh sửa phim" : "Thêm phim mới"}</h2>
          <button type="button" className="movie-modal-close" onClick={onClose}>
            ✕
          </button>
        </div>

        {isLoading ? (
          <div className="movie-modal-loading">
            <div className="movie-loading-spinner" />
            <p>Đang tải dữ liệu...</p>
          </div>
        ) : (
          <form className="movie-modal-form" onSubmit={handleSubmit}>
            <div className="movie-form-grid">
              <div className="movie-form-main">
                <p className="form-section-title">Thông tin cơ bản</p>

                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label" htmlFor="title">
                      Tên phim *
                    </label>
                    <input
                      id="title"
                      name="title"
                      className={`form-input ${errors.title ? "error" : ""}`}
                      value={form.title}
                      onChange={handleChange}
                      placeholder="Nhập tên phim"
                    />
                    {errors.title && (
                      <span className="form-error">{errors.title}</span>
                    )}
                  </div>

                  <div className="form-group">
                    <label className="form-label" htmlFor="englishTitle">
                      Tên tiếng Anh
                    </label>
                    <input
                      id="englishTitle"
                      name="englishTitle"
                      className="form-input"
                      value={form.englishTitle}
                      onChange={handleChange}
                      placeholder="Tên phim bằng tiếng Anh"
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="description">
                    Mô tả
                  </label>
                  <textarea
                    id="description"
                    name="description"
                    className="form-input form-textarea"
                    rows={4}
                    value={form.description}
                    onChange={handleChange}
                    placeholder="Mô tả nội dung phim..."
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Ảnh áp phích (Poster) *</label>
                  <div className={`media-upload-box ${errors.posterUrl ? "error" : ""}`}>
                    <div className="media-upload-info">
                      <span className="media-upload-status">
                        {uploadingField === "posterUrl"
                          ? "Đang tải ảnh áp phích lên..."
                          : form.posterUrl
                          ? fileNames.posterUrl ||
                            extractMediaFileName(form.posterUrl, "Đã tải ảnh áp phích")
                          : "Chưa chọn ảnh áp phích (JPG, PNG, WebP · tối đa 10MB)"}
                      </span>
                    </div>
                    <div className="media-upload-actions">
                      <label
                        className={`btn-upload-image ${isUploading || saving ? "disabled" : ""}`}
                      >
                        <input
                          type="file"
                          accept="image/*"
                          hidden
                          disabled={isUploading || saving}
                          onChange={(e) => handleImageUpload("posterUrl", e)}
                        />
                        {uploadingField === "posterUrl"
                          ? "Đang tải..."
                          : form.posterUrl
                          ? "Đổi ảnh"
                          : "Chọn ảnh từ máy"}
                      </label>
                      {form.posterUrl && (
                        <button
                          type="button"
                          className="btn-clear-trailer"
                          disabled={isUploading || saving}
                          onClick={() => handleClearMedia("posterUrl")}
                        >
                          Xóa
                        </button>
                      )}
                    </div>
                  </div>
                  {errors.posterUrl && (
                    <span className="form-error">{errors.posterUrl}</span>
                  )}
                </div>

                <div className="form-group">
                  <label className="form-label">Ảnh bìa (Banner)</label>
                  <div className={`media-upload-box ${errors.bannerUrl ? "error" : ""}`}>
                    <div className="media-upload-info">
                      <span className="media-upload-status">
                        {uploadingField === "bannerUrl"
                          ? "Đang tải ảnh bìa lên..."
                          : form.bannerUrl
                          ? fileNames.bannerUrl ||
                            extractMediaFileName(form.bannerUrl, "Đã tải ảnh bìa")
                          : "Chưa chọn ảnh bìa (tỷ lệ ngang 16:9 · tối đa 10MB)"}
                      </span>
                    </div>
                    <div className="media-upload-actions">
                      <label
                        className={`btn-upload-image ${isUploading || saving ? "disabled" : ""}`}
                      >
                        <input
                          type="file"
                          accept="image/*"
                          hidden
                          disabled={isUploading || saving}
                          onChange={(e) => handleImageUpload("bannerUrl", e)}
                        />
                        {uploadingField === "bannerUrl"
                          ? "Đang tải..."
                          : form.bannerUrl
                          ? "Đổi ảnh"
                          : "Chọn ảnh từ máy"}
                      </label>
                      {form.bannerUrl && (
                        <button
                          type="button"
                          className="btn-clear-trailer"
                          disabled={isUploading || saving}
                          onClick={() => handleClearMedia("bannerUrl")}
                        >
                          Xóa
                        </button>
                      )}
                    </div>
                  </div>
                  {errors.bannerUrl && (
                    <span className="form-error">{errors.bannerUrl}</span>
                  )}
                </div>

                <div className="form-group">
                  <label className="form-label">Video đoạn giới thiệu (Trailer)</label>
                  <div className={`media-upload-box ${errors.trailerUrl ? "error" : ""}`}>
                    <div className="media-upload-info">
                      <span className="media-upload-status">
                        {uploadingField === "trailerUrl"
                          ? `Đang tải video lên... ${uploadProgress}%`
                          : form.trailerUrl
                          ? fileNames.trailerUrl ||
                            (trailerMedia?.type === "youtube"
                              ? "Đoạn giới thiệu hiện tại (YouTube)"
                              : extractMediaFileName(form.trailerUrl, "Đã tải video giới thiệu"))
                          : "Chưa chọn video giới thiệu (MP4, WebM, MOV · tối đa 100MB)"}
                      </span>
                      {uploadingField === "trailerUrl" && (
                        <div className="media-upload-progress">
                          <div
                            className="media-upload-progress-bar"
                            style={{ width: `${uploadProgress}%` }}
                          />
                        </div>
                      )}
                    </div>
                    <div className="media-upload-actions">
                      <label
                        className={`btn-upload-image ${isUploading || saving ? "disabled" : ""}`}
                      >
                        <input
                          type="file"
                          accept="video/mp4,video/webm,video/quicktime,video/*"
                          hidden
                          disabled={isUploading || saving}
                          onChange={handleVideoUpload}
                        />
                        {uploadingField === "trailerUrl"
                          ? `${uploadProgress}%`
                          : form.trailerUrl
                          ? "Đổi video"
                          : "Chọn video từ máy"}
                      </label>
                      {form.trailerUrl && (
                        <button
                          type="button"
                          className="btn-clear-trailer"
                          disabled={isUploading || saving}
                          onClick={() => handleClearMedia("trailerUrl")}
                        >
                          Xóa
                        </button>
                      )}
                    </div>
                  </div>
                  {errors.trailerUrl && (
                    <span className="form-error">{errors.trailerUrl}</span>
                  )}
                </div>

                <p className="form-section-title">Thông tin khác</p>

                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label" htmlFor="duration">
                      Thời lượng (phút) *
                    </label>
                    <input
                      id="duration"
                      name="duration"
                      type="number"
                      min="1"
                      className={`form-input ${errors.duration ? "error" : ""}`}
                      value={form.duration}
                      onChange={handleChange}
                      placeholder="120"
                    />
                    {errors.duration && (
                      <span className="form-error">{errors.duration}</span>
                    )}
                  </div>

                  <div className="form-group">
                    <label className="form-label" htmlFor="releaseDate">
                      Ngày khởi chiếu *
                    </label>
                    <input
                      id="releaseDate"
                      name="releaseDate"
                      type="date"
                      className={`form-input ${errors.releaseDate ? "error" : ""}`}
                      value={form.releaseDate}
                      onChange={handleChange}
                    />
                    {errors.releaseDate && (
                      <span className="form-error">{errors.releaseDate}</span>
                    )}
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label" htmlFor="country">
                      Quốc gia
                    </label>
                    <select
                      id="country"
                      name="country"
                      className="form-input"
                      value={form.country}
                      onChange={handleChange}
                    >
                      <option value="">-- Chọn quốc gia --</option>
                      {COUNTRY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="form-group">
                    <label className="form-label" htmlFor="language">
                      Ngôn ngữ
                    </label>
                    <select
                      id="language"
                      name="language"
                      className="form-input"
                      value={form.language}
                      onChange={handleChange}
                    >
                      <option value="">-- Chọn ngôn ngữ --</option>
                      {LANGUAGE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <MultiSelect
                  label="Thể loại *"
                  options={genreOptions}
                  value={form.genreIds}
                  onChange={(genreIds) => {
                    setForm((prev) => ({ ...prev, genreIds }));
                    if (errors.genreIds) {
                      setErrors((prev) => ({ ...prev, genreIds: null }));
                    }
                  }}
                  placeholder="Chọn thể loại từ danh sách"
                  error={errors.genreIds}
                />

                <TagInput
                  label="Đạo diễn"
                  tags={form.directorNames}
                  onChange={(directorNames) =>
                    setForm((prev) => ({ ...prev, directorNames }))
                  }
                  placeholder="Nhập tên đạo diễn, nhấn Enter"
                />

                <TagInput
                  label="Diễn viên"
                  tags={form.actorNames}
                  onChange={(actorNames) =>
                    setForm((prev) => ({ ...prev, actorNames }))
                  }
                  placeholder="Nhập tên diễn viên, nhấn Enter"
                />

                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label" htmlFor="ageRestriction">
                      Phân loại độ tuổi
                    </label>
                    <select
                      id="ageRestriction"
                      name="ageRestriction"
                      className="form-input"
                      value={form.ageRestriction}
                      onChange={handleChange}
                    >
                      <option value="">-- Chọn độ tuổi --</option>
                      {AGE_RATING_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="form-group">
                    <label className="form-label" htmlFor="status">
                      Trạng thái *
                    </label>
                    <select
                      id="status"
                      name="status"
                      className={`form-input ${errors.status ? "error" : ""}`}
                      value={form.status}
                      onChange={handleChange}
                    >
                      {STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    {errors.status && (
                      <span className="form-error">{errors.status}</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="movie-form-preview">
                <div className="preview-section">
                  <h3>Xem trước Áp phích</h3>
                  <div className="poster-preview-wrap">
                    <img
                      src={posterPreview}
                      alt="Xem trước áp phích"
                      className="poster-preview-img"
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = getPosterUrl("");
                      }}
                    />
                  </div>
                </div>

                {form.bannerUrl && (
                  <div className="preview-section">
                    <h3>Xem trước Ảnh bìa</h3>
                    <div className="banner-preview-wrap">
                      <img
                        src={form.bannerUrl}
                        alt="Xem trước ảnh bìa"
                        className="banner-preview-img"
                      />
                    </div>
                  </div>
                )}

                <div className="preview-section">
                  <h3>Xem trước đoạn giới thiệu</h3>
                  {trailerMedia?.type === "youtube" ? (
                    <div className="trailer-preview-wrap">
                      <iframe
                        src={trailerMedia.embedUrl}
                        title="Xem trước đoạn giới thiệu"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                      />
                    </div>
                  ) : trailerMedia?.type === "video" ? (
                    <div className="trailer-preview-wrap">
                      <video
                        key={trailerMedia.src}
                        src={trailerMedia.src}
                        controls
                        playsInline
                        preload="metadata"
                      />
                    </div>
                  ) : (
                    <p className="preview-hint">Chưa có đoạn giới thiệu</p>
                  )}
                </div>
              </div>
            </div>

            {errors.submit && (
              <div className="form-submit-error">{errors.submit}</div>
            )}

            <div className="movie-modal-actions">
              <button
                type="button"
                className="btn-cancel"
                onClick={onClose}
                disabled={saving}
              >
                Hủy
              </button>
              <button
                type="submit"
                className="btn-save"
                disabled={saving || isUploading}
              >
                {uploadingField === "trailerUrl"
                  ? `Đang tải video (${uploadProgress}%)...`
                  : isUploading
                  ? "Đang tải ảnh lên..."
                  : saving
                  ? "Đang lưu..."
                  : isEditing
                  ? "Cập nhật"
                  : "Thêm phim"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
