import authStorage from "../../utils/authStorage.js";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getHomeMovies } from "../../services/movieService.js";
import { getRecommendations, getPopularRecommendations, recordMovieInteraction } from "../../services/preferenceService";
import { DEFAULT_POSTER, formatDuration, getPosterUrl } from "../../utils/movieUtils";
import Header from "../../components/layout/Header";
import Footer from "../../components/layout/Footer";
import MovieCarousel from "../../components/movie/MovieCarousel";
import UiIcon from "../../components/common/UiIcon";
import "./HomePage.css";

export default function HomePage() {
  const [nowShowing, setNowShowing] = useState([]);
  const [comingSoon, setComingSoon] = useState([]);
  const [loading, setLoading] = useState(true);
  const [homeError, setHomeError] = useState("");
  const [homeRetry, setHomeRetry] = useState(0);
  const [recommended, setRecommended] = useState(null);
  const [recommendationError, setRecommendationError] = useState(false);
  const [retry, setRetry] = useState(0);
  const token = authStorage.getItem("token");
  let user = null;
  try { if (token) user = JSON.parse(authStorage.getItem("user") || "null"); } catch { /* A corrupt browser session does not block the public catalog. */ }
  const isCustomer = Boolean(token && user?.role === "CUSTOMER");
  useEffect(() => {
    let active = true;
    const request = isCustomer ? getRecommendations : getPopularRecommendations;
    request().then(({ data }) => { if (active) { setRecommended(data ?? []); setRecommendationError(false); } })
      .catch(() => { if (active) setRecommendationError(true); });
    return () => { active = false; };
  }, [token, isCustomer, retry]);
  useEffect(() => {
    let active = true;
    setLoading(true); setHomeError("");
    getHomeMovies().then(({ data }) => { if (active) { setNowShowing(data.nowShowing ?? []); setComingSoon(data.comingSoon ?? []); } })
      .catch(() => { if (active) setHomeError("Chưa tải được danh sách phim. Bạn thử lại nhé."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [homeRetry]);
  const featured = nowShowing[0] ?? recommended?.[0];
  const second = nowShowing[1] ?? comingSoon[0];
  const trackRecommendation = isCustomer ? (id) => { recordMovieInteraction(id, "RECOMMENDATION").catch(() => {}); } : undefined;
  return <div className="cx-page cx-home-page"><Header />
    <main className="cx-container cx-home-main">
      <section className="cx-home-hero"><div className="cx-home-intro"><span className="cx-eyebrow"><UiIcon name="film" />CHẠM VÀO ĐIỆN ẢNH</span>
        <h1>Bộ phim hay.<br /><span>Buổi xem đáng nhớ.</span></h1><p>Khám phá câu chuyện khiến bạn háo hức, chọn suất chiếu vừa ý và dành một buổi thật đẹp cho điện ảnh.</p>
        <div className="cx-home-hero-actions"><Link to="/movies" className="cx-button cx-button-primary">Khám phá phim <UiIcon name="arrow" /></Link>
          <Link to={isCustomer ? "/cinemeet" : "/bookings"} className="cx-button cx-button-secondary"><UiIcon name={isCustomer ? "heart" : "ticket"} />{isCustomer ? "Tìm bạn xem phim" : "Chọn suất chiếu"}</Link></div>
        <div className="cx-home-note"><span />Không gian điện ảnh của riêng bạn.</div>
      </div><div className="cx-home-visual" aria-label="Gợi ý phim hôm nay">
        {second ? <img className="cx-home-poster-back" src={getPosterUrl(second.posterUrl)} alt="" onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = DEFAULT_POSTER; }} /> : null}
        {featured ? <Link to={`/movies/${featured.id}`} className="cx-home-spotlight"><img src={getPosterUrl(featured.posterUrl)} alt={featured.title}
          onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = DEFAULT_POSTER; }} /><div><span>GỢI Ý HÔM NAY</span><strong>{featured.title}</strong><small>{formatDuration(featured.duration)} <UiIcon name="arrow" /></small></div></Link> :
          <div className="cx-home-visual-empty"><UiIcon name="film" /><span>{loading ? "Đang tìm câu chuyện tiếp theo…" : "Điện ảnh luôn có điều để chờ mong."}</span></div>}
      </div></section>
      {recommendationError ? <div className="cx-state" role="alert"><p>Chưa tải được gợi ý phim.</p><button type="button" className="cx-button cx-button-secondary" onClick={() => { setRecommendationError(false); setRecommended(null); setRetry((value) => value + 1); }}>Thử lại</button></div> :
        recommended === null ? <MovieShelfSkeleton /> : <MovieCarousel title={isCustomer ? "Dành riêng cho gu phim của bạn" : "Được khán giả quan tâm"} subtitle={isCustomer ? "Một vài gợi ý để bắt đầu buổi xem tiếp theo." : "Những câu chuyện được tìm kiếm và yêu thích."}
          movies={recommended} onMovieClick={trackRecommendation} emptyMessage="Chưa có gợi ý phù hợp đang mở bán." />}
      {homeError ? <div className="cx-state" role="alert"><p>{homeError}</p><button type="button" className="cx-button cx-button-secondary" onClick={() => setHomeRetry((value) => value + 1)}>Tải lại phim</button></div> : loading ? <MovieShelfSkeleton /> : <>
        <MovieCarousel title="Đang chiếu tại rạp" subtitle="Chọn một bộ phim. Dành thời gian cho điều bạn thích." movies={nowShowing} emptyMessage="Hiện chưa có phim đang chiếu." />
        <MovieCarousel title="Sắp bước lên màn ảnh" subtitle="Lưu lại những bộ phim bạn đang chờ đón." movies={comingSoon} emptyMessage="Chưa có lịch phim sắp chiếu." />
      </>}
      <section className="cx-home-connect"><span className="cx-home-connect-icon"><UiIcon name={isCustomer ? "heart" : "ticket"} /></span><div><span className="cx-eyebrow">MỘT BỘ PHIM · NHIỀU KẾT NỐI</span><h2>{isCustomer ? "Phim hay hơn khi có người cùng xem." : "Buổi xem tiếp theo, bắt đầu tại đây."}</h2><p>{isCustomer ? "Gặp một người cùng gu điện ảnh và cùng lên lịch một buổi xem." : "Đăng nhập để lưu phim yêu thích và theo dõi vé của bạn."}</p></div>
        <Link to={isCustomer ? "/cinemeet" : "/login"} className="cx-button cx-button-secondary">{isCustomer ? "Khám phá CineMeet" : "Đăng nhập"}<UiIcon name="arrow" /></Link></section>
    </main><Footer /></div>;
}

function MovieShelfSkeleton() {
  return <section className="cx-home-skeleton" role="status" aria-label="Đang tải danh sách phim"><span>Đang chuẩn bị những bộ phim cho bạn…</span>
    <div>{Array.from({ length: 5 }, (_, index) => <div key={index} />)}</div></section>;
}
