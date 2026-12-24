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
    seatCount: {
      type: Number,
      default: 0,
    },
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