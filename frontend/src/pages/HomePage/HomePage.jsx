import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import "./HomePage.css";

import { getHomeMovies } from "../../services/movieService.js";

import Header from "../../components/layout/Header";
import Footer from "../../components/layout/Footer";
import MovieCarousel from "../../components/movie/MovieCarousel";
import { getRecommendations, getPopularRecommendations, recordMovieInteraction } from "../../services/preferenceService";

export default function HomePage() {
  const [nowShowing, setNowShowing] = useState([]);
  const [comingSoon, setComingSoon] = useState([]);
  const [loading, setLoading] = useState(true);
  const [recommended, setRecommended] = useState(null);
  const [recommendationError, setRecommendationError] = useState(false);
  const [retry, setRetry] = useState(0);

  const token = localStorage.getItem("token");
  const userStr = localStorage.getItem("user");
  let user = null;
  if (token && userStr) {
    try {
      user = JSON.parse(userStr);
    } catch (e) {
      // ignore
    }
  }
  const isLoggedIn = Boolean(token && user);
  useEffect(() => {
    let active = true;
    const request = token && user?.role === "CUSTOMER" ? getRecommendations : getPopularRecommendations;
    request().then(({ data }) => active && setRecommended(data))
      .catch(() => active && setRecommendationError(true));
    return () => { active = false; };
  }, [token, user?.role, retry]);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const { data } = await getHomeMovies();
        setNowShowing(data.nowShowing ?? []);
        setComingSoon(data.comingSoon ?? []);
      } catch (err) {
        console.error("Failed to load movies:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  return (
    <div className="home-page cinema-home">
      <Header />

      <section className="cinema-hero">
        <div className="cinema-hero-overlay" />
        <div className="container position-relative">
          <div className="cinema-hero-content">
            <span className="cinema-hero-tag">Chào mừng đến CINEMAX</span>
            <h1 className="cinema-hero-title">
              Trải nghiệm điện ảnh
              <span className="text-gold"> đỉnh cao</span>
            </h1>
            <p className="cinema-hero-desc">
              Khám phá những bộ phim bom tấn đang chiếu và sắp ra mắt tại hệ
              thống rạp CINEMAX.
            </p>
          </div>
        </div>
      </section>

      <main className="container cinema-main">
        {recommendationError ? <section role="alert"><p>Không tải được gợi ý phim.</p>
          <button onClick={() => { setRecommendationError(false); setRecommended(null); setRetry(n => n + 1); }}>Thử lại</button>
        </section> : recommended === null ? <p role="status">Đang tải gợi ý phim...</p> : (
          <MovieCarousel title={user?.role === "CUSTOMER" ? "Phim dành cho bạn" : "Phim phổ biến"} movies={recommended}
            onMovieClick={user?.role === "CUSTOMER" ? id => { recordMovieInteraction(id, "RECOMMENDATION").catch(() => {}); } : undefined}
            emptyMessage="Chưa có phim phù hợp đang mở bán." />
        )}
        {loading ? (
          <>
            <div className="carousel-skeleton-section">
              <div className="carousel-skeleton-title" />
              <div className="carousel-skeleton-track">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="carousel-skeleton-card" />
                ))}
              </div>
            </div>
            <div className="carousel-skeleton-section">
              <div className="carousel-skeleton-title" />
              <div className="carousel-skeleton-track">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={`soon-${i}`} className="carousel-skeleton-card" />
                ))}
              </div>
            </div>
          </>
        ) : (
          <>
            <MovieCarousel
              title="Phim đang chiếu"
              movies={nowShowing}
              emptyMessage="Hiện chưa có phim đang chiếu."
            />

            <MovieCarousel
              title="Phim sắp chiếu"
              movies={comingSoon}
              emptyMessage="Chưa có phim sắp chiếu."
            />
          </>
        )}
      </main>

      {!isLoggedIn && (
        <section className="cinema-promo">
          <div className="container text-center">
            <h2 className="promo-title">Đặt vé ngay hôm nay</h2>
            <p className="promo-desc">
              Chọn phim yêu thích và trải nghiệm không gian rạp chiếu hiện đại.
            </p>
            <Link to="/login" className="btn btn-cinema btn-lg">
              Đăng nhập để đặt vé
            </Link>
          </div>
        </section>
      )}

      <Footer />
    </div>
  );
}
