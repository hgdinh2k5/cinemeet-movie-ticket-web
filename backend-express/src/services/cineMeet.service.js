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
import * as realtimePublisher from './cineMeetRealtime.service.js';
import ApiError from '../utils/apiError.util.js';

const DISCOVER_RESPONSE_LIMIT = 5;
const DISCOVER_RADIUS_KM = 10;
const MIN_COMPATIBILITY_SCORE = 40;
const LEFT_SWIPE_COOLDOWN_DAYS = 3;
const ALL_MATCH_STATUSES = [MatchStatus.ACTIVE, MatchStatus.BLOCKED, MatchStatus.CLOSED];
const hasCoordinates = (location) => location &&
  Number.isFinite(location.latitude) && Math.abs(location.latitude) <= 90 &&
  Number.isFinite(location.longitude) && Math.abs(location.longitude) <= 180 &&
  !(location.latitude === 0 && location.longitude === 0);
const normalizeArea = (value) => String(value || '').trim().toLocaleLowerCase('vi-VN')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
const areaKey = (location) => {
  const city = normalizeArea(location?.city);
  const district = normalizeArea(location?.district);
  return city && district ? `${normalizeArea(location?.country || 'Vietnam')}|${city}|${district}` : null;
};
const distanceLabel = (km) => km < 1 ? 'Dưới 1 km'
  : km <= 3 ? '1–3 km' : km <= 5 ? '3–5 km' : '5–10 km';
const compareProfileLocations = (source, target) => {
  if (hasCoordinates(source) && hasCoordinates(target)) {
    const km = compatibilityService.distanceInKm(source, target);
    return km <= DISCOVER_RADIUS_KM ? { km, label: distanceLabel(km) } : null;
  }
  const sourceArea = areaKey(source);
  return sourceArea && sourceArea === areaKey(target)
    ? { km: null, label: 'Cùng quận/huyện', distanceScoreOverride: 90 } : null;
};

const findCustomerByEmail = async (email) => {
  const customer = await Customer.findOne({ email });
  if (!customer) throw new ApiError(401, 'Không xác thực được người dùng.');
  return customer;
};

