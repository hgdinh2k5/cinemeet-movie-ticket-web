import mongoose from 'mongoose';
import { SeatStatus, SeatType } from '../constants/enums.js';

const seatSchema = new mongoose.Schema(
  {
    columnNumber: {
      type: Number,
      required: true,
    },
    rowLabel: {
      type: String,
      required: true,
      trim: true,
    },
    seatType: {
      type: String,
      enum: Object.values(SeatType),
      default: SeatType.STANDARD,
    },
    status: {
      type: String,
      enum: Object.values(SeatStatus),
      default: SeatStatus.AVAILABLE,
    },
    room: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Room',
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

seatSchema.index({ room: 1, rowLabel: 1, columnNumber: 1 }, { unique: true });

const Seat = mongoose.model('Seat', seatSchema);
export default Seat;