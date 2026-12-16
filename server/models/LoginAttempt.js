import mongoose from 'mongoose';
import { LOGIN_LIMIT } from '../config/constants.js';

/** Failed sign-ins. MongoDB deletes each record automatically after the window. */
const schema = new mongoose.Schema({
  email: { type: String, required: true },
  ip: { type: String, required: true },
  createdAt: { type: Date, default: Date.now, expires: LOGIN_LIMIT.windowSeconds }
});
schema.index({ email: 1, ip: 1 });

export const LoginAttempt = mongoose.model('LoginAttempt', schema, 'loginAttempts');
