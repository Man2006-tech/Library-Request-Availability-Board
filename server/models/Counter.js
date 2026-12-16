import mongoose from 'mongoose';

/** Sequence numbers for the readable codes (B111, R003) - replaces AUTOINCREMENT. */
const schema = new mongoose.Schema({ _id: String, seq: { type: Number, default: 0 } });

export const Counter = mongoose.model('Counter', schema);
