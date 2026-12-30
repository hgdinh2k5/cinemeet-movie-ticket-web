import Movie from '../models/Movie.js';
import Genre from '../models/Genre.js';
import Showtime from '../models/Showtime.js';
import MovieDate from '../models/MovieDate.js';
import Message from '../models/Message.js';
import Review from '../models/Review.js';
import MovieHistory from '../models/MovieHistory.js';
import Voucher from '../models/Voucher.js';
import { AgeRating, MovieStatus, Role, parseMovieStatus } from '../constants/enums.js';
import { movieSearchContext } from '../patterns/strategy/movieSearchStrategy.js';
import { buildDateRangeFilter } from '../utils/dateFilter.util.js';
import { evictSlowStatsCache } from './dashboard.service.js';
import ApiError from '../utils/apiError.util.js';

const YOUTUBE_URL_PATTERN =
  /^(https?:\/\/)?(www\.)?(youtube\.com\/(watch\?v=|embed\/|shorts\/)|youtu\.be\/)[\w-]{11}.*$/i;

const escapeRegex = (str) => String(str).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const trimToNull = (val) => (val && String(val).trim() ? String(val).trim() : null);

const joinNames = (names) => {
  if (!Array.isArray(names) || names.length === 0) return null;
  const joined = names
    .map((n) => String(n).trim())
    .filter(Boolean)
    .join(', ');
  return joined || null;
};

const splitNames = (val) => {
  if (!val || !String(val).trim()) return [];
  return String(val)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
};

export const hasRelatedData = async (movieId) => {
  const [st, md, msg, rev, mh, v] = await Promise.all([
    Showtime.exists({ movie: movieId }),
    MovieDate.exists({ movie: movieId }),
    Message.exists({ sharedMovie: movieId }),
    Review.exists({ movie: movieId }),
    MovieHistory.exists({ movie: movieId }),
    Voucher.exists({ applicableMovies: movieId }),
  ]);
  return Boolean(st || md || msg || rev || mh || v);
};

const toSummaryResponse = (movie) => ({
  id: movie._id.toString(),
  title: movie.title,
  posterUrl: movie.images || null,
  duration: movie.duration,
  releaseDate: movie.releaseDate ? movie.releaseDate.toISOString().split('T')[0] : null,
  ageRestriction: movie.ageRating || null,
  status: movie.status,
});

export const toMovieResponse = async (movie) => {
  const related = await hasRelatedData(movie._id);
  const genreList = Array.isArray(movie.genres) ? movie.genres : [];

  return {
    id: movie._id.toString(),
    title: movie.title,
    englishTitle: movie.englishTitle || null,
    description: movie.description || null,
    posterUrl: movie.images || null,
    bannerUrl: movie.banner || null,
    trailerUrl: movie.trailers || null,
    duration: movie.duration,
    releaseDate: movie.releaseDate ? movie.releaseDate.toISOString().split('T')[0] : null,
    country: movie.country || null,
    language: movie.language || null,
    genreIds: genreList.map((g) => (g._id ? g._id.toString() : g.toString())),
    genres: genreList.filter((g) => g && g.name).map((g) => g.name),
    directorNames: splitNames(movie.director),
    actorNames: splitNames(movie.cast),
    ageRestriction: movie.ageRating || null,
    status: movie.status,
    createdBy: movie.createdBy || null,
    createdAt: movie.createdAt || null,
    averageRating: movie.averageRating ?? 0,
    hasRelatedData: related,
    deletable: !related,
  };
};

export const getMovies = async ({ search, status, page = 0, size = 10, sortDirection = 'desc' }) => {
  const filter = {};
  if (status) {
    filter.status = parseMovieStatus(status);
  }
  if (search && search.trim()) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ title: regex }, { englishTitle: regex }, { director: regex }, { cast: regex }];
  }

  const pageNum = Math.max(0, Number(page) || 0);
  const pageSize = Math.max(1, Number(size) || 10);
  const sortOrder = String(sortDirection).toLowerCase() === 'asc' ? 1 : -1;

  const [totalElements, movies] = await Promise.all([
    Movie.countDocuments(filter),
    Movie.find(filter)
      .populate('genres')
      .sort({ releaseDate: sortOrder })
      .skip(pageNum * pageSize)
      .limit(pageSize),
  ]);

  const content = await Promise.all(movies.map(toMovieResponse));

  return {
    content,
    page: pageNum,
    size: pageSize,
    totalElements,
    totalPages: Math.ceil(totalElements / pageSize),
  };
};

