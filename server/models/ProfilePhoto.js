import mongoose from 'mongoose';
import { MAX_PHOTO_BYTES } from '../config/constants.js';

/** One small image per user, kept out of the users collection so user queries stay light. */
const schema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  contentType: { type: String, required: true, enum: ['image/jpeg', 'image/png', 'image/webp'] },
  data: { type: Buffer, required: true, validate: (buf) => buf.length <= MAX_PHOTO_BYTES }
}, { timestamps: true });

export const ProfilePhoto = mongoose.model('ProfilePhoto', schema, 'profilePhotos');
