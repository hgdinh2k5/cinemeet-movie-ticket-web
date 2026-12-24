import MovieDate from '../models/MovieDate.js';
import Match from '../models/Match.js';
import Customer from '../models/Customer.js';
import Movie from '../models/Movie.js';
import Showtime from '../models/Showtime.js';
import { MovieDateStatus } from '../constants/enums.js';
import * as groupBookingService from './groupBooking.service.js';
import * as realtimePublisher from './cineMeetRealtime.service.js';
import ApiError from '../utils/apiError.util.js';

const findCustomer = async (email) => {
  const customer = await Customer.findOne({ email });
  if (!customer) throw new ApiError(404, 'Không tìm thấy người dùng');
  return customer;
};

const toResponse = (date) => ({
  id: date._id.toString(),
  matchId: date.match?._id ? date.match._id.toString() : date.match?.toString(),
  proposerId: date.proposer?._id ? date.proposer._id.toString() : date.proposer?.toString(),
  movieId: date.movie?._id ? date.movie._id.toString() : null,
  movieTitle: date.movie?.title || null,
  moviePosterUrl: date.movie?.images || null,
  showtimeId: date.showtime?._id ? date.showtime._id.toString() : null,
  cinemaName: date.showtime?.cinema?.name || null,
  roomName: date.showtime?.room?.name || null,
  startTime: date.showtime?.startTime || null,
  status: date.status,
  proposedAt: date.proposedAt,
  expiresAt: date.expiresAt,
  groupBookingSessionId: date.groupBookingSession
    ? date.groupBookingSession.toString()
    : null,
});

export const proposeMovieDate = async (email, matchId, request) => {
  const customer = await findCustomer(email);
  const match = await Match.findById(matchId);
  if (!match) throw new ApiError(404, 'Không tìm thấy Match');

  if (
    match.customerA.toString() !== customer._id.toString() &&
    match.customerB.toString() !== customer._id.toString()
  ) {
    throw new ApiError(403, 'Bạn không thuộc Match này');
  }

  const [movie, showtime] = await Promise.all([
    Movie.findById(request.movieId),
    Showtime.findById(request.showtimeId).populate('cinema').populate('room'),
  ]);
  if (!movie) throw new ApiError(404, 'Không tìm thấy Phim');
  if (!showtime) throw new ApiError(404, 'Không tìm thấy Suất chiếu');

  const created = await MovieDate.create({
    proposer: customer._id,
    match: match._id,
    movie: movie._id,
    showtime: showtime._id,
    status: MovieDateStatus.PROPOSED,
    proposedAt: new Date(),
    expiresAt: showtime.startTime,
  });

  const populated = await MovieDate.findById(created._id)
    .populate('movie')
    .populate({ path: 'showtime', populate: [{ path: 'cinema' }, { path: 'room' }] });

  const response = toResponse(populated);
  realtimePublisher.publishMatch(matchId, 'MOVIE_DATE_PROPOSED', response);
  return response;
};

export const respondToMovieDate = async (email, dateId, accept) => {
  const customer = await findCustomer(email);
  const movieDate = await MovieDate.findById(dateId)
    .populate('match')
    .populate('movie')
    .populate({ path: 'showtime', populate: [{ path: 'cinema' }, { path: 'room' }] });

  if (!movieDate) throw new ApiError(404, 'Không tìm thấy lời mời');
  if (movieDate.status !== MovieDateStatus.PROPOSED) {
    throw new ApiError(409, 'Lời mời này đã được xử lý hoặc hết hạn');
  }
  if (movieDate.proposer.toString() === customer._id.toString()) {
    throw new ApiError(403, 'Bạn không thể phản hồi lời mời do chính mình tạo');
  }

  const match = movieDate.match;
  if (
    match.customerA.toString() !== customer._id.toString() &&
    match.customerB.toString() !== customer._id.toString()
  ) {
    throw new ApiError(403, 'Bạn không thuộc Match này');
  }

  if (accept === true || accept === 'true') {
    movieDate.status = MovieDateStatus.ACCEPTED;
    await movieDate.save();
    const group = await groupBookingService.createFromInvitation(movieDate, match);
    movieDate.groupBookingSession = group._id;
  } else {
    movieDate.status = MovieDateStatus.REJECTED;
  }

  await movieDate.save();
  const response = toResponse(movieDate);
  realtimePublisher.publishMatch(match._id.toString(), 'MOVIE_DATE_RESPONDED', response);
  return response;
};

export const getMovieDatesForMatch = async (email, matchId) => {
  const customer = await findCustomer(email);
  const match = await Match.findById(matchId);
  if (!match) throw new ApiError(404, 'Không tìm thấy Match');

  if (
    match.customerA.toString() !== customer._id.toString() &&
    match.customerB.toString() !== customer._id.toString()
  ) {
    throw new ApiError(403, 'Bạn không thuộc Match này');
  }

  const dates = await MovieDate.find({ match: matchId })
    .populate('movie')
    .populate({ path: 'showtime', populate: [{ path: 'cinema' }, { path: 'room' }] })
    .sort({ proposedAt: -1 });

  return dates.map(toResponse);
};