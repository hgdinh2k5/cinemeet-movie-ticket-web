import mongoose from 'mongoose';
import { MatchStatus } from '../constants/enums.js';

const matchSchema = new mongoose.Schema(
  {
    conversationId: {
      type: String,
    },
    pairKey: { type: String, unique: true, sparse: true },
    matchedAt: {
      type: Date,
      default: Date.now,
    },
    status: {
      type: String,
      enum: Object.values(MatchStatus),
      default: MatchStatus.ACTIVE,
    },
    customerA: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    customerB: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    swipeA: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Swipe',
    },
    swipeB: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Swipe',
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

const Match = mongoose.model('Match', matchSchema);
export default Match;
