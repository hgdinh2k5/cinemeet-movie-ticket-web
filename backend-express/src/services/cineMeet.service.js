import Customer from '../models/Customer.js';
import Location from '../models/Location.js';
import ProfileCard from '../models/ProfileCard.js';
import Swipe from '../models/Swipe.js';
import Match from '../models/Match.js';
import Notification from '../models/Notification.js';
import CineMeetReport from '../models/CineMeetReport.js';
import MovieHistory from '../models/MovieHistory.js';
import {
  AccountStatus,
  MatchStatus,
  NotificationType,
  SwipeDirection,
} from '../constants/enums.js';
import * as compatibilityService from './compatibility.service.js';
import ApiError from '../utils/apiError.util.js';

const DISCOVER_RESPONSE_LIMIT = 5;
const DISCOVER_RADIUS_KM = 10;
const KM_PER_LATITUDE_DEGREE = 111.32;
const MIN_COMPATIBILITY_SCORE = 40;
const LEFT_SWIPE_COOLDOWN_DAYS = 3;
const ALL_MATCH_STATUSES = [MatchStatus.ACTIVE, MatchStatus.BLOCKED, MatchStatus.CLOSED];
const FALLBACK_LATITUDE = 10.8506;
const FALLBACK_LONGITUDE = 106.7719;

const round2 = (val) => Math.round(val * 100) / 100;

const createBoundingBox = (latitude, longitude, radiusKm) => {
  const latDelta = radiusKm / KM_PER_LATITUDE_DEGREE;
  const cosLat = Math.cos((latitude * Math.PI) / 180);
  const lonDelta =
    Math.abs(cosLat) < 0.000001 ? 180 : radiusKm / (KM_PER_LATITUDE_DEGREE * Math.abs(cosLat));

  return {
    minLat: Math.max(-90, Math.min(90, latitude - latDelta)),
    maxLat: Math.max(-90, Math.min(90, latitude + latDelta)),
    minLon: Math.max(-180, Math.min(180, longitude - lonDelta)),
    maxLon: Math.max(-180, Math.min(180, longitude + lonDelta)),
  };
};

const findCustomerByEmail = async (email) => {
  const customer = await Customer.findOne({ email }).populate('currentLocation');
  if (!customer) throw new ApiError(401, 'Không xác thực được người dùng.');
  return customer;
};

const findCustomerById = async (id) => {
  const customer = await Customer.findById(id).populate('currentLocation');
  if (!customer) throw new ApiError(404, 'Không tìm thấy người dùng mục tiêu.');
  return customer;
};

const resolveAvatar = (customer, profile) =>
  profile?.avatarUrl?.trim() ? profile.avatarUrl : customer.avatarUrl || null;

const resolveDisplayName = (customer, profile) =>
  profile?.displayName?.trim() ? profile.displayName : customer.fullName;

const resolveGenres = (customer, profile, histories = []) => {
  const set = new Set();
  if (profile?.favoriteGenres?.length) {
    profile.favoriteGenres.forEach((g) => g?.name && set.add(g.name));
    return Array.from(set);
  }
  if (customer.favoriteGenres?.length) {
    customer.favoriteGenres.forEach((g) => g?.name && set.add(g.name));
  }
  for (const h of histories) {
    if (h.movie?.genres?.length) {
      h.movie.genres.forEach((g) => g?.name && set.add(g.name));
    }
  }
  return Array.from(set);
};

const resolveFrequentCinemas = (customer, profile) => {
  const set = new Set();
  if (customer.frequentCinemas?.length) {
    customer.frequentCinemas.forEach((c) => c?.name && set.add(c.name));
  }
  if (profile?.frequentCinema?.name) {
    set.add(profile.frequentCinema.name);
  }
  return Array.from(set);
};

const buildCustomerContext = async (customer) => {
  const [populatedCustomer, profile, histories] = await Promise.all([
    Customer.findById(customer._id)
      .populate('currentLocation')
      .populate('favoriteGenres')
      .populate('frequentCinemas'),
    ProfileCard.findOne({ ownerCustomer: customer._id })
      .populate('favoriteGenres')
      .populate('frequentCinema'),
    MovieHistory.find({ customer: customer._id }).populate({
      path: 'movie',
      populate: { path: 'genres' },
    }),
  ]);

  return {
    customer: populatedCustomer,
    profileCard: profile,
    location: populatedCustomer.currentLocation,
    histories,
  };
};

