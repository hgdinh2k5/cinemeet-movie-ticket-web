import mongoose from 'mongoose';
import User from './User.js';
import { Role } from '../constants/enums.js';

const adminSchema = new mongoose.Schema({});

const Admin = User.discriminator(Role.ADMIN, adminSchema);
export default Admin;