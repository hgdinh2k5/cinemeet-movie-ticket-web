import Customer from '../models/Customer.js';
import ProfileCard from '../models/ProfileCard.js';
import Match from '../models/Match.js';
import MovieDate from '../models/MovieDate.js';
import Showtime from '../models/Showtime.js';
import { MatchStatus, MovieDateStatus, ShowtimeStatus } from '../constants/enums.js';
import * as movieDateService from './movieDate.service.js';
import * as realtimePublisher from './cineMeetRealtime.service.js';
import ApiError from '../utils/apiError.util.js';

const findCustomer = async (email) => {
  const customer = await Customer.findOne({ email });
  if (!customer) throw new ApiError(404, 'Không tìm thấy thành viên');
  return customer;
};

const findAccessibleMatch = async (matchId, customer) => {
  const match = await Match.findOne({
    _id: matchId,
    $or: [{ customerA: customer._id }, { customerB: customer._id }],
  });
  if (!match) throw new ApiError(403, 'Bạn không thuộc match này');
  return match;
};

const requireCineMeetEnabled = async (customerId) => {
  const profile = await ProfileCard.findOne({ ownerCustomer: customerId });
  if (!profile || !profile.cineMeetEnabled) {
    throw new ApiError(409, 'Cả hai thành viên phải bật CineMeet');
  }
};

const requireAvailableShowtime = (showtime) => {
  if (
    showtime.status !== ShowtimeStatus.AVAILABLE ||
    !showtime.startTime ||
    showtime.startTime <= new Date()
  ) {
    throw new ApiError(409, 'Suất chiếu không còn khả dụng');
  }
};

const serializeInvitation = (populated, proposerProfile) => {
  const match = populated.match;
  const proposer = populated.proposer;
  const recipientId =
    match.customerA.toString() === proposer._id.toString()
      ? match.customerB.toString()
      : match.customerA.toString();

  const st = populated.showtime;
  return {
    id: populated._id.toString(),
    matchId: match._id.toString(),
    proposerId: proposer._id.toString(),
    proposerName: proposerProfile?.displayName || proposer.fullName,
    recipientId,
    showtimeId: st._id.toString(),
    movieId: st.movie?._id ? st.movie._id.toString() : null,
    movieTitle: st.movie?.title || null,
    moviePosterUrl: st.movie?.images || null,
    cinemaName: st.cinema?.name || null,
    roomName: st.room?.name || null,
    startTime: st.startTime,
    proposedAt: populated.proposedAt,
    expiresAt: populated.expiresAt,
    status: populated.status,
    groupId: populated.groupBookingSession ? populated.groupBookingSession.toString() : null,
  };
};

const toResponse = async (invitation) => {
  const populated = await MovieDate.findById(invitation._id)
    .populate('match')
    .populate('proposer')
    .populate({
      path: 'showtime',
      populate: [{ path: 'movie' }, { path: 'cinema' }, { path: 'room' }],
    });

  const proposer = populated.proposer;
  const proposerProfile = await ProfileCard.findOne({ ownerCustomer: proposer._id });
  return serializeInvitation(populated, proposerProfile);
};

export const getInvitations = async (email, matchId) => {
  const customer = await findCustomer(email);
  const match = await findAccessibleMatch(matchId, customer);
  const invitations = await MovieDate.find({ match: match._id })
    .populate('match').populate('proposer')
    .populate({ path: 'showtime', populate: [{ path: 'movie' }, { path: 'cinema' }, { path: 'room' }] })
    .sort({ proposedAt: -1 });
  const profiles = await ProfileCard.find({ ownerCustomer: {
    $in: invitations.map((invitation) => invitation.proposer?._id).filter(Boolean),
  } });
  const profileByOwner = new Map(profiles.map((profile) => [profile.ownerCustomer.toString(), profile]));
  return invitations.map((invitation) => serializeInvitation(invitation,
    profileByOwner.get(invitation.proposer._id.toString())));
};

export const createInvitation = async (email, matchId, request) => {
  const proposer = await findCustomer(email);
  const match = await findAccessibleMatch(matchId, proposer);

  if (match.status !== MatchStatus.ACTIVE) {
    throw new ApiError(409, 'Match không còn hoạt động');
  }
  await requireCineMeetEnabled(match.customerA);
  await requireCineMeetEnabled(match.customerB);

  const hasProposed = await MovieDate.exists({
    match: matchId,
    status: MovieDateStatus.PROPOSED,
  });
  if (hasProposed) {
    throw new ApiError(409, 'Đang có một lời mời chờ phản hồi trong cuộc trò chuyện này');
  }

  if (!request?.showtimeId) {
    throw new ApiError(400, 'Vui lòng chọn suất chiếu');
  }

  const showtime = await Showtime.findById(request.showtimeId);
  if (!showtime) throw new ApiError(404, 'Không tìm thấy suất chiếu');
  requireAvailableShowtime(showtime);

  await MovieDate.init();
  let invitation;
  try {
    invitation = await MovieDate.create({
    match: match._id,
    proposer: proposer._id,
    movie: showtime.movie,
    showtime: showtime._id,
    proposedAt: new Date(),
    expiresAt: showtime.startTime,
    status: MovieDateStatus.PROPOSED,
    });
  } catch (error) {
    if (error.code === 11000) throw new ApiError(409, 'Đang có một lời mời chờ phản hồi');
    throw error;
  }

  const response = await toResponse(invitation);
  realtimePublisher.publishMatch(matchId, 'INVITATION_CREATED', response);
  return response;
};

export const acceptInvitation = async (email, matchId, invitationId) => {
  await movieDateService.respondToMovieDate(email, matchId, invitationId, true);
  const response = await toResponse({ _id: invitationId });
  realtimePublisher.publishMatch(matchId, 'INVITATION_ACCEPTED', response);
  return response;
};

export const rejectInvitation = async (email, matchId, invitationId) => {
  await movieDateService.respondToMovieDate(email, matchId, invitationId, false);
  const response = await toResponse({ _id: invitationId });
  realtimePublisher.publishMatch(matchId, 'INVITATION_REJECTED', response);
  return response;
};

export const cancelInvitation = async (email, matchId, invitationId) => {
  await movieDateService.cancelMovieDate(email, matchId, invitationId);
  const response = await toResponse({ _id: invitationId });
  realtimePublisher.publishMatch(matchId, 'INVITATION_CANCELLED', response);
  return response;
};
