import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { SESSION_HOURS } from '../config/constants.js';
import { User } from '../models/User.js';
import { ApiError, forbidden } from '../services/errors.js';

export const COOKIE = 'lrab_token';

const cookieOptions = () => ({ httpOnly: true, sameSite: 'lax', secure: env.isProduction, path: '/' });

export function startSession(res, user) {
  const token = jwt.sign({ sub: String(user._id), v: user.sessionVersion || 0 }, env.jwtSecret,
    { expiresIn: `${SESSION_HOURS}h`, algorithm: 'HS256' });
  res.cookie(COOKIE, token, { ...cookieOptions(), maxAge: SESSION_HOURS * 3600000 });
}

export const endSession = (res) => res.clearCookie(COOKIE, cookieOptions());

/** 401 unless a valid token belongs to an active user. The role is read from the database. */
export async function requireAuth(req, res, next) {
  const signIn = new ApiError(401, 'unauthenticated', 'Please sign in to continue.');
  const token = req.cookies?.[COOKIE];
  if (!token) throw signIn;
  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] });
  } catch {
    throw signIn;
  }
  const user = await User.findById(payload.sub);
  if (!user || user.accountStatus !== 'active' || user.sessionVersion !== payload.v) throw signIn;
  req.user = user;
  next();
}

export const requireRole = (role) => (req, res, next) => {
  if (req.user.role !== role) throw forbidden(`Forbidden: this action needs the ${role} role.`);
  next();
};
