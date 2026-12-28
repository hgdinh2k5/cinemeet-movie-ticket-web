import MovieDate from '../models/MovieDate.js';
import mongoose from 'mongoose';
import Match from '../models/Match.js';
import Customer from '../models/Customer.js';
import Movie from '../models/Movie.js';
import Showtime from '../models/Showtime.js';
import ProfileCard from '../models/ProfileCard.js';
import { MatchStatus, MovieDateStatus, ShowtimeStatus } from '../constants/enums.js';
import * as groupBookingService from './groupBooking.service.js';
import * as realtimePublisher from './cineMeetRealtime.service.js';
import ApiError from '../utils/apiError.util.js';

const findCustomer = async (email) => {
  const customer = await Customer.findOne({ email });
  if (!customer) throw new ApiError(404, 'Không tìm thấy người dùng');
  return customer;
};

const findMatch = async (matchId, customer) => {
  const match = await Match.findById(matchId);
  if (!match) throw new ApiError(404, 'Không tìm thấy Match');
  if (![match.customerA.toString(), match.customerB.toString()].includes(customer._id.toString())) {
    throw new ApiError(403, 'Bạn không thuộc Match này');
  }
  return match;
};

const requireActiveMatch = async (match) => {
  if (match.status !== MatchStatus.ACTIVE) throw new ApiError(409, 'Match không còn hoạt động');
  const enabledCount = await ProfileCard.countDocuments({
    ownerCustomer: { $in: [match.customerA, match.customerB] }, cineMeetEnabled: true,
  });
  if (enabledCount !== 2) throw new ApiError(409, 'Cả hai thành viên phải bật CineMeet');
};

const requireAvailableShowtime = (showtime) => {
  if (!showtime || showtime.status !== ShowtimeStatus.AVAILABLE ||
      !showtime.startTime || showtime.startTime <= new Date()) {
    throw new ApiError(409, 'Suất chiếu không còn khả dụng');
  }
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
  const match = await findMatch(matchId, customer);
  await requireActiveMatch(match);
  if (!request?.showtimeId) throw new ApiError(400, 'Vui lòng chọn suất chiếu');
  if (await MovieDate.exists({ match: match._id, status: MovieDateStatus.PROPOSED })) {
    throw new ApiError(409, 'Đang có một lời mời chờ phản hồi');
  }

  const [movie, showtime] = await Promise.all([
    Movie.findById(request.movieId),
    Showtime.findById(request.showtimeId).populate('cinema').populate('room'),
  ]);
  if (!movie) throw new ApiError(404, 'Không tìm thấy Phim');
  if (!showtime) throw new ApiError(404, 'Không tìm thấy Suất chiếu');
  requireAvailableShowtime(showtime);
  if (showtime.movie.toString() !== movie._id.toString()) {
    throw new ApiError(400, 'Phim không khớp suất chiếu');
  }

  await MovieDate.init();
  let created;
  try {
    created = await MovieDate.create({
    proposer: customer._id,
    match: match._id,
    movie: movie._id,
    showtime: showtime._id,
    status: MovieDateStatus.PROPOSED,
    proposedAt: new Date(),
    expiresAt: showtime.startTime,
    });
  } catch (error) {
    if (error.code === 11000) throw new ApiError(409, 'Đang có một lời mời chờ phản hồi');
    throw error;
  }

  const populated = await MovieDate.findById(created._id)
    .populate('movie')
    .populate({ path: 'showtime', populate: [{ path: 'cinema' }, { path: 'room' }] });

  const response = toResponse(populated);
  realtimePublisher.publishMatch(matchId, 'MOVIE_DATE_PROPOSED', response);
  return response;
};

export const respondToMovieDate = async (email, matchId, dateId, accept) => {
  const customer = await findCustomer(email);
  const match = await findMatch(matchId, customer);
  await requireActiveMatch(match);
  const movieDate = await MovieDate.findOne({ _id: dateId, match: matchId })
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

  if (movieDate.expiresAt && movieDate.expiresAt <= new Date()) {
    throw new ApiError(409, 'Lời mời đã hết hạn');
  }
  requireAvailableShowtime(movieDate.showtime);

  const accepted = accept === true || accept === 'true';
  const nextStatus = accepted ? MovieDateStatus.ACCEPTED : MovieDateStatus.REJECTED;
  let changed;
  if (accepted) {
    let group;
    await mongoose.connection.transaction(async (session) => {
      changed = await MovieDate.findOneAndUpdate(
        { _id: dateId, match: matchId, status: MovieDateStatus.PROPOSED },
        { $set: { status: nextStatus } }, { returnDocument: 'after', session }
      );
      if (!changed) throw new ApiError(409, 'Lời mời đã được xử lý');
      group = await groupBookingService.createFromInvitation(movieDate, match, session);
      changed.groupBookingSession = group._id;
      await changed.save({ session });
    });
    const groupResponse = await groupBookingService.getGroup(email, group._id.toString());
    realtimePublisher.publishMatch(matchId, 'GROUP_CREATED', groupResponse);
    realtimePublisher.publishGroup(group._id.toString(), 'GROUP_UPDATED', groupResponse);
  } else {
    changed = await MovieDate.findOneAndUpdate(
      { _id: dateId, match: matchId, status: MovieDateStatus.PROPOSED },
      { $set: { status: nextStatus } }, { returnDocument: 'after' }
    );
    if (!changed) throw new ApiError(409, 'Lời mời đã được xử lý');
  }

  const response = toResponse({ ...movieDate.toObject(), status: changed.status,
    groupBookingSession: changed.groupBookingSession });
  realtimePublisher.publishMatch(match._id.toString(), 'MOVIE_DATE_RESPONDED', response);
  return response;
};

export const cancelMovieDate = async (email, matchId, dateId) => {
  const customer = await findCustomer(email);
  const match = await findMatch(matchId, customer);
  await requireActiveMatch(match);
  const date = await MovieDate.findOne({ _id: dateId, match: matchId })
    .populate('movie').populate({ path: 'showtime', populate: [{ path: 'cinema' }, { path: 'room' }] });
  if (!date) throw new ApiError(404, 'Không tìm thấy lời mời');
  if (date.proposer.toString() !== customer._id.toString()) {
    throw new ApiError(403, 'Chỉ người gửi mới có thể hủy lời mời');
  }
  if (date.status !== MovieDateStatus.PROPOSED) throw new ApiError(409, 'Lời mời đã được xử lý');
  if (date.expiresAt && date.expiresAt <= new Date()) throw new ApiError(409, 'Lời mời đã hết hạn');
  requireAvailableShowtime(date.showtime);
  const changed = await MovieDate.findOneAndUpdate(
    { _id: dateId, match: matchId, status: MovieDateStatus.PROPOSED },
    { $set: { status: MovieDateStatus.CANCELLED } }, { returnDocument: 'after' }
  );
  if (!changed) throw new ApiError(409, 'Lời mời đã được xử lý');
  const response = toResponse({ ...date.toObject(), status: changed.status });
  realtimePublisher.publishMatch(match._id.toString(), 'MOVIE_DATE_CANCELLED', response);
  return response;
};

export const getMovieDatesForMatch = async (email, matchId) => {
  const customer = await findCustomer(email);
  await findMatch(matchId, customer);

  const dates = await MovieDate.find({ match: matchId })
    .populate('movie')
    .populate({ path: 'showtime', populate: [{ path: 'cinema' }, { path: 'room' }] })
    .sort({ proposedAt: -1 });

  return dates.map(toResponse);
};
