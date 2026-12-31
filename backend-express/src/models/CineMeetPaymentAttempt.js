import mongoose from 'mongoose';

const cineMeetPaymentAttemptSchema = new mongoose.Schema({
  txnRef: { type: String, required: true, unique: true },
  groupBookingSession: { type: mongoose.Schema.Types.ObjectId, ref: 'GroupBookingSession', required: true },
  customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  participantPayment: { type: mongoose.Schema.Types.ObjectId, ref: 'ParticipantPayment', required: true },
  seat: { type: mongoose.Schema.Types.ObjectId, ref: 'Seat', required: true },
  amount: { type: Number, required: true },
  currency: { type: String, default: 'VND', required: true },
  // Return this only to the owner through the payment URL endpoint.
  paymentUrl: { type: String, select: false },
  booking: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking' },
  settlementVersion: { type: Number, default: 0, select: false },
  status: { type: String, enum: ['PENDING', 'PAID', 'FAILED', 'RECONCILE'], default: 'PENDING' },
  expiresAt: { type: Date, required: true },
  reconciliationReason: String,
  providerTransactionNo: { type: String, unique: true, sparse: true },
  completedAt: Date,
}, { timestamps: true });

export default mongoose.model('CineMeetPaymentAttempt', cineMeetPaymentAttemptSchema);
