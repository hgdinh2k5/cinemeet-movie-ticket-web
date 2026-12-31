import mongoose from 'mongoose';
import { GroupMemberStatus } from '../constants/enums.js';

const participantPaymentSchema = new mongoose.Schema(
  {
    amount: {
      type: Number,
      default: 0,
    },
    status: {
      type: String,
      enum: Object.values(GroupMemberStatus),
      default: GroupMemberStatus.UNPAID,
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    groupBookingSession: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'GroupBookingSession',
    },
    booking: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking' },
    seatHold: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SeatHold',
    },
    seat: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Seat',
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

const ParticipantPayment = mongoose.model('ParticipantPayment', participantPaymentSchema);
export default ParticipantPayment;