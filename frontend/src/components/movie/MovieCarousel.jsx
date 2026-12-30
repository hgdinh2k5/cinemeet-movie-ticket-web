import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import FilmCard from "./FilmCard";
import UiIcon from "../common/UiIcon";
import "./MovieCarousel.css";

export default function MovieCarousel({ title, movies = [], emptyMessage, onMovieClick, subtitle }) {
  const trackRef = useRef(null);
  const drag = useRef({ active: false, moved: false, startX: 0, scrollLeft: 0 });
  const [dragging, setDragging] = useState(false);
  const scroll = (direction) => {
    const track = trackRef.current;
    if (track) track.scrollBy({ left: direction * Math.max(track.clientWidth * .8, 280),
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  const endDrag = () => { drag.current.active = false; setDragging(false); };
  return <section className="cx-carousel" aria-label={title}>
    <header className="cx-carousel-heading"><div><h2>{title}</h2>{subtitle ? <p>{subtitle}</p> : null}</div>
      <div className="cx-carousel-controls"><Link to="/movies">Xem tất cả <UiIcon name="arrow" /></Link>
        {movies.length > 3 ? <div><button type="button" className="cx-icon-button" aria-label={`Cuộn trái: ${title}`} onClick={() => scroll(-1)}><UiIcon name="left" /></button>
          <button type="button" className="cx-icon-button" aria-label={`Cuộn phải: ${title}`} onClick={() => scroll(1)}><UiIcon name="right" /></button></div> : null}</div>
    </header>
    {!movies.length ? <div className="cx-state"><UiIcon name="film" /><p>{emptyMessage || "Hiện chưa có phim để hiển thị."}</p></div> :
      <div ref={trackRef} className={`cx-carousel-track ${dragging ? "is-dragging" : ""}`}
        onMouseDown={(event) => { if (event.button !== 0) return; drag.current = { active: true, moved: false, startX: event.pageX, scrollLeft: trackRef.current.scrollLeft }; }}
        onMouseMove={(event) => { if (!drag.current.active) return; const delta = event.pageX - drag.current.startX;
          if (Math.abs(delta) > 6) { event.preventDefault(); drag.current.moved = true; setDragging(true); trackRef.current.scrollLeft = drag.current.scrollLeft - delta; } }}
        onMouseUp={endDrag} onMouseLeave={endDrag}
        onClickCapture={(event) => { if (drag.current.moved && event.detail > 0) { event.preventDefault(); event.stopPropagation(); } }}>
        {movies.map((movie) => <FilmCard key={movie.id ?? movie._id} movie={movie} onMovieClick={onMovieClick} />)}
      </div>}
  </section>;
}
