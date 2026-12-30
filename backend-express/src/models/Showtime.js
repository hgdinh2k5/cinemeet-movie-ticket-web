import mongoose from 'mongoose';
import { ShowtimeStatus } from '../constants/enums.js';

const showtimeSchema = new mongoose.Schema(
  {
    startTime: {
      type: Date,
      required: true,
    },
    endTime: {
      type: Date,
      required: true,
    },
    basePrice: {
      type: Number,
      required: true,
    },
    seatSurcharges: {
      STANDARD: { type: Number, default: 0 },
      VIP: { type: Number, default: 20000 },
      COUPLE: { type: Number, default: 40000 },
    },
    status: {
      type: String,
      enum: Object.values(ShowtimeStatus),
      default: ShowtimeStatus.AVAILABLE,
    },
    cinema: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Cinema',
      required: true,
    },
    room: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Room',
      required: true,
    },
    movie: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Movie',
      required: true,
    },
    vouchers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Voucher',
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

showtimeSchema.index({ room: 1, startTime: 1, endTime: 1 });
showtimeSchema.index({ movie: 1, status: 1, startTime: 1 });
showtimeSchema.index({ cinema: 1, status: 1, startTime: 1 });

const Showtime = mongoose.model('Showtime', showtimeSchema);
export default Showtime;