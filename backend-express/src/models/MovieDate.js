import mongoose from 'mongoose';
import { MovieDateStatus } from '../constants/enums.js';

const movieDateSchema = new mongoose.Schema(
  {
    proposedAt: {
      type: Date,
      default: Date.now,
    },
    expiresAt: {
      type: Date,
    },
    status: {
      type: String,
      enum: Object.values(MovieDateStatus),
      default: MovieDateStatus.PROPOSED,
    },
    proposer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    movie: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Movie',
    },
    showtime: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Showtime',
    },
    match: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Match',
    },
    groupBookingSession: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'GroupBookingSession',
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

movieDateSchema.index({ match: 1 }, {
  unique: true,
  partialFilterExpression: { status: MovieDateStatus.PROPOSED },
  name: 'one_proposed_movie_date_per_match',
});

const MovieDate = mongoose.model('MovieDate', movieDateSchema);
export default MovieDate;
