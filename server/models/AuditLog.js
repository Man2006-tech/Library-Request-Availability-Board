import mongoose from 'mongoose';
import { AUDIT_ACTIONS } from '../enhancements/auditCsv.mjs';

const schema = new mongoose.Schema({
  actorId: { type: String, required: true },
  actorRole: { type: String, enum: ['librarian'], required: true },
  action: { type: String, enum: AUDIT_ACTIONS, required: true },
  targetType: { type: String, required: true },
  targetId: { type: String, required: true },
  details: { type: String, default: '', maxlength: 500 },
  createdAt: { type: Date, default: Date.now }
}, { versionKey: false });

schema.index({ createdAt: -1 });
schema.index({ action: 1, createdAt: -1 });

export const AuditLog = mongoose.model('AuditLog', schema);