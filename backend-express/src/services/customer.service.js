import Customer from '../models/Customer.js';
import User from '../models/User.js';
import ProfileCard from '../models/ProfileCard.js';
import Location from '../models/Location.js';
import Cinema from '../models/Cinema.js';
import Genre from '../models/Genre.js';
import { AccountStatus } from '../constants/enums.js';
import { uploadBufferToCloudinary } from '../config/cloudinary.js';
import { buildDateRangeFilter } from '../utils/dateFilter.util.js';
import ApiError from '../utils/apiError.util.js';
const normalizeAddress = (input) => Object.fromEntries(
  ['address', 'ward', 'district', 'city', 'country'].map((field) => {
    const value = String(input?.[field] ?? '').trim().replace(/\s+/g, ' ');
    if (value.length > 200 || /[\x00-\x1f]/.test(value)) throw new ApiError(400, 'Địa chỉ liên hệ không hợp lệ');
    return [field, value];
  }),
);

const toProfileCardResponse = (profile) => {
  if (!profile) return null;

  const genres = Array.isArray(profile.favoriteGenres) ? profile.favoriteGenres : [];
  return {
    id: profile._id.toString(),
    age: profile.age,
    bio: profile.bio,
    cineMeetEnabled: profile.cineMeetEnabled,
    avatarUrl: profile.avatarUrl,
    favoriteGenreIds: genres.map((g) => (g._id ? g._id.toString() : g.toString())),
    favoriteGenres: genres
      .filter((g) => g && g.name)
      .map((g) => ({
        id: g._id.toString(),
        name: g.name,
      })),
  };
};

const toCustomerResponse = (customer) => ({
  id: customer._id.toString(),
  fullName: customer.fullName,
  profileCard: toProfileCardResponse(customer.profileCard),
  currentLocation: customer.currentLocation
    ? {
        id: customer.currentLocation._id.toString(),
        address: customer.currentLocation.address,
        ward: customer.currentLocation.ward,
        district: customer.currentLocation.district,
        city: customer.currentLocation.city,
        country: customer.currentLocation.country,
        geocodeStatus: customer.currentLocation.geocodeStatus ?? 'PENDING',
        normalizedAddress: customer.currentLocation.normalizedAddress,
        geocodeProvider: customer.currentLocation.geocodeProvider,
        latitude: customer.currentLocation.latitude,
        longitude: customer.currentLocation.longitude,
      }
    : null,
});

export const getCustomerByEmail = async (email) => {
  const customer = await Customer.findOne({ email })
    .populate({
      path: 'profileCard',
      populate: { path: 'favoriteGenres' },
    })
    .populate('currentLocation');

  if (!customer) {
    throw new ApiError(404, 'Customer not found');
  }
  return toCustomerResponse(customer);
};

export const updateCustomerProfile = async (email, updatedProfile) => {
  if (updatedProfile.currentLocation) normalizeAddress(updatedProfile.currentLocation);
  const customer = await Customer.findOne({ email })
    .populate('profileCard')
    .populate('currentLocation');

  if (!customer) {
    throw new ApiError(404, 'Customer not found');
  }

  const nextFullName =
    updatedProfile.fullName != null ? updatedProfile.fullName : updatedProfile.name;
  if (nextFullName != null) {
    customer.fullName = nextFullName;
    await User.updateOne({ _id: customer._id }, { $set: { fullName: nextFullName } });
  }

  if (updatedProfile.profileCard) {
    let profile = customer.profileCard;
    if (!profile) {
      profile = new ProfileCard({ ownerCustomer: customer._id });
    }

    if (updatedProfile.profileCard.age !== undefined) {
      profile.age = updatedProfile.profileCard.age;
    }
    if (updatedProfile.profileCard.bio !== undefined) {
      profile.bio = updatedProfile.profileCard.bio;
    }
    if (updatedProfile.profileCard.cineMeetEnabled !== undefined) {
      const enabled = Boolean(updatedProfile.profileCard.cineMeetEnabled);
      profile.cineMeetEnabled = enabled;
      profile.isVisibleToCustomer = enabled;
    }
    if (Array.isArray(updatedProfile.profileCard.favoriteGenreIds)) {
      const uniqueIds = [...new Set(updatedProfile.profileCard.favoriteGenreIds)];
      const genres = await Genre.find({ _id: { $in: uniqueIds } });
      if (genres.length !== uniqueIds.length) {
        throw new ApiError(400, 'Danh sách thể loại yêu thích không hợp lệ');
      }
      profile.favoriteGenres = uniqueIds;
    }

    await profile.save();
    customer.profileCard = profile._id;
  }

  if (updatedProfile.currentLocation) {
    let location = customer.currentLocation;
    if (!location) {
      location = new Location();
    }
    const addressChanged = ['address', 'ward', 'district', 'city', 'country'].some((field) =>
      String(location[field] ?? '').trim() !== String(updatedProfile.currentLocation[field] ?? '').trim());
    if (addressChanged && !location.isNew) {
      const [anotherCustomerUsesLocation, cinemaUsesLocation] = await Promise.all([
        Customer.exists({ _id: { $ne: customer._id }, currentLocation: location._id }),
        Cinema.exists({ location: location._id }),
      ]);
      if (anotherCustomerUsesLocation || cinemaUsesLocation) location = new Location();
    }
    location.address = updatedProfile.currentLocation.address;
    location.ward = updatedProfile.currentLocation.ward;
    location.district = updatedProfile.currentLocation.district;
    location.city = updatedProfile.currentLocation.city;
    location.country = updatedProfile.currentLocation.country;
    // Coordinates of an older Profile address must not survive an address edit.
    if (addressChanged) {
      location.latitude = 0;
      location.longitude = 0;
      location.geocodeStatus = 'PENDING';
      location.placeId = undefined;
      location.geocodedAt = undefined;
      location.geocodeProvider = undefined;
      location.normalizedAddress = undefined;
      location.precision = undefined;
    }
    Object.assign(location, normalizeAddress(updatedProfile.currentLocation));
    await location.save();
    customer.currentLocation = location._id;
  }

  await customer.save();
  return getCustomerByEmail(email);
};

