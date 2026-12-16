import { env } from '../config/env.js';
import { ApiError } from '../services/errors.js';

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * CSRF protection for cookie authentication. A foreign website cannot add a
 * custom header without passing CORS, and its Origin will not match.
 */
export function csrfGuard(req, res, next) {
  if (SAFE.has(req.method)) return next();
  const origin = req.get('origin');
  const sameHost = origin && (() => { try { return new URL(origin).host === req.get('host'); } catch { return false; } })();
  if (req.get('x-requested-with') !== 'XMLHttpRequest' || (origin && origin !== env.clientOrigin && !sameHost)) {
    throw new ApiError(403, 'csrf_invalid', 'This request was blocked for security reasons.');
  }
  next();
}
