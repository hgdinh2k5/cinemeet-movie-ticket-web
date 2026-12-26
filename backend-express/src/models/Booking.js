import mongoose from 'mongoose';
import { BookingStatus, ComboFulfillmentStatus } from '../constants/enums.js';

const bookingComboSchema = new mongoose.Schema(
  {
    combo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Combo',
      required: true,
    },
    quantity: {
      type: Number,
      required: true,
    },
    price: {
      type: Number,
      required: true,
    },
    fulfillmentStatus: {
      type: String,
      enum: Object.values(ComboFulfillmentStatus),
      default: ComboFulfillmentStatus.UNPAID,
      required: true,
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
    toJSON: {
      virtuals: true,
      transform: (_, ret) => {
        ret.id = ret._id.toString();
        return ret;
      },
    },
  }
);

const bookingSchema = new mongoose.Schema(
  {
    bookingDate: {
      type: Date,
      default: Date.now,
    },
    paymentDeadline: {
      type: Date,
    },
    basePrice: {
      type: Number,
      default: 0,
    },
    discountAmount: {
      type: Number,
      default: 0,
    },
    subtotal: {
      type: Number,
      default: 0,
    },
    totalAmount: {
      type: Number,
      default: 0,
    },
    status: {
      type: String,
      enum: Object.values(BookingStatus),
      default: BookingStatus.PENDING,
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    showtime: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Showtime',
    },
    voucher: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Voucher',
    },
    groupBookingSession: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'GroupBookingSession',
    },
    receivedByStaff: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    checkedInBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    fnbDeliveredBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    ticketStatus: {
      type: String,
      enum: ['UNUSED', 'USED'],
      default: 'UNUSED',
    },
    fnbStatus: {
      type: String,
      enum: ['NONE', 'PENDING', 'DELIVERED'],
      default: 'NONE',
    },
    bookingChannel: {
      type: String,
      enum: ['ONLINE', 'POS'],
      default: 'ONLINE',
    },
    bookingCombos: [bookingComboSchema],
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

const Booking = mongoose.model('Booking', bookingSchema);
export default Booking;