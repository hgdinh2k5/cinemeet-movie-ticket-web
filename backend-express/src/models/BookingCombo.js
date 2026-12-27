import mongoose from 'mongoose';
import { ComboFulfillmentStatus } from '../constants/enums.js';

const bookingComboSchema = new mongoose.Schema(
  {
    booking: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
      required: true,
    },
    combo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Combo',
      required: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
    },
    unitPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    price: {
      type: Number,
      min: 0,
    },
    totalPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    fulfillmentStatus: {
      type: String,
      enum: Object.values(ComboFulfillmentStatus),
      default: ComboFulfillmentStatus.UNPAID,
    },
    receivedAt: {
      type: Date,
    },
    receivedByStaff: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
  }
);

export default mongoose.model('BookingCombo', bookingComboSchema);