export const discover = async (email) => {
  const me = await findCustomerByEmail(email);
  const meCtx = await buildCustomerContext(me);

  const centerLat = me.currentLocation ? me.currentLocation.latitude : FALLBACK_LATITUDE;
  const centerLon = me.currentLocation ? me.currentLocation.longitude : FALLBACK_LONGITUDE;
  const box = createBoundingBox(centerLat, centerLon, DISCOVER_RADIUS_KM);
  const cooldownThreshold = new Date(
    Date.now() - LEFT_SWIPE_COOLDOWN_DAYS * 24 * 60 * 60 * 1000
  );

  const [reports, recentLeftSwipes, existingMatches, enabledProfiles] = await Promise.all([
    CineMeetReport.find({ reporter: me._id }),
    Swipe.find({
      swiper: me._id,
      direction: SwipeDirection.LEFT,
      swipedAt: { $gt: cooldownThreshold },
    }),
    Match.find({
      $or: [{ customerA: me._id }, { customerB: me._id }],
      status: { $in: ALL_MATCH_STATUSES },
    }),
    ProfileCard.find({ cineMeetEnabled: true }),
  ]);

  const excludedIds = new Set([me._id.toString()]);
  reports.forEach((r) => excludedIds.add(r.reportedUser.toString()));
  recentLeftSwipes.forEach((s) => excludedIds.add(s.target.toString()));
  existingMatches.forEach((m) => {
    excludedIds.add(m.customerA.toString());
    excludedIds.add(m.customerB.toString());
  });

  const enabledOwnerIds = enabledProfiles
    .map((p) => p.ownerCustomer.toString())
    .filter((id) => !excludedIds.has(id));

  const candidates = await Customer.find({
    _id: { $in: enabledOwnerIds },
    status: AccountStatus.ACTIVE,
  }).populate('currentLocation');

  const items = [];
  for (const cand of candidates) {
    if (!cand.currentLocation) continue;
    const { latitude, longitude } = cand.currentLocation;
    if (
      latitude < box.minLat ||
      latitude > box.maxLat ||
      longitude < box.minLon ||
      longitude > box.maxLon
    ) {
      continue;
    }

    const dist = compatibilityService.distanceInKm(
      { latitude: centerLat, longitude: centerLon },
      cand.currentLocation
    );
    if (dist > DISCOVER_RADIUS_KM) continue;

    const candCtx = await buildCustomerContext(cand);
    const score = compatibilityService.calculateScore(meCtx, candCtx);
    if (score < MIN_COMPATIBILITY_SCORE) continue;

    items.push({
      customerId: cand._id.toString(),
      avatar: resolveAvatar(candCtx.customer, candCtx.profileCard),
      name: resolveDisplayName(candCtx.customer, candCtx.profileCard),
      age: candCtx.profileCard?.age ?? null,
      bio: candCtx.profileCard?.bio?.trim() || null,
      distanceKm: round2(dist),
      favoriteGenres: resolveGenres(candCtx.customer, candCtx.profileCard, candCtx.histories),
      frequentCinemas: resolveFrequentCinemas(candCtx.customer, candCtx.profileCard),
      compatibilityScore: score,
    });
  }

  return items
    .sort((a, b) => b.compatibilityScore - a.compatibilityScore)
    .slice(0, DISCOVER_RESPONSE_LIMIT);
};

export const updateCurrentLocation = async (email, request) => {
  if (!request || request.latitude === undefined || request.longitude === undefined) {
    throw new ApiError(400, 'Latitude và longitude là bắt buộc.');
  }

  const me = await findCustomerByEmail(email);
  let location = me.currentLocation ? await Location.findById(me.currentLocation._id) : null;
  if (!location) {
    location = new Location();
  }

  location.latitude = Number(request.latitude);
  location.longitude = Number(request.longitude);
  if (request.address !== undefined) location.address = request.address;
  if (request.ward !== undefined) location.ward = request.ward;
  if (request.district !== undefined) location.district = request.district;
  if (request.city !== undefined) location.city = request.city;
  location.country = request.country || location.country || 'Vietnam';
  location.updatedAt = Date.now();

  const saved = await location.save();
  me.currentLocation = saved._id;
  await me.save();

  return {
    latitude: saved.latitude,
    longitude: saved.longitude,
    address: saved.address || null,
    ward: saved.ward || null,
    district: saved.district || null,
    city: saved.city || null,
    country: saved.country || null,
  };
};

