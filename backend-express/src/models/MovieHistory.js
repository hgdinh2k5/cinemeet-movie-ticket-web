import mongoose from 'mongoose';

const movieHistorySchema = new mongoose.Schema(
  {
    watchedAt: {
      type: Date,
      default: Date.now,
    },
    showtime: {
      type: Date,
    },
    movie: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Movie',
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    cinema: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Cinema',
    },
    watchedGenres: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Genre',
      },
    ],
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

const MovieHistory = mongoose.model('MovieHistory', movieHistorySchema);
export default MovieHistory;