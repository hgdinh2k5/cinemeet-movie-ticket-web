import Customer from '../models/Customer.js';
import Match from '../models/Match.js';
import Message from '../models/Message.js';
import ProfileCard from '../models/ProfileCard.js';
import { MatchStatus } from '../constants/enums.js';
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

const toResponse = (message, senderProfile) => {
  return {
    id: message._id.toString(),
    matchId: message.match ? message.match.toString() : null,
    senderId: message.sender?._id ? message.sender._id.toString() : null,
    senderName: senderProfile?.displayName || message.sender?.fullName || '',
    content: message.content,
    sentAt: message.sentAt,
    read: message.isRead,
  };
};

export const getMessages = async (email, matchId, beforeId, limit = 50) => {
  const customer = await findCustomer(email);
  await findAccessibleMatch(matchId, customer);

  await Message.updateMany(
    { match: matchId, sender: { $ne: customer._id }, isRead: false },
    { $set: { isRead: true } }
  );

  const filter = { match: matchId };
  if (beforeId) {
    const refMsg = await Message.findOne({ _id: beforeId, match: matchId });
    if (!refMsg) throw new ApiError(400, 'Cursor tin nhắn không hợp lệ');
    filter.$or = [
      { sentAt: { $lt: refMsg.sentAt } },
      { sentAt: refMsg.sentAt, _id: { $lt: refMsg._id } },
    ];
  }

  const pageSize = Math.min(Math.max(Number.parseInt(limit, 10) || 50, 1), 100);

  const messages = await Message.find(filter)
    .populate('sender')
    .sort({ sentAt: -1, _id: -1 })
    .limit(pageSize);

  const profiles = await ProfileCard.find({ ownerCustomer: {
    $in: messages.map((message) => message.sender?._id).filter(Boolean),
  } });
  const profileByOwner = new Map(profiles.map((profile) => [profile.ownerCustomer.toString(), profile]));
  return messages.reverse().map((message) =>
    toResponse(message, profileByOwner.get(message.sender?._id?.toString())));
};

export const sendMessage = async (email, matchId, request) => {
  const sender = await findCustomer(email);
  const match = await findAccessibleMatch(matchId, sender);

  if (match.status !== MatchStatus.ACTIVE) {
    throw new ApiError(409, 'Cuộc trò chuyện không còn hoạt động');
  }

  const content = request?.content ? String(request.content).trim() : '';
  if (!content) {
    throw new ApiError(400, 'Tin nhắn không được để trống');
  }
  if (content.length > 1000) {
    throw new ApiError(400, 'Tin nhắn tối đa 1000 ký tự');
  }

  const created = await Message.create({
    match: match._id,
    conversationId: match.conversationId,
    sender: sender._id,
    content,
    sentAt: new Date(),
    isRead: false,
  });

  const populated = await Message.findById(created._id).populate('sender');
  const senderProfile = await ProfileCard.findOne({ ownerCustomer: sender._id });
  const response = toResponse(populated, senderProfile);

  realtimePublisher.publishMatch(matchId, 'MATCH_MESSAGE_CREATED', response);
  return response;
};
