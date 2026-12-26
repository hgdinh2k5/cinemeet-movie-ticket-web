import mongoose from 'mongoose';

const comboSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
    },
    price: {
      type: Number,
      required: true,
    },
    imageUrl: {
      type: String,
    },
    category: {
      type: String,
      enum: ['COMBO', 'POPCORN', 'DRINK'],
      default: 'COMBO',
    },
    size: {
      type: String,
      enum: ['S', 'M', 'L'],
      default: 'M',
    },
    isActive: {
      type: Boolean,
      default: true,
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

const Combo = mongoose.model('Combo', comboSchema);
export default Combo;