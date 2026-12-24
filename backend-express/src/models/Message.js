import mongoose from 'mongoose';

const messageSchema = new mongoose.Schema(
  {
    content: {
      type: String,
      required: true,
    },
    conversationId: {
      type: String,
    },
    sentAt: {
      type: Date,
      default: Date.now,
    },
    isRead: {
      type: Boolean,
      default: false,
    },
    match: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Match',
    },
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    sharedMovie: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Movie',
    },
    groupBookingSession: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'GroupBookingSession',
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

messageSchema.index({ match: 1, sentAt: 1 });
messageSchema.index({ groupBookingSession: 1, sentAt: 1 });

const Message = mongoose.model('Message', messageSchema);
export default Message;