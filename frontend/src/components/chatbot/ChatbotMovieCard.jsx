import { DEFAULT_POSTER, getPosterUrl } from '../../utils/movieUtils';

export default function ChatbotMovieCard({ card, onViewDetail, onBookMovie }) {
  if (!card) return null;

  return (
    <div className="cb-movie-card">
      <img
        src={getPosterUrl(card.imageUrl)}
        alt={card.title}
        className="cb-movie-poster"
        onError={(e) => {
          e.currentTarget.src = DEFAULT_POSTER;
        }}
      />
      <div className="cb-movie-info">
        <div className="cb-movie-title-row">
          <h4 className="cb-movie-title" title={card.title}>
            {card.title}
          </h4>
          {card.ageRating && <span className="cb-age-badge">{card.ageRating}</span>}
        </div>
        {card.subtitle && <p className="cb-movie-subtitle">{card.subtitle}</p>}
        {card.reason && <p className="cb-movie-reason">{card.reason}</p>}
        <div className="cb-movie-actions">
          <button
            type="button"
            className="cb-btn-ghost"
            onClick={() => onViewDetail(card.id)}
          >
            Chi tiết
          </button>
          {card.status === 'NOW_SHOWING' && card.hasUpcomingShowtimes !== false && (
            <button
              type="button"
              className="cb-btn-primary"
              onClick={() => onBookMovie(card)}
            >
              Đặt vé
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
