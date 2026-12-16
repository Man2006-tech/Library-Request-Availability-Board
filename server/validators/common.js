import mongoose from 'mongoose';
import { ApiError } from '../services/errors.js';

export const clean = (value) => String(value).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();

export const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Collects field errors, then throws one 422 response. */
export function validator(input) {
  const source = isObject(input) ? input : {};
  const errors = {};
  return {
    source,
    errors,
    text(field, label, { min = 0, max }) {
      const raw = source[field] ?? '';
      if (typeof raw !== 'string') { errors[field] = `${label} must be text.`; return ''; }
      const value = clean(raw);
      if (!value && min > 0) errors[field] = `${label} is required.`;
      else if (value && value.length < min) errors[field] = `${label} must be at least ${min} characters.`;
      else if (value.length > max) errors[field] = `${label} must be at most ${max} characters.`;
      return value;
    },
    email(field = 'email') {
      const value = typeof source[field] === 'string' ? source[field].trim().toLowerCase() : '';
      if (!value) errors[field] = 'Email is required.';
      else if (value.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) errors[field] = 'Please enter a valid email address.';
      return value;
    },
    done() {
      if (Object.keys(errors).length) {
        throw new ApiError(422, 'validation_failed', 'Please correct the highlighted fields.', errors);
      }
    }
  };
}

export function objectId(value, label = 'ID') {
  if (typeof value !== 'string' || !/^[a-f0-9]{24}$/i.test(value) || !mongoose.isValidObjectId(value)) {
    throw new ApiError(400, 'invalid_id', `That ${label} is not valid.`);
  }
  return value;
}
