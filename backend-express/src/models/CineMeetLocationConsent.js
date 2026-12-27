import mongoose from 'mongoose';

const cineMeetLocationConsentSchema = new mongoose.Schema({
  customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  sessionId: { type: String, required: true },
  consentVersion: { type: String, required: true },
  purpose: { type: String, required: true, default: 'CINEMEET_NEARBY_DISCOVER' },
  consentedAt: { type: Date, required: true },
  revokedAt: Date,
});

cineMeetLocationConsentSchema.index({ customer: 1, sessionId: 1 }, { unique: true });

export default mongoose.model('CineMeetLocationConsent', cineMeetLocationConsentSchema);