export const searchMovies = async (query, user = null) => {
  const searchReq = { ...query };
  if (typeof searchReq.genreIds === 'string') {
    searchReq.genreIds = searchReq.genreIds
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (searchReq.status) {
    searchReq.status = parseMovieStatus(searchReq.status);
  }
  const wantsAdminContext = searchReq.adminContext === 'true' || searchReq.adminContext === true;
  searchReq.isAdminContext = wantsAdminContext && user?.role === Role.ADMIN;

  let sortByField = 'releaseDate';
  const rawSort = String(searchReq.sortBy || '').toLowerCase();
  if (rawSort === 'title' || rawSort === 'name') sortByField = 'title';
  else if (rawSort === 'rating') sortByField = 'averageRating';
  else if (rawSort === 'duration') sortByField = 'duration';

  const sortOrder = String(searchReq.sortDirection || 'desc').toLowerCase() === 'asc' ? 1 : -1;
  const pageNum = Math.max(0, Number(searchReq.page) || 0);
  const pageSize = Math.max(1, Number(searchReq.size) || 10);

  // Unify release date filtering via buildDateRangeFilter to avoid conflicting filters
  const rawReleaseFrom = searchReq.fromDate || searchReq.releaseFrom;
  const rawReleaseTo = searchReq.toDate || searchReq.releaseTo;
  delete searchReq.releaseFrom;
  delete searchReq.releaseTo;

  const mongoFilter = movieSearchContext.buildMongoQuery(searchReq);
  const releaseRange = buildDateRangeFilter(rawReleaseFrom, rawReleaseTo);
  if (releaseRange) {
    if (releaseRange.$gte && releaseRange.$lte && releaseRange.$gte > releaseRange.$lte) {
      throw new ApiError(400, 'Ngày bắt đầu không được lớn hơn ngày kết thúc');
    }
    mongoFilter.releaseDate = releaseRange;
  }

  const [totalElements, movies] = await Promise.all([
    Movie.countDocuments(mongoFilter),
    Movie.find(mongoFilter)
      .populate('genres')
      .sort({ [sortByField]: sortOrder })
      .skip(pageNum * pageSize)
      .limit(pageSize),
  ]);

  const content = await Promise.all(movies.map(toMovieResponse));

  return {
    content,
    page: pageNum,
    size: pageSize,
    totalElements,
    totalPages: Math.ceil(totalElements / pageSize),
  };
};

export const getMovieById = async (id) => {
  const movie = await Movie.findById(id).populate('genres');
  if (!movie) throw new ApiError(404, 'Không tìm thấy phim');
  return toMovieResponse(movie);
};

export const getMoviesByStatus = async (status) => {
  const parsedStatus = parseMovieStatus(status);
  if (!parsedStatus) {
    throw new ApiError(400, 'Trạng thái phim không được để trống');
  }
  const movies = await Movie.find({ status: parsedStatus }).sort({ releaseDate: -1 });
  return movies.map(toSummaryResponse);
};

export const getHomeMovies = async () => {
  const movies = await Movie.find({
    status: { $in: [MovieStatus.NOW_SHOWING, MovieStatus.COMING_SOON] },
  }).sort({ releaseDate: -1 });

  const nowShowing = [];
  const comingSoon = [];

  for (const movie of movies) {
    const summary = toSummaryResponse(movie);
    if (movie.status === MovieStatus.NOW_SHOWING) nowShowing.push(summary);
    else if (movie.status === MovieStatus.COMING_SOON) comingSoon.push(summary);
  }

  return { nowShowing, comingSoon };
};

const validateMovieRequest = (request, isCreate) => {
  if (!request?.title || !request.title.trim()) {
    throw new ApiError(400, 'Tên phim không được để trống');
  }
  if (!request?.posterUrl || !request.posterUrl.trim()) {
    throw new ApiError(400, 'Poster URL không được để trống');
  }
  if (!Array.isArray(request?.genreIds) || request.genreIds.length === 0) {
    throw new ApiError(400, 'Vui lòng chọn ít nhất một thể loại');
  }
  if (!request?.duration || Number(request.duration) <= 0) {
    throw new ApiError(400, 'Thời lượng phải lớn hơn 0');
  }
  if (!request?.releaseDate) {
    throw new ApiError(400, 'Ngày khởi chiếu không được để trống');
  }
  if (isCreate && !request?.status) {
    throw new ApiError(400, 'Trạng thái phim không được để trống');
  }
  if (request.ageRestriction && request.ageRestriction.trim()) {
    const ageVal = request.ageRestriction.trim().toUpperCase();
    if (!Object.values(AgeRating).includes(ageVal)) {
      throw new ApiError(
        400,
        'Phân loại độ tuổi không hợp lệ. Chọn một trong: P, K, T13, T16, T18, C'
      );
    }
    request.ageRestriction = ageVal;
  }
  if (
    request.trailerUrl &&
    request.trailerUrl.trim() &&
    !YOUTUBE_URL_PATTERN.test(request.trailerUrl.trim())
  ) {
    throw new ApiError(400, 'Trailer URL không hợp lệ. Vui lòng dùng link Youtube hợp lệ');
  }
};

const applyRequestToMovie = async (request, movie) => {
  movie.title = request.title.trim();
  movie.englishTitle = trimToNull(request.englishTitle);
  movie.description = trimToNull(request.description);
  movie.duration = Number(request.duration);
  movie.releaseDate = new Date(request.releaseDate);
  movie.ageRating = trimToNull(request.ageRestriction);
  movie.images = request.posterUrl.trim();
  movie.banner = trimToNull(request.bannerUrl);
  movie.trailers = trimToNull(request.trailerUrl);
  movie.country = trimToNull(request.country);
  movie.language = trimToNull(request.language);
  movie.director = joinNames(request.directorNames);
  movie.cast = joinNames(request.actorNames);

  if (request.status) {
    movie.status = parseMovieStatus(request.status);
  }

  const uniqueGenreIds = [...new Set(request.genreIds)];
  const genres = await Genre.find({ _id: { $in: uniqueGenreIds } });
  if (genres.length !== uniqueGenreIds.length) {
    throw new ApiError(400, 'Một hoặc nhiều thể loại không tồn tại trong hệ thống');
  }
  movie.genres = uniqueGenreIds;
};

export const createMovie = async (request, creatorEmail = 'System') => {
  validateMovieRequest(request, true);
  const movie = new Movie();
  await applyRequestToMovie(request, movie);
  movie.createdBy = creatorEmail;
  await movie.save();
  evictSlowStatsCache();
  return getMovieById(movie._id);
};

export const updateMovie = async (id, request) => {
  validateMovieRequest(request, false);
  const movie = await Movie.findById(id);
  if (!movie) throw new ApiError(404, 'Không tìm thấy phim');

  await applyRequestToMovie(request, movie);
  await movie.save();
  return getMovieById(movie._id);
};

export const updateMovieStatus = async (id, status) => {
  const parsedStatus = parseMovieStatus(status);
  if (!parsedStatus) {
    throw new ApiError(400, 'Trạng thái phim không được để trống');
  }
  const movie = await Movie.findById(id);
  if (!movie) throw new ApiError(404, 'Không tìm thấy phim');

  movie.status = parsedStatus;
  await movie.save();
  evictSlowStatsCache();
  return getMovieById(movie._id);
};

export const deleteMovie = async (id) => {
  const movie = await Movie.findById(id);
  if (!movie) throw new ApiError(404, 'Không tìm thấy phim');

  if (await hasRelatedData(id)) {
    if (movie.status === MovieStatus.ENDED) {
      throw new ApiError(400, 'Phim đã ở trạng thái ngừng chiếu');
    }
    movie.status = MovieStatus.ENDED;
    await movie.save();
    evictSlowStatsCache();
    return {
      action: 'ENDED',
      message: 'Phim đã được chuyển sang trạng thái Ended vì có dữ liệu liên quan',
    };
  }

  await Movie.findByIdAndDelete(id);
  evictSlowStatsCache();
  return {
    action: 'DELETED',
    message: 'Đã xóa phim thành công',
  };
};