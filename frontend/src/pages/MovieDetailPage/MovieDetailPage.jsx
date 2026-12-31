import authStorage from "../../utils/authStorage.js";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getMovieById } from "../../services/movieService";
import favoriteService from "../../services/favoriteService";
import { recordMovieInteraction } from "../../services/preferenceService";
import { notify } from "../../utils/feedback";
import { uniqueLabels } from "../../utils/displayLabels";
import { DEFAULT_POSTER, formatDate, formatDuration, getPosterUrl, getTrailerMedia,
  getAgeRatingLabel, MOVIE_STATUS_LABELS } from "../../utils/movieUtils";
import Header from "../../components/layout/Header";
import Footer from "../../components/layout/Footer";
import UiIcon from "../../components/common/UiIcon";
import useDialogFocus from "../../hooks/useDialogFocus";
import "./MovieDetailPage.css";

export default function MovieDetailPage() {
  const { id } = useParams();
  const [movie, setMovie] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [trailerOpen, setTrailerOpen] = useState(false);
  const [thumbError, setThumbError] = useState(false);
  const [isFavorite, setIsFavorite] = useState(false);
  const [favLoading, setFavLoading] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true); setError(""); setTrailerOpen(false); setThumbError(false); setIsFavorite(false);
    getMovieById(id).then(({ data }) => { if (active) { setMovie(data); document.title = `${data.title} | CINEMAX`; } })
      .catch(() => { if (active) setError("Chưa tìm thấy phim hoặc không thể tải thông tin lúc này."); })
      .finally(() => { if (active) setLoading(false); });
    if (authStorage.getItem("token")) {
      favoriteService.checkFavorite(id).then((result) => { if (active) setIsFavorite(Boolean(result?.isFavorite)); }).catch(() => {});
      try { const user = JSON.parse(authStorage.getItem("user") || "null"); if (user?.role === "CUSTOMER") recordMovieInteraction(id).catch(() => {}); } catch { /* Public movie details remain available. */ }
    }
    return () => { active = false; };
  }, [id, retry]);
  const toggleFavorite = async () => {
    if (!authStorage.getItem("token")) { notify("Đăng nhập để lưu phim vào danh sách yêu thích."); return; }
    if (favLoading) return;
    setFavLoading(true);
    try {
      if (isFavorite) await favoriteService.removeFavorite(id); else await favoriteService.addFavorite(id);
      setIsFavorite(!isFavorite);
      notify(isFavorite ? "Đã bỏ lưu phim khỏi danh sách yêu thích." : "Đã lưu phim vào danh sách yêu thích.", { tone: "success" });
    } catch (failure) { notify(failure.response?.data?.message || "Chưa thể cập nhật phim yêu thích. Bạn thử lại nhé.", { tone: "error" }); }
    finally { setFavLoading(false); }
  };
  if (loading || error || !movie) return <div className="cx-page cx-detail-page"><Header /><main className="cx-container cx-detail-state"><div className="cx-state" role={error ? "alert" : "status"}>
    <UiIcon name="film" /><h2>{error ? "Phim chưa sẵn sàng" : "Đang mở câu chuyện của bạn…"}</h2><p>{error || "Đang tải thông tin phim."}</p>
    {error ? <div className="cx-detail-actions"><button type="button" className="cx-button cx-button-primary" onClick={() => setRetry((value) => value + 1)}>Thử lại</button><Link to="/movies" className="cx-button cx-button-secondary">Khám phá phim khác</Link></div> : null}
  </div></main><Footer /></div>;
  const genres = uniqueLabels(movie.genres);
  const trailerMedia = getTrailerMedia(movie.trailerUrl);
  const hasTrailer = Boolean(trailerMedia);
  const thumbnail = trailerMedia?.type === "youtube"
    ? (thumbError ? `https://img.youtube.com/vi/${trailerMedia.videoId}/hqdefault.jpg` : trailerMedia.thumbnailUrl)
    : getPosterUrl(movie.bannerUrl || movie.posterUrl);
  const ended = ["ENDED", "STOPPED"].includes(movie.status);
  const metadata = [
    ["Đạo diễn", movie.directorNames?.join(", ")], ["Diễn viên", movie.actorNames?.join(", ")],
    ["Quốc gia", movie.country], ["Ngôn ngữ", movie.language], ["Khởi chiếu", formatDate(movie.releaseDate)],
    ["Thời lượng", formatDuration(movie.duration)], ["Phân loại", movie.ageRestriction ? getAgeRatingLabel(movie.ageRestriction) : null],
  ].filter(([, value]) => value && value !== "—");
  return <div className="cx-page cx-detail-page"><Header />
    <section className="cx-detail-hero" style={{ backgroundImage: `url(${getPosterUrl(movie.bannerUrl || movie.posterUrl)})` }}>
      <div className="cx-container cx-detail-hero-inner"><nav className="cx-detail-breadcrumb" aria-label="Đường dẫn trang"><Link to="/">Trang chủ</Link><UiIcon name="right" /><Link to="/movies">Phim</Link><UiIcon name="right" /><span>{movie.title}</span></nav>
        <div className="cx-detail-hero-grid"><div className="cx-detail-poster"><img src={getPosterUrl(movie.posterUrl)} alt={movie.title}
          onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = DEFAULT_POSTER; }} /></div>
          <div className="cx-detail-heading"><span className="cx-eyebrow">{MOVIE_STATUS_LABELS[movie.status] || "ĐIỆN ẢNH TẠI CINEMAX"}</span><h1>{movie.title}</h1>
            {movie.englishTitle && movie.englishTitle !== movie.title ? <p className="cx-detail-original-title">{movie.englishTitle}</p> : null}
            <div className="cx-detail-facts">{movie.ageRestriction ? <span className="cx-detail-age">{movie.ageRestriction}</span> : null}<span><UiIcon name="clock" />{formatDuration(movie.duration)}</span><span><UiIcon name="calendar" />{formatDate(movie.releaseDate)}</span></div>
            {genres.length ? <div className="cx-detail-genres">{genres.map((genre) => <span key={genre}>{genre}</span>)}</div> : null}
            {movie.directorNames?.length ? <p className="cx-detail-director">Một bộ phim của <strong>{movie.directorNames.join(", ")}</strong></p> : null}
            <div className="cx-detail-actions">{!ended ? <Link to={`/booking/${movie.id}`} id="book-movie-now" data-testid="book-movie-now" className="cx-button cx-button-primary"><UiIcon name="ticket" />Chọn suất chiếu</Link> : <Link to="/movies" className="cx-button cx-button-primary">Khám phá phim khác</Link>}
              {hasTrailer ? <button type="button" className="cx-button cx-button-secondary" onClick={() => setTrailerOpen(true)}><UiIcon name="play" />Đoạn giới thiệu</button> : null}
              <button type="button" className={`cx-button cx-detail-favorite ${isFavorite ? "is-saved" : ""}`} onClick={toggleFavorite} disabled={favLoading} aria-pressed={isFavorite} aria-label={isFavorite ? "Bỏ lưu phim yêu thích" : "Lưu phim yêu thích"}><UiIcon name="heart" />{isFavorite ? "Đã lưu" : "Lưu phim"}</button></div>
          </div></div>
      </div>
    </section>
    <main className="cx-container cx-detail-main"><div className="cx-detail-story">
      <section className="cx-panel"><span className="cx-eyebrow">CÂU CHUYỆN TRÊN MÀN ẢNH</span><h2>Nội dung phim</h2><p className="cx-detail-description">{movie.description || "Nội dung phim đang được cập nhật."}</p></section>
      <section className="cx-panel"><div className="cx-detail-section-title"><h2>Đoạn giới thiệu</h2><span>Trước khi đèn rạp tắt</span></div>
        {hasTrailer ? <button type="button" className="cx-trailer-preview" onClick={() => setTrailerOpen(true)} aria-label={`Xem đoạn giới thiệu ${movie.title}`}>
          <img src={thumbnail} alt="" loading="lazy" onError={() => setThumbError(true)} /><span className="cx-trailer-play"><UiIcon name="play" /></span><span className="cx-trailer-label">Xem đoạn giới thiệu</span></button> :
          <div className="cx-state"><UiIcon name="film" /><p>Phim chưa có đoạn giới thiệu. Bạn có thể quay lại sau.</p></div>}
      </section>
    </div><aside className="cx-detail-aside"><section className="cx-panel"><span className="cx-eyebrow">ĐIỀU BẠN MUỐN BIẾT</span><h2>Thông tin bộ phim</h2><dl className="cx-detail-metadata">{metadata.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></section>
      <section className="cx-panel cx-detail-booking-note"><UiIcon name="ticket" /><h3>{ended ? "Một câu chuyện khác đang chờ." : "Dành một buổi cho điện ảnh."}</h3><p>{ended ? "Phim đã kết thúc chiếu. Cùng khám phá những tựa phim khác tại CINEMAX." : "Chọn suất chiếu, tìm vị trí bạn thích và tận hưởng bộ phim theo cách của mình."}</p>
        <Link to={ended ? "/movies" : `/booking/${movie.id}`} className="cx-button cx-button-primary">{ended ? "Khám phá phim" : "Xem suất chiếu"}<UiIcon name="arrow" /></Link></section>
    </aside></main>
    {trailerOpen && trailerMedia ? <TrailerDialog media={trailerMedia} title={movie.title} onClose={() => setTrailerOpen(false)} /> : null}<Footer />
  </div>;
}

function TrailerDialog({ media, title, onClose }) {
  const ref = useDialogFocus(true, onClose);
  useEffect(() => { const previous = document.body.style.overflow; document.body.style.overflow = "hidden"; return () => { document.body.style.overflow = previous; }; }, []);
  return <div className="cx-trailer-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section ref={ref} className="cx-trailer-dialog" role="dialog" aria-modal="true" aria-label={`Đoạn giới thiệu ${title}`}><header><span>{title}</span><button type="button" className="cx-icon-button" onClick={onClose} aria-label="Đóng đoạn giới thiệu"><UiIcon name="close" /></button></header>
      <div>
        {media.type === "youtube" ? (
          <iframe src={media.autoplayUrl} title={`Đoạn giới thiệu ${title}`} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen />
        ) : (
          <video src={media.src} controls autoPlay playsInline />
        )}
      </div></section>
  </div>;
}
