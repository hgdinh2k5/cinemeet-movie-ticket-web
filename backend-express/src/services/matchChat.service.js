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

const toResponse = async (message) => {
  const senderProfile = message.sender
    ? await ProfileCard.findOne({ ownerCustomer: message.sender._id })
    : null;
  return {
    id: message._id.toString(),
    matchId: message.match ? message.match.toString() : null,
    senderId: message.sender?._id ? message.sender._id.toString() : null,
    senderName: senderProfile?.displayName || message.sender?.fullName || '',
    content: message.content,
    sentAt: message.sentAt,
    read: message.read,
  };
};

export const getMessages = async (email, matchId, beforeId, limit = 50) => {
  const customer = await findCustomer(email);
  await findAccessibleMatch(matchId, customer);

  await Message.updateMany(
    { match: matchId, sender: { $ne: customer._id }, read: false },
    { $set: { read: true } }
  );

  const filter = { match: matchId };
  if (beforeId) {
    const refMsg = await Message.findById(beforeId);
    if (refMsg) {
      filter.sentAt = { $lt: refMsg.sentAt };
    }
  }

  const messages = await Message.find(filter)
    .populate('sender')
    .sort({ sentAt: -1 })
    .limit(Number(limit) || 50);

  return Promise.all(messages.reverse().map(toResponse));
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
    read: false,
  });

  const populated = await Message.findById(created._id).populate('sender');
  const response = await toResponse(populated);

  realtimePublisher.publishMatch(matchId, 'MATCH_MESSAGE_CREATED', response);
  return response;
};