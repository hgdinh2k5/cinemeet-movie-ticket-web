import mongoose from 'mongoose';
import { MovieStatus } from '../constants/enums.js';

const movieSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    englishTitle: {
      type: String,
      trim: true,
    },
    description: {
      type: String,
    },
    director: {
      type: String,
      trim: true,
    },
    cast: {
      type: String,
    },
    country: {
      type: String,
      trim: true,
    },
    language: {
      type: String,
      trim: true,
    },
    ageRating: {
      type: String,
      trim: true,
    },
    duration: {
      type: Number, // Tính bằng phút
      default: 0,
    },
    images: {
      type: String, // Poster URL
    },
    banner: {
      type: String, // Banner URL
    },
    trailers: {
      type: String, // Trailer URL
    },
    releaseDate: {
      type: Date,
    },
    createdBy: {
      type: String,
    },
    averageRating: {
      type: Number,
      default: 0,
    },
    status: {
      type: String,
      enum: Object.values(MovieStatus),
      default: MovieStatus.COMING_SOON,
    },
    genres: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Genre',
      },
    ],
  },
  {
    timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' },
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

const Movie = mongoose.model('Movie', movieSchema);
export default Movie;