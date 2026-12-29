import mongoose from 'mongoose';
import { GroupBookingStatus } from '../constants/enums.js';

const groupBookingSessionSchema = new mongoose.Schema(
  {
    conversationId: {
      type: String,
    },
    seatSelectionVersion: { type: Number, default: 0 },
    expiresAt: {
      type: Date,
    },
    status: {
      type: String,
      enum: Object.values(GroupBookingStatus),
      default: GroupBookingStatus.WAITING,
    },
    showtime: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Showtime',
    },
    match: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Match',
    },
    invitation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'MovieDate',
      unique: true,
      sparse: true,
    },
    participants: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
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

const GroupBookingSession = mongoose.model('GroupBookingSession', groupBookingSessionSchema);
export default GroupBookingSession;
