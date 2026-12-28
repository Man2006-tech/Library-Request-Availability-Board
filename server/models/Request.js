import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;
const schema = new mongoose.Schema({
  code: { type: String, required: true, unique: true },          // R001 ...
  book: { type: ObjectId, ref: 'Book', required: true },
  student: { type: ObjectId, ref: 'User', required: true },
  status: { type: String, enum: ['pending', 'approved', 'rejected', 'cancelled', 'expired'], default: 'pending' },
  pickupDate: { type: String, default: '', match: /^$|^\d{4}-\d{2}-\d{2}$/ },
  note: { type: String, default: '', maxlength: 140 },
  rejectReason: { type: String, default: '', maxlength: 140 },
  autoFromQueue: { type: Boolean, default: false },
  pickupDeadline: { type: Date, default: null },
  resolvedAt: { type: Date, default: null },
  resolvedBy: { type: ObjectId, ref: 'User', default: null }
}, { timestamps: true });

// one pending request per student per book
schema.index({ student: 1, book: 1 }, { unique: true, partialFilterExpression: { status: 'pending' } });
schema.index({ student: 1, createdAt: -1 });
schema.index({ status: 1, createdAt: 1 });

export const Request = mongoose.model('Request', schema);