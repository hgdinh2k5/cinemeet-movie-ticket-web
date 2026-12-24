import mongoose from 'mongoose';
import { VoucherStatus, VoucherType } from '../constants/enums.js';

const voucherSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    description: {
      type: String,
    },
    discountValue: {
      type: Number,
      default: 0,
    },
    minimumOrderAmount: {
      type: Number,
      default: 0,
    },
    usageLimit: {
      type: Number,
      default: 0,
    },
    usedCount: {
      type: Number,
      default: 0,
    },
    startTime: {
      type: Date,
    },
    endTime: {
      type: Date,
    },
    status: {
      type: String,
      enum: Object.values(VoucherStatus),
      default: VoucherStatus.ACTIVE,
    },
    // Decorator Pattern fields
    voucherType: {
      type: String,
      enum: Object.values(VoucherType),
    },
    discountPercent: {
      type: Number,
    },
    buyQuantity: {
      type: Number,
    },
    freeQuantity: {
      type: Number,
    },
    minTickets: {
      type: Number,
    },
    maxDiscountAmount: {
      type: Number,
    },
    applicableCinemas: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Cinema',
      },
    ],
    applicableMovies: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Movie',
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

const Voucher = mongoose.model('Voucher', voucherSchema);
export default Voucher;