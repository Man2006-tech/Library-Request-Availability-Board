import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;
const overrideSchema = new mongoose.Schema({
  byRole: { type: String, required: true },
  reason: { type: String, required: true, maxlength: 250 },
  previousDueDate: { type: Date, required: true },
  extendedTo: { type: Date, required: true },
  at: { type: Date, required: true }
}, { _id: false });

const schema = new mongoose.Schema({
  book: { type: ObjectId, ref: 'Book', required: true },
  student: { type: ObjectId, ref: 'User', required: true },
  request: { type: ObjectId, ref: 'Request', default: null },
  borrowedAt: { type: Date, required: true, default: Date.now },
  dueAt: { type: Date, required: true },
  returnedAt: { type: Date, default: null },
  active: { type: Boolean, default: true },                       // false once returned
  renewals: { type: Number, default: 0, min: 0 },
  fineAmount: { type: Number, default: 0, min: 0 },
  fineStatus: { type: String, enum: ['none', 'unpaid', 'paid'], default: 'none' },
  finePaidAt: { type: Date, default: null },
  overrideHistory: { type: [overrideSchema], default: [] }
}, { timestamps: true });

schema.index({ student: 1, book: 1 }, { unique: true, partialFilterExpression: { active: true } });
schema.index({ student: 1, active: 1, dueAt: 1 });
schema.index({ book: 1, active: 1 });

export const Loan = mongoose.model('Loan', schema);