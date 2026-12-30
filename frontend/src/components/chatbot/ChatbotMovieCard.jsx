import { useState } from 'react';
import UiIcon from '../common/UiIcon';
import { DEFAULT_POSTER, getPosterUrl } from '../../utils/movieUtils';

export default function ChatbotMovieCard({ card, onViewDetail, onBookMovie }) {
  const [imageFailed, setImageFailed] = useState(false);
  if (!card) return null;

  const canBook =
    card.status === 'NOW_SHOWING' && card.hasUpcomingShowtimes !== false;

  return (
    <article className="cb-movie-card">
      <button
        type="button"
        className="cb-movie-cover-button"
        onClick={() => onViewDetail(card.id)}
        aria-label={`Xem phim ${card.title}`}
      >
        <img
          src={imageFailed ? DEFAULT_POSTER : getPosterUrl(card.imageUrl)}
          alt={card.title}
          className="cb-movie-poster"
          loading="lazy"
          onError={() => setImageFailed(true)}
        />
      </button>
      <div className="cb-movie-info">
        <div className="cb-movie-title-row">
          <button
            type="button"
            className="cb-movie-title-button"
            onClick={() => onViewDetail(card.id)}
          >
            {card.title}
          </button>
          {card.ageRating ? (
            <span className="cb-age-badge">{card.ageRating}</span>
          ) : null}
        </div>
        {card.subtitle ? <p className="cb-movie-subtitle">{card.subtitle}</p> : null}
        {card.reason ? <p className="cb-movie-reason">{card.reason}</p> : null}
        {canBook ? (
          <div className="cb-movie-actions">
            <button
              type="button"
              className="cb-btn-primary"
              onClick={() => onBookMovie(card)}
            >
              <UiIcon name="ticket" />
              Đặt vé phim này
            </button>
          </div>
        ) : null}
      </div>
    </article>
  );
}
