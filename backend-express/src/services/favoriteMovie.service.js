import FavoriteMovie from '../models/FavoriteMovie.js';
import Movie from '../models/Movie.js';
import User from '../models/User.js';
import { toMovieResponse } from './movie.service.js';
import ApiError from '../utils/apiError.util.js';

export const getFavorites = async (email) => {
  const user = await User.findOne({ email });
  if (!user) return [];

  const favorites = await FavoriteMovie.find({ user: user._id })
    .populate({ path: 'movie', populate: { path: 'genres' } })
    .sort({ createdAt: -1 });

  const validMovies = favorites.map((f) => f.movie).filter(Boolean);
  return Promise.all(validMovies.map(toMovieResponse));
};

export const addFavorite = async (email, movieId) => {
  const user = await User.findOne({ email });
  if (!user) {
    throw new ApiError(401, 'Vui lòng đăng nhập để thực hiện chức năng này');
  }

  const movie = await Movie.findById(movieId);
  if (!movie) {
    throw new ApiError(404, 'Không tìm thấy bộ phim yêu cầu');
  }

  const exists = await FavoriteMovie.exists({ user: user._id, movie: movieId });
  if (exists) {
    throw new ApiError(400, 'Phim đã có trong danh sách yêu thích.');
  }

  await FavoriteMovie.create({ user: user._id, movie: movieId });
};

export const removeFavorite = async (email, movieId) => {
  const user = await User.findOne({ email });
  if (!user) {
    throw new ApiError(401, 'Vui lòng đăng nhập');
  }
  await FavoriteMovie.deleteOne({ user: user._id, movie: movieId });
};

export const isFavorite = async (email, movieId) => {
  if (!email) return false;
  const user = await User.findOne({ email });
  if (!user) return false;
  return Boolean(await FavoriteMovie.exists({ user: user._id, movie: movieId }));
};