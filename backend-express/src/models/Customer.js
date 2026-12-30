import mongoose from 'mongoose';
import User from './User.js';
import { Role } from '../constants/enums.js';

const customerSchema = new mongoose.Schema({
  preferenceSurveyStatus: {
    type: String,
    enum: ['PENDING', 'COMPLETED', 'SKIPPED'],
  },
  preferenceSurveyUpdatedAt: Date,
  preferredActors: { type: [String], default: undefined },
  preferredDirectors: { type: [String], default: undefined },
  preferredLanguages: { type: [String], default: undefined },
  preferenceInteractions: [{
    movie: { type: mongoose.Schema.Types.ObjectId, ref: 'Movie', required: true },
    kind: { type: String, enum: ['DETAIL', 'RECOMMENDATION', 'SEARCH'], default: 'DETAIL' },
    at: { type: Date, default: Date.now },
  }],
  loyaltyPoints: {
    type: Number,
    default: 0,
  },
  profileCard: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ProfileCard',
  },
  currentLocation: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Location',
  },
  frequentCinemas: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Cinema',
    },
  ],
  favoriteGenres: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Genre',
    },
  ],
});

const Customer = User.discriminator(Role.CUSTOMER, customerSchema);
export default Customer;
