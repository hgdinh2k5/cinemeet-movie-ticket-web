import mongoose from 'mongoose';
import User from './User.js';
import { Role } from '../constants/enums.js';

const customerSchema = new mongoose.Schema({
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