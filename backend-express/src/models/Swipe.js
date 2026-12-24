import mongoose from 'mongoose';
import { SwipeDirection } from '../constants/enums.js';

const swipeSchema = new mongoose.Schema(
  {
    direction: {
      type: String,
      enum: Object.values(SwipeDirection),
      required: true,
    },
    swipedAt: {
      type: Date,
      default: Date.now,
    },
    swiper: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    target: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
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

swipeSchema.index({ swiper: 1, target: 1 }, { unique: true });

const Swipe = mongoose.model('Swipe', swipeSchema);
export default Swipe;