import Customer from '../models/Customer.js';
import ProfileCard from '../models/ProfileCard.js';
import Genre from '../models/Genre.js';
import Cinema from '../models/Cinema.js';
import Swipe from '../models/Swipe.js';
import Match from '../models/Match.js';
import ApiError from '../utils/apiError.util.js';

const trimToNull = (val) => (val && String(val).trim() ? String(val).trim() : null);

const findCustomer = async (email) => {
  const customer = await Customer.findOne({ email });
  if (!customer) throw new ApiError(404, 'Không tìm thấy thành viên');
  return customer;
};

const calculateCompatibility = (mineProfile, otherProfile) => {
  const mineGenres = mineProfile?.favoriteGenres || [];
  const otherGenres = otherProfile?.favoriteGenres || [];
  if (mineGenres.length === 0 || otherGenres.length === 0) return 0;

  const mineIds = new Set(mineGenres.map((g) => (g._id ? g._id.toString() : g.toString())));
  let common = 0;
  for (const g of otherGenres) {
    const id = g._id ? g._id.toString() : g.toString();
    if (mineIds.has(id)) common++;
  }
  const total = mineIds.size + otherGenres.length - common;
  return total === 0 ? 0 : Math.round((common * 10000) / total) / 100;
};

const toResponse = (customer, profile, viewerProfile) => {
  if (!profile) {
    return {
      customerId: customer._id.toString(),
      displayName: customer.fullName,
      favoriteGenres: [],
    };
  }

  return {
    customerId: customer._id.toString(),
    profileId: profile._id.toString(),
    displayName: profile.displayName,
    age: profile.age,
    avatarUrl: profile.avatarUrl || null,
    bio: profile.bio || null,
    cineMeetEnabled: profile.cineMeetEnabled,
    visibleToCustomer: profile.visibleToCustomer,
    compatibilityScore: calculateCompatibility(viewerProfile, profile),
    distanceInKm: profile.distanceInKm ?? null,
    frequentCinemaId: profile.frequentCinema?._id
      ? profile.frequentCinema._id.toString()
      : null,
    frequentCinemaName: profile.frequentCinema?.name || null,
    favoriteGenres: (profile.favoriteGenres || []).map((g) => ({
      id: g._id ? g._id.toString() : g.toString(),
      name: g.name || '',
    })),
  };
};

export const getMyProfile = async (email) => {
  const customer = await findCustomer(email);
  const profile = await ProfileCard.findOne({ ownerCustomer: customer._id })
    .populate('favoriteGenres')
    .populate('frequentCinema');
  return toResponse(customer, profile, profile);
};

export const saveMyProfile = async (email, request) => {
  const customer = await findCustomer(email);
  let profile = await ProfileCard.findOne({ ownerCustomer: customer._id });
  if (!profile) {
    profile = new ProfileCard({ ownerCustomer: customer._id });
  }

  const displayName = request.displayName ? String(request.displayName).trim() : '';
  const age = request.age !== undefined && request.age !== null ? Number(request.age) : profile.age;
  const enable =
    request.cineMeetEnabled !== undefined && request.cineMeetEnabled !== null
      ? Boolean(request.cineMeetEnabled)
      : profile.cineMeetEnabled;
  const visible =
    request.visibleToCustomer !== undefined && request.visibleToCustomer !== null
      ? Boolean(request.visibleToCustomer)
      : profile.visibleToCustomer;

  if (!displayName) {
    throw new ApiError(400, 'Tên hiển thị là bắt buộc');
  }
  if (!age || age < 18 || age > 100) {
    throw new ApiError(400, 'CineMeet chỉ dành cho thành viên từ 18 tuổi');
  }

  let genres = profile.favoriteGenres || [];
  if (Array.isArray(request.favoriteGenreIds)) {
    genres = await Genre.find({ _id: { $in: request.favoriteGenreIds } });
  }

  let cinemaId = profile.frequentCinema || null;
  if (request.frequentCinemaId !== undefined && request.frequentCinemaId !== null) {
    const cinema = await Cinema.findById(request.frequentCinemaId);
    if (!cinema) throw new ApiError(404, 'Không tìm thấy rạp thường đến');
    cinemaId = cinema._id;
  }

  if (enable && genres.length === 0) {
    throw new ApiError(
      400,
      'Vui lòng chọn ít nhất một thể loại yêu thích trước khi bật CineMeet'
    );
  }

  profile.displayName = displayName;
  profile.age = age;
  if (request.avatarUrl !== undefined) profile.avatarUrl = trimToNull(request.avatarUrl);
  if (request.bio !== undefined) profile.bio = trimToNull(request.bio);
  profile.favoriteGenres = genres.map((g) => g._id || g);
  profile.frequentCinema = cinemaId;
  profile.cineMeetEnabled = enable;
  profile.visibleToCustomer = enable && visible;

  await profile.save();
  customer.profileCard = profile._id;
  await customer.save();

  return getMyProfile(email);
};

export const discoverProfiles = async (email) => {
  const current = await findCustomer(email);
  const myProfile = await ProfileCard.findOne({ ownerCustomer: current._id });
  if (!myProfile || !myProfile.cineMeetEnabled) {
    throw new ApiError(400, 'Bạn cần hoàn thiện và bật hồ sơ CineMeet');
  }

  const [swipes, matches] = await Promise.all([
    Swipe.find({ swiper: current._id }),
    Match.find({ $or: [{ customerA: current._id }, { customerB: current._id }] }),
  ]);

  const excluded = new Set([current._id.toString()]);
  for (const s of swipes) excluded.add(s.target.toString());
  for (const m of matches) {
    excluded.add(m.customerA.toString());
    excluded.add(m.customerB.toString());
  }

  const profiles = await ProfileCard.find({
    cineMeetEnabled: true,
    visibleToCustomer: true,
    ownerCustomer: { $nin: Array.from(excluded) },
  })
    .populate('ownerCustomer')
    .populate('favoriteGenres')
    .populate('frequentCinema');

  return profiles
    .filter((p) => p.ownerCustomer)
    .map((p) => toResponse(p.ownerCustomer, p, myProfile));
};