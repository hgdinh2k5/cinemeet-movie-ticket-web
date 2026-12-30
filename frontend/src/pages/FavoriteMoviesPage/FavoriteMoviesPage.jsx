import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Header from "../../components/layout/Header";
import Footer from "../../components/layout/Footer";
import UiIcon from "../../components/common/UiIcon";
import FilmCard from "../../components/movie/FilmCard";
import favoriteService from "../../services/favoriteService";
import { notify } from "../../utils/feedback";
import "./FavoriteMoviesPage.css";

export default function FavoriteMoviesPage() {
  const [favorites, setFavorites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [deletingId, setDeletingId] = useState(null);
  useEffect(() => {
    let active = true; setLoading(true); setError("");
    favoriteService.getFavorites().then(data => { if (active) setFavorites(Array.isArray(data) ? data : []); })
      .catch(err => { if (active) setError(err.response?.data?.message || "Không tải được phim yêu thích. Vui lòng thử lại."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [retry]);
  const remove = async (movie) => {
    if (deletingId) return;
    setDeletingId(movie.id);
    try {
      await favoriteService.removeFavorite(movie.id);
      setFavorites(prev => prev.filter(item => item.id !== movie.id));
      notify(`Đã bỏ lưu phim “${movie.title}”.`, { tone: "success" });
    } catch (err) { notify(err.response?.data?.message || "Chưa bỏ lưu được phim. Vui lòng thử lại.", { tone: "error" }); }
    finally { setDeletingId(null); }
  };
  return <div className="cx-page cx-favorites-page"><Header />
    <main className="cx-container cx-library-main"><header className="cx-library-heading">
      <div><span className="cx-eyebrow"><UiIcon name="heart" /> BỘ SƯU TẬP RIÊNG CỦA BẠN</span><h1>Phim yêu thích</h1><p>Những bộ phim bạn muốn xem, luôn ở ngay đây.</p></div>
      <Link to="/movies" className="cx-button cx-button-secondary">Khám phá thêm <UiIcon name="arrow" /></Link></header>
      {!loading && !error && favorites.length > 0 && <div className="cx-favorites-summary"><h2>Phim đã lưu</h2><span>{favorites.length} bộ phim</span></div>}
      {loading ? <div className="cx-state" role="status"><UiIcon name="heart" /><p>Đang tải bộ sưu tập của bạn...</p></div> : error ?
        <div className="cx-state" role="alert"><h3>Chưa tải được bộ sưu tập</h3><p>{error}</p><button className="cx-button" onClick={() => setRetry(n => n + 1)}>Thử lại</button></div> : favorites.length ?
          <div className="cx-favorites-grid">{favorites.map(movie => <FilmCard key={movie.id} movie={movie} footerAction={
            <button type="button" className="cx-film-remove" disabled={Boolean(deletingId)} aria-label={`Bỏ lưu phim ${movie.title}`} onClick={() => remove(movie)}><UiIcon name="trash" />{deletingId === movie.id ? "Đang bỏ lưu..." : "Bỏ yêu thích"}</button>} />)}</div> :
          <div className="cx-state cx-library-empty"><span className="cx-library-empty-icon"><UiIcon name="heart" /></span><h2>Bộ sưu tập chờ phim đầu tiên</h2>
            <p>Bấm yêu thích ở trang chi tiết phim để lưu lại những bộ phim bạn quan tâm.</p><Link to="/movies" className="cx-button cx-button-primary">Khám phá phim <UiIcon name="arrow" /></Link></div>}
    </main><Footer /></div>;
}
