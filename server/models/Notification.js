import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;
const schema = new mongoose.Schema({
  recipient: { type: ObjectId, ref: 'User', required: true },
  type: { type: String, enum: ['queue_ready', 'request_approved', 'request_rejected'], required: true },
  message: { type: String, required: true, maxlength: 300 },
  book: { type: ObjectId, ref: 'Book', default: null },
  readAt: { type: Date, default: null }
}, { timestamps: true });

schema.index({ recipient: 1, createdAt: -1 });

export const Notification = mongoose.model('Notification', schema);
