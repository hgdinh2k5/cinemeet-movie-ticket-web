import mongoose from 'mongoose';
import { CinemaStatus } from '../constants/enums.js';

const cinemaSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    phoneNumber: {
      type: String,
      trim: true,
    },
    city: {
      type: String,
      required: true,
      trim: true,
    },
    address: {
      type: String,
      required: true,
      trim: true,
    },
    mapUrl: {
      type: String,
      trim: true,
    },
    status: {
      type: String,
      enum: Object.values(CinemaStatus),
      default: CinemaStatus.ACTIVE,
    },
    location: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Location',
    },
  },
  {
    toJSON: {
      virtuals: true,
      transform: (_, ret) => {
        ret.id = ret._id.toString();
        delete ret.__v;
        return ret;
      },
    },
    toObject: { virtuals: true },
  }
);

const Cinema = mongoose.model('Cinema', cinemaSchema);
export default Cinema;