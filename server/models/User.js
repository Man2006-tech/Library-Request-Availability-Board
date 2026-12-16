import mongoose from 'mongoose';
import { GENDERS } from '../config/constants.js';

const text = (maxlength) => ({ type: String, trim: true, maxlength, default: '' });
const list = { type: [{ type: String, trim: true, maxlength: 60 }], default: [] };

const profileSchema = new mongoose.Schema({
  phone: text(20),
  dateOfBirth: { type: Date, default: null },
  gender: { type: String, enum: GENDERS, default: '' },
  city: text(60),
  area: text(80),
  address: text(160),        // optional and private: only the owner ever receives it
  bio: text(300),
  interests: list,
  skills: list
}, { _id: false });

const academicSchema = new mongoose.Schema({
  university: text(100),
  school: text(100),
  department: text(80),
  program: text(80),
  semester: { type: Number, min: 1, max: 12, default: null },
  academicYear: text(20),
  section: text(20),
  registrationNumber: text(30),
  courses: list,
  graduationYear: { type: Number, min: 2000, max: 2100, default: null }
}, { _id: false });

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, minlength: 3, maxlength: 50 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 120 },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['student', 'librarian'], default: 'student' },
  studentId: { type: String, trim: true, uppercase: true, match: /^[A-Z]{2,6}-[0-9]{3,6}$/ },
  accountStatus: { type: String, enum: ['active', 'disabled'], default: 'active' },
  profile: { type: profileSchema, default: () => ({}) },
  academic: { type: academicSchema, default: () => ({}) },
  photoUpdatedAt: { type: Date, default: null },
  sessionVersion: { type: Number, default: 0 }   // increased on sign-out to cancel old tokens
}, { timestamps: true });

// unique only for users that have a student ID (librarians have none)
userSchema.index({ studentId: 1 }, { unique: true, partialFilterExpression: { studentId: { $type: 'string' } } });

export const User = mongoose.model('User', userSchema);
