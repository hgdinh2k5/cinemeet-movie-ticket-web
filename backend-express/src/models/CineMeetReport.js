import mongoose from 'mongoose';
import {
  CineMeetReportReason,
  CineMeetReportStatus,
  CineMeetReportTargetType,
} from '../constants/enums.js';

const cineMeetReportSchema = new mongoose.Schema(
  {
    reporter: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    reportedUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    reportedMessage: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Message',
    },
    targetType: {
      type: String,
      enum: Object.values(CineMeetReportTargetType),
      required: true,
    },
    reason: {
      type: String,
      enum: Object.values(CineMeetReportReason),
      required: true,
    },
    description: {
      type: String,
      maxlength: 1000,
    },
    // Snapshots lưu giữ bằng chứng tại thời điểm báo cáo
    reportedUserNameSnapshot: String,
    reportedUserEmailSnapshot: String,
    reportedUserAvatarSnapshot: String,
    reportedUserAgeSnapshot: Number,
    reportedUserBioSnapshot: String,
    messageContentSnapshot: String,
    messageSentAtSnapshot: Date,
    matchIdSnapshot: String,

    status: {
      type: String,
      enum: Object.values(CineMeetReportStatus),
      default: CineMeetReportStatus.PENDING,
      required: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
      required: true,
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    reviewStartedAt: Date,
    resolvedAt: Date,
    resolutionNote: {
      type: String,
      maxlength: 1000,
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

cineMeetReportSchema.index({ status: 1, createdAt: -1 });
cineMeetReportSchema.index({ reporter: 1 });
cineMeetReportSchema.index({ reportedUser: 1 });
cineMeetReportSchema.index({ reportedMessage: 1 });

const CineMeetReport = mongoose.model('CineMeetReport', cineMeetReportSchema);
export default CineMeetReport;