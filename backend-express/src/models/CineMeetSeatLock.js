import mongoose from 'mongoose';

const cineMeetSeatLockSchema = new mongoose.Schema({
  showtime: { type: mongoose.Schema.Types.ObjectId, ref: 'Showtime', required: true },
  seat: { type: mongoose.Schema.Types.ObjectId, ref: 'Seat', required: true },
  customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  groupBookingSession: { type: mongoose.Schema.Types.ObjectId, ref: 'GroupBookingSession', required: true },
  expiresAt: { type: Date, required: true },
  paid: { type: Boolean, default: false },
});

cineMeetSeatLockSchema.index({ showtime: 1, seat: 1 }, { unique: true });

export default mongoose.model('CineMeetSeatLock', cineMeetSeatLockSchema);
