import mongoose from 'mongoose';
import Customer from '../models/Customer.js';
import ProfileCard from '../models/ProfileCard.js';
import Genre from '../models/Genre.js';
import Movie from '../models/Movie.js';
import ApiError from '../utils/apiError.util.js';

export async function findCustomer(email) {
  const customer = await Customer.findOne({ email });
  if (!customer) throw new ApiError(404, 'Không tìm thấy khách hàng');
  return customer;
}

export function effectiveGenres(customer, profile) {
  if (!profile) return customer.favoriteGenres || [];
  const profileGenres = profile?.favoriteGenres || [];
  return profileGenres.length || customer.preferenceSurveyStatus === 'COMPLETED'
    ? profileGenres
    : customer.favoriteGenres || [];
}

export async function getPreferences(email) {
  const customer = await findCustomer(email);
  const profile = customer.profileCard ? await ProfileCard.findById(customer.profileCard).lean() : null;
  return {
    status: customer.preferenceSurveyStatus || null,
    genreIds: effectiveGenres(customer, profile).map(String),
    actors: customer.preferredActors || [],
    directors: customer.preferredDirectors || [],
    languages: customer.preferredLanguages || [],
  };
}

function names(value) {
  if (!Array.isArray(value) || value.length > 20 ||
      value.some(v => typeof v !== 'string' || !v.trim() || v.trim().length > 80)) {
    throw new ApiError(400, 'Danh sách sở thích không hợp lệ');
  }
  return [...new Set(value.map(v => v.trim()))];
}

export async function savePreferences(email, body = {}) {
  const ids = body.genreIds;
  if (!Array.isArray(ids) || ids.length > 100 || ids.some(id => typeof id !== 'string' || !mongoose.isValidObjectId(id))) {
    throw new ApiError(400, 'Danh sách thể loại không hợp lệ');
  }
  const unique = [...new Set(ids)];
  if (await Genre.countDocuments({ _id: { $in: unique } }) !== unique.length) {
    throw new ApiError(400, 'Thể loại không tồn tại');
  }
  const updates = { favoriteGenres: unique, preferenceSurveyStatus: 'COMPLETED', preferenceSurveyUpdatedAt: new Date() };
  for (const [input, field] of Object.entries({ actors: 'preferredActors', directors: 'preferredDirectors', languages: 'preferredLanguages' })) {
    if (body[input] !== undefined) updates[field] = names(body[input]);
  }
  const customer = await findCustomer(email);
  if (customer.profileCard) await ProfileCard.updateOne({ _id: customer.profileCard, ownerCustomer: customer._id }, { $set: { favoriteGenres: unique } });
  await Customer.updateOne({ _id: customer._id }, { $set: updates });
  return getPreferences(email);
}

export async function skipSurvey(email) {
  const customer = await findCustomer(email);
  await Customer.updateOne({ _id: customer._id, preferenceSurveyStatus: 'PENDING' }, {
    $set: { preferenceSurveyStatus: 'SKIPPED', preferenceSurveyUpdatedAt: new Date() }
  });
  return getPreferences(email);
}

export async function recordInteraction(email, movieId, kind = 'DETAIL') {
  if (!['DETAIL', 'RECOMMENDATION', 'SEARCH'].includes(kind)) throw new ApiError(400, 'Loại tương tác không hợp lệ');
  const ids = Array.isArray(movieId) ? movieId : [movieId];
  if (!ids.length || ids.length > 5 || ids.some(id => typeof id !== 'string' || !mongoose.isValidObjectId(id))) {
    throw new ApiError(400, 'Phim không hợp lệ');
  }
  const unique = [...new Set(ids)];
  if (await Movie.countDocuments({ _id: { $in: unique } }) !== unique.length) throw new ApiError(404, 'Không tìm thấy phim');
  const customer = await findCustomer(email);
  await Customer.updateOne({ _id: customer._id }, {
    $push: { preferenceInteractions: { $each: unique.map(movie => ({ movie, kind, at: new Date() })), $slice: -100 } }
  });
  return { recorded: true };
}

