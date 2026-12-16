import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { LoginAttempt } from '../models/LoginAttempt.js';
import { LOGIN_LIMIT } from '../config/constants.js';
import { startSession, endSession } from '../middleware/auth.js';
import { ApiError, conflict } from '../services/errors.js';
import { validateRegister, validateLogin } from '../validators/auth.js';
import { userView } from '../services/views.js';

const ROUNDS = 12;
let dummyHash; // compared when the email is unknown, so timing does not reveal it

export async function register(req, res) {
  const { name, studentId, email, password } = validateRegister(req.body);
  const fields = {};
  if (await User.exists({ email })) fields.email = 'That email is already registered.';
  if (await User.exists({ studentId })) fields.studentId = 'That student ID is already registered.';
  if (Object.keys(fields).length) throw conflict('That email or student ID is already registered.', fields);

  const passwordHash = await bcrypt.hash(password, ROUNDS);
  const user = await User.create({ name, studentId, email, passwordHash, role: 'student' }); // role is fixed here
  startSession(res, user);
  res.status(201).json({ data: { user: userView(user) } });
}

export async function login(req, res) {
  const { email, password } = validateLogin(req.body);
  const who = { email, ip: req.ip };
  if (await LoginAttempt.countDocuments(who) >= LOGIN_LIMIT.attempts) {
    throw new ApiError(429, 'too_many_attempts', 'Too many failed sign-in attempts. Please wait a few minutes.');
  }
  dummyHash ??= await bcrypt.hash('not-a-real-password', ROUNDS);
  const user = await User.findOne({ email }).select('+passwordHash');
  const ok = await bcrypt.compare(password, user?.passwordHash || dummyHash);
  if (!user || !ok || user.accountStatus !== 'active') {
    await LoginAttempt.create(who);
    throw new ApiError(401, 'invalid_credentials', 'Incorrect email or password.');
  }
  await LoginAttempt.deleteMany(who);
  startSession(res, user);
  res.json({ data: { user: userView(user) } });
}

export async function logout(req, res) {
  await User.updateOne({ _id: req.user._id }, { $inc: { sessionVersion: 1 } });
  endSession(res);
  res.json({ data: { signedOut: true } });
}

export const me = (req, res) => res.json({ data: { user: userView(req.user) } });
