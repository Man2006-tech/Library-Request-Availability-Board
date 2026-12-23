import mongoose from 'mongoose';
import { MAX_PHOTO_BYTES } from '../config/constants.js';

/** One small image per user, kept out of the users collection so user queries stay light. */
const schema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  contentType: { type: String, required: true, enum: ['image/jpeg', 'image/png', 'image/webp'] },
  data: {
    type: Buffer,
    required: true,
    validate: {
      validator: (buf) => {
        if (!buf) return false;
        const len = typeof buf.length === 'function' ? buf.length() : buf.length ?? buf.buffer?.length;
        return typeof len === 'number' && len > 0 && len <= MAX_PHOTO_BYTES;
      },
      message: 'The picture must be 2 MB or smaller.'
    }
  }
}, { timestamps: true });

export const ProfilePhoto = mongoose.model('ProfilePhoto', schema, 'profilePhotos');
