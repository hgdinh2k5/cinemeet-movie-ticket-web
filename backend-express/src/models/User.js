import mongoose from 'mongoose';
import { AccountStatus, Role } from '../constants/enums.js';

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    fullName: {
      type: String,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
    },
    phoneNumber: {
      type: String,
      unique: true,
      sparse: true, // Cho phép nhiều user null/trống phoneNumber mà không lỗi unique
      trim: true,
    },
    avatarUrl: {
      type: String,
    },
    birthDate: {
      type: Date,
    },
    role: {
      type: String,
      enum: Object.values(Role),
      required: true,
    },
    status: {
      type: String,
      enum: Object.values(AccountStatus),
      default: AccountStatus.ACTIVE,
    },
  },
  {
    timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' },
    discriminatorKey: 'userType',
    toJSON: {
      virtuals: true,
      transform: (_, ret) => {
        ret.id = ret._id.toString();
        delete ret.__v;
        delete ret.passwordHash; // Không bao giờ lộ passwordHash qua JSON
        return ret;
      },
    },
    toObject: { virtuals: true },
  }
);

const User = mongoose.model('User', userSchema);
export default User;