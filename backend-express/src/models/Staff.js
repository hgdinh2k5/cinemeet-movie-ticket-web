import mongoose from 'mongoose';
import User from './User.js';
import { Role } from '../constants/enums.js';

const staffSchema = new mongoose.Schema({
  position: {
    type: String,
    trim: true,
  },
  workingCinema: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Cinema',
    required: true,
  },
});

const Staff = User.discriminator(Role.STAFF, staffSchema);
export default Staff;