export const updateCurrentLocationWithFallback = async (email, request) => {
  if (!request || request.latitude === undefined || request.longitude === undefined) {
    return updateCurrentLocation(email, {
      latitude: FALLBACK_LATITUDE,
      longitude: FALLBACK_LONGITUDE,
      address: 'CGV Vincom Thủ Đức',
      district: 'Thủ Đức',
      city: 'TP.HCM',
      country: 'Vietnam',
    });
  }
  return updateCurrentLocation(email, request);
};

const validateSwipeTarget = async (me, target) => {
  if (target._id.toString() === me._id.toString()) {
    throw new ApiError(400, 'Không thể swipe chính mình.');
  }
  if (target.status !== AccountStatus.ACTIVE) {
    throw new ApiError(400, 'Tài khoản mục tiêu hiện không hoạt động.');
  }
  const reported = await CineMeetReport.exists({
    reporter: me._id,
    reportedUser: target._id,
  });
  if (reported) {
    throw new ApiError(409, 'Người dùng này đã được bạn báo cáo và đã bị ẩn khỏi CineMeet.');
  }
};

export const swipeLeft = async (email, targetCustomerId) => {
  const me = await findCustomerByEmail(email);
  const target = await findCustomerById(targetCustomerId);
  await validateSwipeTarget(me, target);

  await Swipe.create({
    swiper: me._id,
    target: target._id,
    direction: SwipeDirection.LEFT,
    swipedAt: new Date(),
  });

  return {
    swipeStatus: 'LEFT',
    matched: false,
    message: 'Đã bỏ qua hồ sơ này.',
  };
};

export const swipeRight = async (email, targetCustomerId) => {
  const me = await findCustomerByEmail(email);
  const target = await findCustomerById(targetCustomerId);
  await validateSwipeTarget(me, target);

  const existingMatch = await Match.exists({
    $or: [
      { customerA: me._id, customerB: target._id },
      { customerA: target._id, customerB: me._id },
    ],
    status: { $in: ALL_MATCH_STATUSES },
  });
  if (existingMatch) {
    throw new ApiError(409, 'Hai người đã có trạng thái match trước đó.');
  }

  const mySwipe = await Swipe.create({
    swiper: me._id,
    target: target._id,
    direction: SwipeDirection.RIGHT,
    swipedAt: new Date(),
  });

  const oppositeSwipe = await Swipe.findOne({
    swiper: target._id,
    target: me._id,
    direction: SwipeDirection.RIGHT,
  }).sort({ swipedAt: -1 });

  if (!oppositeSwipe) {
    return {
      swipeStatus: 'RIGHT',
      matched: false,
      message: 'Đã ghi nhận quan tâm. Chờ đối phương phản hồi.',
    };
  }

  const conversationId = Date.now();
  const savedMatch = await Match.create({
    customerA: me._id,
    customerB: target._id,
    swipeA: mySwipe._id,
    swipeB: oppositeSwipe._id,
    matchedAt: new Date(),
    status: MatchStatus.ACTIVE,
    conversationId,
  });

  const [meProfile, targetProfile] = await Promise.all([
    ProfileCard.findOne({ ownerCustomer: me._id }),
    ProfileCard.findOne({ ownerCustomer: target._id }),
  ]);

  await Notification.insertMany([
    {
      user: me._id,
      title: "It's a Match!",
      content: `Bạn và ${resolveDisplayName(target, targetProfile)} đã quan tâm lẫn nhau.`,
      type: NotificationType.CINEMEET_MATCH,
      sentAt: new Date(),
      read: false,
    },
    {
      user: target._id,
      title: "It's a Match!",
      content: `Bạn và ${resolveDisplayName(me, meProfile)} đã quan tâm lẫn nhau.`,
      type: NotificationType.CINEMEET_MATCH,
      sentAt: new Date(),
      read: false,
    },
  ]);

  return {
    swipeStatus: 'RIGHT',
    matched: true,
    matchId: savedMatch._id.toString(),
    conversationId: savedMatch.conversationId,
    message: "It's a Match!",
  };
};