export const updateAvatar = async (email, file) => {
  if (!file) {
    throw new ApiError(400, 'Vui lòng chọn file ảnh đại diện');
  }

  const customer = await Customer.findOne({ email }).populate('profileCard');
  if (!customer) {
    throw new ApiError(404, 'Customer not found');
  }

  const avatarUrl = await uploadBufferToCloudinary(file.buffer, 'avatars');

  let profile = customer.profileCard;
  if (!profile) {
    profile = new ProfileCard({ ownerCustomer: customer._id });
  }
  profile.avatarUrl = avatarUrl;
  await profile.save();

  customer.avatarUrl = avatarUrl;
  customer.profileCard = profile._id;
  await customer.save();

  return getCustomerByEmail(email);
};

const escapeRegex = (str) => String(str).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Các hàm dành cho Admin (ManagerCustomerController)
export const getAllCustomersForAdmin = async (query = {}) => {
  const filter = {};
  if (query.status && query.status !== 'ALL') {
    const normalizedStatus = String(query.status).trim().toUpperCase();
    filter.status = normalizedStatus === 'BLOCKED' ? AccountStatus.LOCKED : normalizedStatus;
  }
  const dateRange = buildDateRangeFilter(query.fromDate, query.toDate);
  if (dateRange) {
    filter.createdAt = dateRange;
  }
  if (query.search && String(query.search).trim()) {
    const regex = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [{ fullName: regex }, { email: regex }, { phoneNumber: regex }];
  }

  const customers = await Customer.find(filter).populate('profileCard').sort({ createdAt: -1 });
  return customers.map((c) => ({
    id: c._id.toString(),
    email: c.email,
    fullName: c.fullName,
    phoneNumber: c.phoneNumber,
    loyaltyPoints: c.loyaltyPoints,
    status: c.status,
    createdAt: c.createdAt,
    avatarUrl: c.profileCard?.avatarUrl || c.avatarUrl || null,
  }));
};

export const blockCustomerAccount = async (customerId) => {
  const customer = await Customer.findByIdAndUpdate(
    customerId,
    { status: AccountStatus.LOCKED },
    { new: true }
  );
  if (!customer) throw new ApiError(404, 'Customer not found');
};

export const unblockCustomerAccount = async (customerId) => {
  const customer = await Customer.findByIdAndUpdate(
    customerId,
    { status: AccountStatus.ACTIVE },
    { new: true }
  );
  if (!customer) throw new ApiError(404, 'Customer not found');
};

export const getCustomerDetail = async (customerId) => {
  const customer = await Customer.findById(customerId).populate('profileCard');
  if (!customer) throw new ApiError(404, 'Customer not found');

  const profile = customer.profileCard;
  const avatar = profile?.avatarUrl || customer.avatarUrl || null;

  return {
    id: customer._id.toString(),
    email: customer.email,
    fullName: customer.fullName,
    age: profile ? profile.age : null,
    bio: profile ? profile.bio : null,
    loyaltyPoints: customer.loyaltyPoints,
    status: customer.status,
    createdAt: customer.createdAt,
    avatar,
  };
};
