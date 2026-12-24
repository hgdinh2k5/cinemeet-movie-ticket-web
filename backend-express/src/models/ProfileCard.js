import mongoose from 'mongoose';

const profileCardSchema = new mongoose.Schema(
  {
    age: {
      type: Number,
      default: 18,
    },
    avatarUrl: {
      type: String,
    },
    compatibilityScore: {
      type: Number,
      default: 0,
    },
    displayName: {
      type: String,
      trim: true,
    },
    distanceInKm: {
      type: Number,
      default: 0,
    },
    isVisibleToCustomer: {
      type: Boolean,
      default: true,
    },
    bio: {
      type: String,
    },
    cineMeetEnabled: {
      type: Boolean,
      default: false,
    },
    ownerCustomer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    favoriteGenres: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Genre',
      },
    ],
    frequentCinema: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Cinema',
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

const ProfileCard = mongoose.model('ProfileCard', profileCardSchema);
export default ProfileCard;