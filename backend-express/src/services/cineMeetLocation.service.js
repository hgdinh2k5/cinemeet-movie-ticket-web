import mongoose from 'mongoose';
import Customer from '../models/Customer.js';
import ProfileCard from '../models/ProfileCard.js';
import CineMeetLocation from '../models/CineMeetLocation.js';
import CineMeetLocationConsent from '../models/CineMeetLocationConsent.js';
import { AccountStatus } from '../constants/enums.js';
import ApiError from '../utils/apiError.util.js';

export const LOCATION_TTL_MINUTES = 30;
export const CONSENT_VERSION = 'cinemeet-location-v1';
const MAX_CAPTURE_AGE_MS = 5 * 60 * 1000;
const MAX_FUTURE_SKEW_MS = 2 * 60 * 1000;
const SESSION_ID_PATTERN = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;

export const maxAccuracyMeters = () => {
  const configured = Number(process.env.CINEMEET_MAX_LOCATION_ACCURACY_METERS);
  return Number.isFinite(configured) && configured > 0 ? configured : 2000;
};

const requireSessionId = (sessionId) => {
  if (typeof sessionId !== 'string' || !SESSION_ID_PATTERN.test(sessionId)) {
    throw new ApiError(400, 'Phiên vị trí CineMeet không hợp lệ');
  }
  return sessionId;
};

const requireCustomer = async (email) => {
  const customer = await Customer.findOne({ email, status: AccountStatus.ACTIVE }).select('_id');
  if (!customer) throw new ApiError(403, 'Tài khoản không thể sử dụng CineMeet');
  return customer;
};

const requireFiniteRange = (value, min, max, message) => {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    throw new ApiError(400, message);
  }
  return value;
};

export const updateDeviceLocation = async (email, request) => {
  const customer = await requireCustomer(email);
  if (!await ProfileCard.exists({ ownerCustomer: customer._id, cineMeetEnabled: true })) {
    throw new ApiError(409, 'CineMeet đang tắt');
  }
  const latitude = requireFiniteRange(request?.latitude, -90, 90, 'Latitude không hợp lệ');
  const longitude = requireFiniteRange(request?.longitude, -180, 180, 'Longitude không hợp lệ');
  const accuracyMeters = requireFiniteRange(request?.accuracyMeters, 0, maxAccuracyMeters(),
    'Độ chính xác vị trí thiết bị chưa đủ để tìm người ở gần');
  const sessionId = requireSessionId(request?.sessionId);
  if (request?.consentVersion !== CONSENT_VERSION) {
    throw new ApiError(400, 'Cần đồng ý chia sẻ vị trí cho CineMeet');
  }
  if (typeof request?.capturedAt !== 'number' || !Number.isSafeInteger(request.capturedAt)) {
    throw new ApiError(400, 'Thời điểm định vị không hợp lệ');
  }
  const receivedAt = new Date();
  const capturedAt = new Date(request.capturedAt);
  if (!Number.isFinite(capturedAt.getTime()) ||
      receivedAt.getTime() - capturedAt.getTime() > MAX_CAPTURE_AGE_MS ||
      capturedAt.getTime() - receivedAt.getTime() > MAX_FUTURE_SKEW_MS) {
    throw new ApiError(400, 'Vị trí thiết bị đã cũ hoặc sai thời điểm');
  }

  await Promise.all([CineMeetLocation.init(), CineMeetLocationConsent.init()]);
  const expiresAt = new Date(receivedAt.getTime() + LOCATION_TTL_MINUTES * 60000);
  await mongoose.connection.transaction(async (session) => {
    const filter = { customer: customer._id, sessionId };
    const consent = await CineMeetLocationConsent.findOneAndUpdate(filter, {
      $setOnInsert: { consentVersion: CONSENT_VERSION, consentedAt: receivedAt },
    }, { upsert: true, returnDocument: 'after', session });
    if (consent.revokedAt) throw new ApiError(409, 'Phiên chia sẻ vị trí đã bị thu hồi');
    const existing = await CineMeetLocation.findOne(filter).session(session);
    if (existing?.capturedAt > capturedAt) throw new ApiError(409, 'Vị trí thiết bị đã cũ');
    await CineMeetLocation.findOneAndUpdate(filter, {
      $set: { point: { type: 'Point', coordinates: [longitude, latitude] },
        accuracyMeters, capturedAt, receivedAt, expiresAt,
        consentVersion: CONSENT_VERSION, consentedAt: consent.consentedAt },
    }, { upsert: true, runValidators: true, returnDocument: 'after', session });
  });

  // Only this customer's own update response contains accuracy; never return coordinates.
  return { status: 'updated', accuracyMeters, receivedAt, expiresAt };
};

export const revokeCustomerLocations = async (customerId, sessionId = null) => {
  const filter = { customer: customerId, ...(sessionId ? { sessionId: requireSessionId(sessionId) } : {}) };
  await mongoose.connection.transaction(async (session) => {
    await CineMeetLocationConsent.updateMany({ ...filter, revokedAt: null },
      { $set: { revokedAt: new Date() } }, { session });
    await CineMeetLocation.deleteMany(filter).session(session);
  });
  return { status: 'revoked' };
};

export const revokeDeviceLocation = async (email, sessionId) => {
  const customer = await requireCustomer(email);
  return revokeCustomerLocations(customer._id, sessionId);
};

export const findMyDeviceLocation = async (customerId, sessionId, now = new Date()) =>
  CineMeetLocation.findOne({ customer: customerId, sessionId: requireSessionId(sessionId),
    expiresAt: { $gt: now }, accuracyMeters: { $lte: maxAccuracyMeters() } }).lean();
