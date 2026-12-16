import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;
/** FIFO: the oldest createdAt (then _id) is at the front of the queue. */
const schema = new mongoose.Schema({
  book: { type: ObjectId, ref: 'Book', required: true },
  student: { type: ObjectId, ref: 'User', required: true }
}, { timestamps: true });

schema.index({ book: 1, student: 1 }, { unique: true });
schema.index({ book: 1, createdAt: 1, _id: 1 });

export const HoldQueue = mongoose.model('HoldQueue', schema, 'holdQueues');
