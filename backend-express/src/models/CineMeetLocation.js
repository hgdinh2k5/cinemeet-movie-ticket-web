import mongoose from 'mongoose';

const cineMeetLocationSchema = new mongoose.Schema({
  customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  sessionId: { type: String, required: true },
  point: {
    type: { type: String, enum: ['Point'], default: 'Point', required: true },
    coordinates: { type: [Number], required: true },
  },
  accuracyMeters: { type: Number, required: true, min: 0 },
  capturedAt: { type: Date, required: true },
  receivedAt: { type: Date, required: true },
  expiresAt: { type: Date, required: true },
  consentVersion: { type: String, required: true },
  consentedAt: { type: Date, required: true },
});

cineMeetLocationSchema.index({ point: '2dsphere' });
cineMeetLocationSchema.index({ customer: 1, sessionId: 1 }, { unique: true });
cineMeetLocationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model('CineMeetLocation', cineMeetLocationSchema);
