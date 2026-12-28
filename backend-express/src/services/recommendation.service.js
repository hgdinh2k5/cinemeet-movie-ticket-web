import Movie from '../models/Movie.js';
import Showtime from '../models/Showtime.js';
import Booking from '../models/Booking.js';
import Customer from '../models/Customer.js';
import ProfileCard from '../models/ProfileCard.js';
import MovieHistory from '../models/MovieHistory.js';
import { effectiveGenres } from './preference.service.js';

const normalize = s => String(s || '').trim().toLowerCase();
const split = s => String(s || '').split(',').map(normalize).filter(Boolean);

export function rankMovies(movies, { genres = [], interactions = [], booked = [], watchedIds = [], actors = [], directors = [], languages = [] } = {}) {
  const manual = new Set(genres.map(String));
  const watched = new Set([...booked.map(m => String(m._id)), ...watchedIds.map(String)]);
  const weights = new Map();
  for (const movie of [...interactions, ...booked]) {
    for (const genre of movie.genres || []) weights.set(String(genre), Math.min(3, (weights.get(String(genre)) || 0) + (movie.signalWeight ?? 1)));
  }
  const matches = (list, values) => split(list).some(v => values.map(normalize).includes(v));
  const ranked = movies.map(movie => {
    const ids = (movie.genres || []).map(String);
    const explicit = ids.filter(id => manual.has(id)).length / Math.max(ids.length, 1);
    const behavior = ids.reduce((sum, id) => sum + (weights.get(id) || 0), 0) / Math.max(ids.length * 3, 1);
    const extra = (Number(matches(movie.cast, actors)) + Number(matches(movie.director, directors)) + Number(matches(movie.language, languages))) / 3;
    const popularity = Math.min(1, Math.max(0, movie.popularity ?? (movie.averageRating || 0) / 10));
    const raw = 0.5 * explicit + 0.25 * behavior + 0.15 * extra + 0.1 * popularity - (watched.has(String(movie._id)) ? 0.35 : 0);
    const score = Math.max(0, Math.min(1, (raw + 0.35) / 1.35));
    return { movie, score, reason: explicit ? 'Dựa trên thể loại bạn yêu thích' : behavior || extra ? 'Dựa trên sở thích và tương tác' : 'Phim đang chiếu' };
  }).sort((a, b) => b.score - a.score || new Date(b.movie.releaseDate || 0) - new Date(a.movie.releaseDate || 0));
  const result = [];
  const counts = new Map();
  while (ranked.length && result.length < 12) {
    const index = ranked.findIndex(({ movie }) => !(movie.genres || []).some(id => (counts.get(String(id)) || 0) >= 3));
    const [entry] = ranked.splice(index < 0 ? 0 : index, 1);
    result.push(entry);
    for (const id of entry.movie.genres || []) counts.set(String(id), (counts.get(String(id)) || 0) + 1);
  }
  return result;
}

export async function getRecommendations(email) {
  const available = await Showtime.distinct('movie', { startTime: { $gt: new Date() }, status: 'AVAILABLE' });
  const movies = await Movie.find({ _id: { $in: available }, status: 'NOW_SHOWING' }).lean();
  const popularity = await Booking.aggregate([
    { $match: { status: 'CONFIRMED', bookingDate: { $gte: new Date(Date.now() - 90 * 86400000) } } },
    { $group: { _id: '$showtime', count: { $sum: 1 } } },
    { $lookup: { from: Showtime.collection.name, localField: '_id', foreignField: '_id', as: 'show' } },
    { $unwind: '$show' },
    { $group: { _id: '$show.movie', count: { $sum: '$count' } } }
  ]);
  const counts = new Map(popularity.map(p => [String(p._id), p.count]));
  const maxCount = [...counts.values()].reduce((max, count) => Math.max(max, count), 1);
  for (const movie of movies) {
    const count = counts.get(String(movie._id)) || 0;
    const rating = Math.min(1, Math.max(0, (movie.averageRating || 0) / 10));
    const age = Math.max(0, (Date.now() - new Date(movie.releaseDate || 0).getTime()) / 86400000);
    movie.popularity = 0.65 * count / maxCount + 0.2 * rating + 0.15 * Math.exp(-age / 90);
  }
  let signals = {};
  if (email) {
    const customer = await Customer.findOne({ email }).lean();
    if (customer) {
      const [profile, bookings, histories] = await Promise.all([
        customer.profileCard ? ProfileCard.findById(customer.profileCard).lean() : null,
        Booking.find({ customer: customer._id, status: 'CONFIRMED' }).sort({ bookingDate: -1 }).limit(100).populate({ path: 'showtime', select: 'movie', populate: { path: 'movie', select: 'genres' } }).lean(),
        MovieHistory.find({ customer: customer._id }).sort({ watchedAt: -1 }).limit(100).populate('movie', 'genres').lean()
      ]);
      const interactionIds = (customer.preferenceInteractions || []).filter(x => Date.now() - new Date(x.at).getTime() < 90 * 86400000).map(x => x.movie);
      const interactionMovies = await Movie.find({ _id: { $in: interactionIds } }).select('genres').lean();
      const byId = new Map(interactionMovies.map(m => [String(m._id), m]));
      const interactions = (customer.preferenceInteractions || []).filter(x => byId.has(String(x.movie))).map(x => ({
        ...byId.get(String(x.movie)),
        signalWeight: (x.kind === 'SEARCH' ? 0.35 : x.kind === 'RECOMMENDATION' ? 1 : 0.7) *
          Math.exp(-Math.max(0, Date.now() - new Date(x.at).getTime()) / (30 * 86400000))
      }));
      signals = {
        genres: effectiveGenres(customer, profile),
        actors: customer.preferredActors || [], directors: customer.preferredDirectors || [], languages: customer.preferredLanguages || [],
        interactions: [...interactions, ...histories.filter(h => h.movie).map(h => ({
          ...h.movie,
          signalWeight: Math.exp(-Math.max(0, Date.now() - new Date(h.watchedAt).getTime()) / (90 * 86400000))
        }))],
        watchedIds: histories.map(h => h.movie?._id).filter(Boolean),
        booked: bookings.filter(b => b.showtime?.movie).map(b => ({
          ...b.showtime.movie,
          signalWeight: Math.exp(-Math.max(0, Date.now() - new Date(b.bookingDate).getTime()) / (90 * 86400000))
        })),
      };
    }
  }
  return rankMovies(movies, signals).map(({ movie: m, reason }) => ({
    id: String(m._id), title: m.title, posterUrl: m.images, duration: m.duration,
    releaseDate: m.releaseDate, ageRestriction: m.ageRating, status: m.status, reason
  }));
}

