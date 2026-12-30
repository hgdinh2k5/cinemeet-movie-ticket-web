import mongoose from 'mongoose';
import { PaymentMethod, PaymentStatus } from '../constants/enums.js';

const paymentSchema = new mongoose.Schema(
  {
    paymentUrl: { type: String, select: false },
    amount: {
      type: Number,
      required: true,
    },
    transactionCode: {
      type: String,
    },
    paidAt: {
      type: Date,
    },
    paymentMethod: {
      type: String,
      enum: Object.values(PaymentMethod),
    },
    status: {
      type: String,
      enum: Object.values(PaymentStatus),
      default: PaymentStatus.UNPAID,
    },
    booking: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
    },
    participantPayment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ParticipantPayment',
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

const Payment = mongoose.model('Payment', paymentSchema);
export default Payment;
