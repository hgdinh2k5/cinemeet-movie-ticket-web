import mongoose from 'mongoose';
import { LogAction, LogLevel } from '../constants/enums.js';

const systemLogSchema = new mongoose.Schema(
  {
    description: {
      type: String,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
    isSecurityEvent: {
      type: Boolean,
      default: false,
    },
    action: {
      type: String,
      enum: Object.values(LogAction),
    },
    level: {
      type: String,
      enum: Object.values(LogLevel),
      default: LogLevel.INFO,
    },
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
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

const SystemLog = mongoose.model('SystemLog', systemLogSchema);
export default SystemLog;