import mongoose from 'mongoose';

const supportRequestSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    title: {
      type: String,
      required: true,
      maxlength: 150,
    },
    content: {
      type: String,
      required: true,
    },
    issueType: {
      type: String,
      required: true,
      maxlength: 50,
    },
    status: {
      type: String,
      required: true,
      maxlength: 30,
      default: 'Chờ xử lý',
    },
  },
  {
    timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' },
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

const SupportRequest = mongoose.model('SupportRequest', supportRequestSchema);
export default SupportRequest;