const findCustomerById = async (id) => {
  const customer = await Customer.findById(id);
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

const buildCustomerContext = async (customer, location = null) => {
  const [populatedCustomer, profile, histories] = await Promise.all([
    Customer.findById(customer._id)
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
    location,
    histories,
  };
};

const buildCustomerContexts = async (ids, activeOnly = false, locationByOwner = new Map()) => {
  if (ids.length === 0) return new Map();
  const [customers, profiles, histories] = await Promise.all([
    Customer.find({ _id: { $in: ids }, ...(activeOnly ? { status: AccountStatus.ACTIVE } : {}) })
      .populate('favoriteGenres').populate('frequentCinemas'),
    ProfileCard.find({ ownerCustomer: { $in: ids } })
      .populate('favoriteGenres').populate('frequentCinema'),
    MovieHistory.find({ customer: { $in: ids } }).populate({
      path: 'movie', populate: { path: 'genres' },
    }),
  ]);
  const profileByOwner = new Map(profiles.map((profile) => [profile.ownerCustomer.toString(), profile]));
  const historiesByOwner = new Map();
  for (const history of histories) {
    const id = history.customer.toString();
    if (!historiesByOwner.has(id)) historiesByOwner.set(id, []);
    historiesByOwner.get(id).push(history);
  }
  return new Map(customers.map((customer) => [customer._id.toString(), {
    customer, profileCard: profileByOwner.get(customer._id.toString()) || null,
    location: locationByOwner.get(customer._id.toString()) || null,
    histories: historiesByOwner.get(customer._id.toString()) || [],
  }]));
};

export const discover = async (email) => {
  const me = await findCustomerByEmail(email);
  if (me.status !== AccountStatus.ACTIVE ||
      !await ProfileCard.exists({ ownerCustomer: me._id, cineMeetEnabled: true })) {
    throw new ApiError(409, 'CineMeet không khả dụng cho tài khoản này');
  }
  const myLocation = me.currentLocation ? await Location.findById(me.currentLocation).lean() : null;
  if (!hasCoordinates(myLocation) && !areaKey(myLocation)) {
    throw new ApiError(409, 'Hãy cập nhật ít nhất tỉnh/thành và quận/huyện trong Profile để dùng Discover');
  }
  const meCtx = await buildCustomerContext(me, hasCoordinates(myLocation) ? myLocation : null);
  const cooldownThreshold = new Date(
    Date.now() - LEFT_SWIPE_COOLDOWN_DAYS * 24 * 60 * 60 * 1000
  );

  const [reports, excludedSwipes, existingMatches, enabledProfiles] = await Promise.all([
    CineMeetReport.find({ $or: [{ reporter: me._id }, { reportedUser: me._id }] }),
    Swipe.find({
      swiper: me._id,
      $or: [{ direction: SwipeDirection.RIGHT },
        { direction: SwipeDirection.LEFT, swipedAt: { $gt: cooldownThreshold } }],
    }),
    Match.find({
      $or: [{ customerA: me._id }, { customerB: me._id }],
      status: { $in: ALL_MATCH_STATUSES },
    }),
    ProfileCard.find({ cineMeetEnabled: true, isVisibleToCustomer: true, age: { $gte: 18 } }),
  ]);

  const excludedIds = new Set([me._id.toString()]);
  reports.forEach((r) => excludedIds.add(
    r.reporter.toString() === me._id.toString() ? r.reportedUser.toString() : r.reporter.toString()));
  excludedSwipes.forEach((s) => excludedIds.add(s.target.toString()));
  existingMatches.forEach((m) => {
    excludedIds.add(m.customerA.toString());
    excludedIds.add(m.customerB.toString());
  });

  const enabledOwnerIds = enabledProfiles
    .map((p) => p.ownerCustomer.toString())
    .filter((id) => !excludedIds.has(id));

  const eligibleCustomers = await Customer.find({ _id: { $in: enabledOwnerIds },
    status: AccountStatus.ACTIVE, currentLocation: { $ne: null } }).select('_id currentLocation');
  const profileLocations = await Location.find({
    _id: { $in: eligibleCustomers.map((customer) => customer.currentLocation) },
  }).lean();
  const locationsById = new Map(profileLocations.map((location) => [location._id.toString(), location]));
  const comparisons = new Map();
  const locationForScore = new Map();
  for (const customer of eligibleCustomers) {
    const location = locationsById.get(customer.currentLocation.toString());
    const comparison = compareProfileLocations(myLocation, location);
    if (!comparison) continue;
    const id = customer._id.toString();
    comparisons.set(id, comparison);
    locationForScore.set(id, comparison.km === null ? null : location);
  }
  const candidateContexts = await buildCustomerContexts([...comparisons.keys()], true, locationForScore);

  const items = [];
  for (const candCtx of candidateContexts.values()) {
    const cand = candCtx.customer;
    const comparison = comparisons.get(cand._id.toString());
    const score = compatibilityService.calculateScore(meCtx, candCtx,
      { distanceScoreOverride: comparison.distanceScoreOverride });
    if (score < MIN_COMPATIBILITY_SCORE) continue;

    items.push({
      customerId: cand._id.toString(),
      avatar: resolveAvatar(candCtx.customer, candCtx.profileCard),
      name: resolveDisplayName(candCtx.customer, candCtx.profileCard),
      age: candCtx.profileCard?.age ?? null,
      bio: candCtx.profileCard?.bio?.trim() || null,
      distanceKm: comparison.km === null ? null : Math.max(1, Math.ceil(comparison.km)),
      distanceLabel: comparison.label,
      favoriteGenres: resolveGenres(candCtx.customer, candCtx.profileCard, candCtx.histories),
      frequentCinemas: resolveFrequentCinemas(candCtx.customer, candCtx.profileCard),
      compatibilityScore: score,
      _exactDistance: comparison.km ?? Number.POSITIVE_INFINITY,
    });
  }

  return items
    .sort((a, b) => b.compatibilityScore - a.compatibilityScore ||
      a._exactDistance - b._exactDistance || a.customerId.localeCompare(b.customerId))
    .slice(0, DISCOVER_RESPONSE_LIMIT)
    .map(({ _exactDistance, ...publicProfile }) => publicProfile);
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

  const existing = await Swipe.findOne({ swiper: me._id, target: target._id });
  if (existing?.direction === SwipeDirection.RIGHT) {
    throw new ApiError(409, 'Bạn đã thích hồ sơ này');
  }
  const now = new Date();
  const cooldownThreshold = new Date(now.getTime() - LEFT_SWIPE_COOLDOWN_DAYS * 86400000);
  if (existing && existing.swipedAt > cooldownThreshold) {
    throw new ApiError(409, 'Hồ sơ này đang trong thời gian tạm ẩn');
  }
  try {
    if (existing) {
      const changed = await Swipe.findOneAndUpdate({ _id: existing._id, direction: SwipeDirection.LEFT,
        swipedAt: { $lte: cooldownThreshold } }, { $set: { swipedAt: now } }, { returnDocument: 'after' });
      if (!changed) throw new ApiError(409, 'Hồ sơ này đang trong thời gian tạm ẩn');
    } else {
      await Swipe.create({ swiper: me._id, target: target._id,
        direction: SwipeDirection.LEFT, swipedAt: now });
    }
  } catch (error) {
    if (error.code === 11000) throw new ApiError(409, 'Hồ sơ này đã được xử lý');
    throw error;
  }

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

  const existingSwipe = await Swipe.findOne({ swiper: me._id, target: target._id });
  if (existingSwipe?.direction === SwipeDirection.RIGHT) {
    throw new ApiError(409, 'Bạn đã thích hồ sơ này');
  }
  const cooldownThreshold = new Date(Date.now() - LEFT_SWIPE_COOLDOWN_DAYS * 86400000);
  if (existingSwipe && existingSwipe.swipedAt > cooldownThreshold) {
    throw new ApiError(409, 'Hồ sơ này đang trong thời gian tạm ẩn');
  }
  let mySwipe;
  try {
    mySwipe = existingSwipe
      ? await Swipe.findOneAndUpdate({ _id: existingSwipe._id, direction: SwipeDirection.LEFT,
          swipedAt: { $lte: cooldownThreshold } },
        { $set: { direction: SwipeDirection.RIGHT, swipedAt: new Date() } }, { returnDocument: 'after' })
      : await Swipe.create({ swiper: me._id, target: target._id,
          direction: SwipeDirection.RIGHT, swipedAt: new Date() });
    if (!mySwipe) throw new ApiError(409, 'Hồ sơ này đã được xử lý');
  } catch (error) {
    if (error.code === 11000) throw new ApiError(409, 'Hồ sơ này đã được xử lý');
    throw error;
  }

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
  await Match.init();
  const pairKey = [me._id.toString(), target._id.toString()].sort().join(':');
  let savedMatch;
  try {
    savedMatch = await Match.create({
    customerA: me._id,
    customerB: target._id,
    pairKey,
    swipeA: mySwipe._id,
    swipeB: oppositeSwipe._id,
    matchedAt: new Date(),
    status: MatchStatus.ACTIVE,
    conversationId,
    });
  } catch (error) {
    if (error.code === 11000) throw new ApiError(409, 'Hai người đã có Match');
    throw error;
  }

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

const serializeMatchResponse = (match, meId, peerCtx) => {
  const peerId =
    match.customerA.toString() === meId.toString() ? match.customerB : match.customerA;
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

const toMatchResponse = async (match, meId) => {
  const peerId = match.customerA.toString() === meId.toString() ? match.customerB : match.customerA;
  return serializeMatchResponse(match, meId, await buildCustomerContext({ _id: peerId }));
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
  realtimePublisher.publishMatch(matchId, 'MATCH_UPDATED', { matchId, status: match.status });
  return toMatchResponse(match, me._id);
};

export const closeMatch = async (email, matchId) => {
  const me = await findCustomerByEmail(email);
  const match = await findOwnedActiveMatch(matchId, me._id);
  match.status = MatchStatus.CLOSED;
  await match.save();
  realtimePublisher.publishMatch(matchId, 'MATCH_UPDATED', { matchId, status: match.status });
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

  const peerIds = filtered.map((match) =>
    match.customerA.toString() === me._id.toString() ? match.customerB : match.customerA);
  const peerContexts = await buildCustomerContexts(peerIds);
  return filtered.map((match, index) =>
    serializeMatchResponse(match, me._id, peerContexts.get(peerIds[index].toString())));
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

  const profiles = await ProfileCard.find({
    ownerCustomer: { $in: [...latestMap.values()].map((swipe) => swipe.target._id) },
  }).populate('favoriteGenres');
  const profileByOwner = new Map(profiles.map((profile) => [profile.ownerCustomer.toString(), profile]));
  const results = [];
  for (const swipe of latestMap.values()) {
    const profile = profileByOwner.get(swipe.target._id.toString());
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
