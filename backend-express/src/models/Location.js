import mongoose from 'mongoose';

const locationSchema = new mongoose.Schema(
  {
    geocodeStatus: { type: String, enum: ['PENDING', 'VERIFIED'], default: 'PENDING' },
    geocodeProvider: String,
    geocodedAt: Date,
    normalizedAddress: String,
    precision: String,
    address: {
      type: String,
      trim: true,
    },
    ward: {
      type: String,
      trim: true,
    },
    district: {
      type: String,
      trim: true,
    },
    city: {
      type: String,
      trim: true,
    },
    country: {
      type: String,
      trim: true,
    },
    latitude: {
      type: Number,
      default: 0,
    },
    longitude: {
      type: Number,
      default: 0,
    },
    placeId: {
      type: String,
    },
    updatedAt: {
      type: Number, // Giữ kiểu Long timestamp (ms) giống Java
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

const Location = mongoose.model('Location', locationSchema);
export default Location;