const toMatchResponse = async (match, meId) => {
  const peerId =
    match.customerA.toString() === meId.toString() ? match.customerB : match.customerA;
  const peerCtx = await buildCustomerContext({ _id: peerId });

  return {
    matchId: match._id.toString(),
    conversationId: match.conversationId,
    status: match.status,
    matchedAt: match.matchedAt,
    peer: {
      customerId: peerCtx.customer._id.toString(),
      avatar: resolveAvatar(peerCtx.customer, peerCtx.profileCard),
      name: resolveDisplayName(peerCtx.customer, peerCtx.profileCard),
      age: peerCtx.profileCard?.age ?? null,
    },
    favoriteGenres: resolveGenres(peerCtx.customer, peerCtx.profileCard, peerCtx.histories),
    frequentCinemas: resolveFrequentCinemas(peerCtx.customer, peerCtx.profileCard),
  };
};

const findOwnedActiveMatch = async (matchId, meId) => {
  const match = await Match.findOne({
    _id: matchId,
    status: MatchStatus.ACTIVE,
    $or: [{ customerA: meId }, { customerB: meId }],
  });
  if (!match) {
    throw new ApiError(404, 'Match không tồn tại hoặc không còn ACTIVE.');
  }
  return match;
};

export const blockMatch = async (email, matchId) => {
  const me = await findCustomerByEmail(email);
  const match = await findOwnedActiveMatch(matchId, me._id);
  match.status = MatchStatus.BLOCKED;
  await match.save();
  return toMatchResponse(match, me._id);
};

export const closeMatch = async (email, matchId) => {
  const me = await findCustomerByEmail(email);
  const match = await findOwnedActiveMatch(matchId, me._id);
  match.status = MatchStatus.CLOSED;
  await match.save();
  return toMatchResponse(match, me._id);
};

export const getMatches = async (email) => {
  const me = await findCustomerByEmail(email);
  const [reports, matches] = await Promise.all([
    CineMeetReport.find({ reporter: me._id }),
    Match.find({
      status: MatchStatus.ACTIVE,
      $or: [{ customerA: me._id }, { customerB: me._id }],
    }),
  ]);

  const reportedSet = new Set(reports.map((r) => r.reportedUser.toString()));
  const filtered = matches.filter((m) => {
    const peerId =
      m.customerA.toString() === me._id.toString()
        ? m.customerB.toString()
        : m.customerA.toString();
    return !reportedSet.has(peerId);
  });

  return Promise.all(filtered.map((m) => toMatchResponse(m, me._id)));
};

export const getLikedProfiles = async (email) => {
  const me = await findCustomerByEmail(email);
  const [reports, swipes] = await Promise.all([
    CineMeetReport.find({ reporter: me._id }),
    Swipe.find({ swiper: me._id, direction: SwipeDirection.RIGHT })
      .populate({ path: 'target', populate: { path: 'favoriteGenres' } })
      .sort({ swipedAt: -1 }),
  ]);

  const reportedSet = new Set(reports.map((r) => r.reportedUser.toString()));
  const latestMap = new Map();

  for (const s of swipes) {
    if (!s.target) continue;
    const tId = s.target._id.toString();
    if (!reportedSet.has(tId) && !latestMap.has(tId)) {
      latestMap.set(tId, s);
    }
  }

  const results = [];
  for (const swipe of latestMap.values()) {
    const profile = await ProfileCard.findOne({ ownerCustomer: swipe.target._id }).populate(
      'favoriteGenres'
    );
    results.push({
      customerId: swipe.target._id.toString(),
      avatar: resolveAvatar(swipe.target, profile),
      name: resolveDisplayName(swipe.target, profile),
      age: profile?.age ?? null,
      favoriteGenres: resolveGenres(swipe.target, profile, []),
      likedAt: swipe.swipedAt,
    });
  }
  return results;
};

export const getMatchById = async (email, matchId) => {
  const me = await findCustomerByEmail(email);
  const match = await Match.findOne({
    _id: matchId,
    $or: [{ customerA: me._id }, { customerB: me._id }],
  });
  if (!match) {
    throw new ApiError(404, 'Không tìm thấy match.');
  }

  const peerId =
    match.customerA.toString() === me._id.toString() ? match.customerB : match.customerA;
  const reported = await CineMeetReport.exists({
    reporter: me._id,
    reportedUser: peerId,
  });
  if (reported) {
    throw new ApiError(404, 'Không tìm thấy match.');
  }

  return toMatchResponse(match, me._id);
};