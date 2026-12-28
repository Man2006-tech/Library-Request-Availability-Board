import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  _id: { type: String, default: 'default' },
  loanDays: { type: Number, required: true, min: 1, default: 14 },
  renewalDays: { type: Number, required: true, min: 1, default: 7 },
  maxRenewals: { type: Number, required: true, min: 0, default: 2 },
  finePerDay: { type: Number, required: true, min: 0, default: 50 },
  currency: { type: String, default: 'PKR' }
}, { timestamps: true });

export const LibraryPolicy = mongoose.model('LibraryPolicy', schema);