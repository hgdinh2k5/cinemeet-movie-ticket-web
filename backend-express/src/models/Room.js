import mongoose from 'mongoose';
import { RoomStatus, RoomType } from '../constants/enums.js';

const roomSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    roomCode: {
      type: String,
      trim: true,
    },
    layoutPreset: {
      type: String,
      enum: ['STANDARD_8X10', 'VIP_10X12', 'IMAX_12X14'],
      default: 'STANDARD_8X10',
    },
    seatCount: {
      type: Number,
      default: 0,
    },
    seats: [
      {
        _id: false,
        seatCode: {
          type: String,
          trim: true,
          default: '',
        },
        row: {
          type: String,
          required: true,
          trim: true,
        },
        col: {
          type: Number,
          required: true,
        },
        type: {
          type: String,
          enum: ['STANDARD', 'VIP', 'COUPLE', 'AISLE'],
          required: true,
        },
      },
    ],
    roomType: {
      type: String,
      enum: Object.values(RoomType),
      default: RoomType.STANDARD_2D,
    },
    status: {
      type: String,
      enum: Object.values(RoomStatus),
      default: RoomStatus.ACTIVE,
    },
    cinema: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Cinema',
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

const Room = mongoose.model('Room', roomSchema);
export default Room;