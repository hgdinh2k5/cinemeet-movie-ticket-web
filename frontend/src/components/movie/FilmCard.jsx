import { useState } from "react";
import { Link } from "react-router-dom";
import UiIcon from "../common/UiIcon";
import { DEFAULT_POSTER, formatDate, formatDuration, getPosterUrl } from "../../utils/movieUtils";
import { uniqueLabels } from "../../utils/displayLabels";
import "./FilmCard.css";

export default function FilmCard({ movie, onMovieClick, bookingLabel, footerAction }) {
  const [imageFailed, setImageFailed] = useState(false);
  const id = movie.id ?? movie._id;
  const genres = uniqueLabels(movie.genres ?? []);
  const ended = ["ENDED", "STOPPED"].includes(movie.status);
  return <article className="cx-film-card">
    <Link to={`/movies/${id}`} className="cx-film-link" draggable={false} onClick={() => onMovieClick?.(id)} aria-label={`Xem phim ${movie.title}`}>
      <div className="cx-film-poster"><img src={imageFailed ? DEFAULT_POSTER : getPosterUrl(movie.posterUrl || movie.image)}
        alt={movie.title} loading="lazy" decoding="async" draggable={false} onError={() => setImageFailed(true)} />
        {movie.ageRestriction ? <span className="cx-film-age">{movie.ageRestriction}</span> : null}
        {movie.status === "COMING_SOON" ? <span className="cx-film-status">Sắp chiếu</span> : null}
      </div>
      <div className="cx-film-copy"><h3 title={movie.title}>{movie.title}</h3>
        {movie.reason ? <p className="cx-film-reason">{movie.reason}</p> : null}
        <div className="cx-film-meta"><span><UiIcon name="clock" />{formatDuration(movie.duration)}</span><span>{formatDate(movie.releaseDate)}</span></div>
        {genres.length ? <p className="cx-film-genres">{genres.slice(0, 2).join(" · ")}</p> : null}
      </div>
    </Link>
    <div className="cx-film-footer">{ended ? <span className="cx-film-ended">Đã kết thúc chiếu</span> :
      <Link to={`/booking/${id}`} className="cx-button cx-button-primary" onClick={() => onMovieClick?.(id)}><UiIcon name="ticket" />{bookingLabel || (movie.status === "COMING_SOON" ? "Xem suất chiếu" : "Mua vé")}</Link>}{footerAction}</div>
  </article>;
}
