import Customer from '../models/Customer.js';
import GroupBookingSession from '../models/GroupBookingSession.js';
import Message from '../models/Message.js';
import Movie from '../models/Movie.js';
import ProfileCard from '../models/ProfileCard.js';
import { GroupBookingStatus } from '../constants/enums.js';
import * as realtimePublisher from './cineMeetRealtime.service.js';
import ApiError from '../utils/apiError.util.js';

const findAccessibleGroup = async (groupId, customerId) => {
  const group = await GroupBookingSession.findById(groupId);
  if (!group) throw new ApiError(403, 'Bạn không thuộc nhóm này');

  const isMember = Array.isArray(group.participants) &&
    group.participants.some((id) => id.toString() === customerId.toString());

  if (!isMember) throw new ApiError(403, 'Bạn không thuộc nhóm này');
  return group;
};

const toMessageResponse = (message, senderProfile) => {

  return {
    id: message._id.toString(),
    matchId: message.match ? message.match.toString() : null,
    groupId: message.groupBookingSession ? message.groupBookingSession.toString() : null,
    senderId: message.sender?._id ? message.sender._id.toString() : null,
    senderName: senderProfile?.displayName || message.sender?.fullName || '',
    content: message.content,
    sentAt: message.sentAt,
    read: message.isRead,
    sharedMovieId: message.sharedMovie?._id ? message.sharedMovie._id.toString() : null,
    sharedMovieTitle: message.sharedMovie?.title || null,
  };
};

export const getMessages = async (email, groupId) => {
  const customer = await Customer.findOne({ email });
  if (!customer) throw new ApiError(404, 'Không tìm thấy thành viên');

  await findAccessibleGroup(groupId, customer._id);

  await Message.updateMany(
    {
      groupBookingSession: groupId,
      sender: { $ne: customer._id },
      isRead: false,
    },
    { $set: { isRead: true } }
  );

  const messages = await Message.find({ groupBookingSession: groupId })
    .populate('sender')
    .populate('sharedMovie')
    .sort({ sentAt: 1 });

  const profiles = await ProfileCard.find({ ownerCustomer: {
    $in: messages.map((message) => message.sender?._id).filter(Boolean),
  } });
  const profileByOwner = new Map(profiles.map((profile) => [profile.ownerCustomer.toString(), profile]));
  return messages.map((message) =>
    toMessageResponse(message, profileByOwner.get(message.sender?._id?.toString())));
};

export const sendMessage = async (email, groupId, request) => {
  const sender = await Customer.findOne({ email });
  if (!sender) throw new ApiError(404, 'Không tìm thấy thành viên');

  const group = await findAccessibleGroup(groupId, sender._id);
  if (
    group.status === GroupBookingStatus.CANCELLED ||
    group.status === GroupBookingStatus.EXPIRED
  ) {
    throw new ApiError(409, 'Nhóm không còn hoạt động');
  }

  const content = request?.content ? String(request.content).trim() : '';
  let sharedMovie = null;
  if (request?.sharedMovieId) {
    sharedMovie = await Movie.findById(request.sharedMovieId);
    if (!sharedMovie) throw new ApiError(404, 'Không tìm thấy phim');
  }

  if (!content && !sharedMovie) {
    throw new ApiError(400, 'Tin nhắn không được để trống');
  }
  if (content.length > 1000) {
    throw new ApiError(400, 'Tin nhắn tối đa 1000 ký tự');
  }

  const created = await Message.create({
    groupBookingSession: group._id,
    conversationId: group.conversationId,
    sender: sender._id,
    content,
    sharedMovie: sharedMovie ? sharedMovie._id : null,
    sentAt: new Date(),
    isRead: false,
  });

  const populated = await Message.findById(created._id)
    .populate('sender')
    .populate('sharedMovie');
  const senderProfile = await ProfileCard.findOne({ ownerCustomer: sender._id });
  const response = toMessageResponse(populated, senderProfile);

  realtimePublisher.publishGroup(groupId, 'GROUP_MESSAGE_CREATED', response);
  return response;
};
