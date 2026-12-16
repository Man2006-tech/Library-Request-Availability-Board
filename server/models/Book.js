import mongoose from 'mongoose';
import { CATEGORIES } from '../config/constants.js';

const schema = new mongoose.Schema({
  code: { type: String, required: true, unique: true },          // B101, B102 ...
  title: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
  author: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
  category: { type: String, required: true, enum: CATEGORIES },
  coverUrl: { type: String, trim: true, maxlength: 300, default: '' },
  totalCopies: { type: Number, required: true, min: 1, max: 50, default: 1 },
  availableCopies: { type: Number, required: true, min: 0, default: 1 },
  status: { type: String, enum: ['available', 'borrowed', 'reserved'], default: 'available' },
  isDeleted: { type: Boolean, default: false }                    // soft delete keeps loan history readable
}, { timestamps: true });

// the same title by the same author is catalogued once (case-insensitive)
schema.index({ title: 1, author: 1 },
  { unique: true, collation: { locale: 'en', strength: 2 }, partialFilterExpression: { isDeleted: false } });
schema.index({ category: 1 });
schema.index({ status: 1 });

export const Book = mongoose.model('Book', schema);
