import { validator } from './common.js';

export function studentIdField(v) {
  const value = v.text('studentId', 'Student ID', { min: 1, max: 14 }).toUpperCase();
  if (!v.errors.studentId && !/^[A-Z]{2,6}-[0-9]{3,6}$/.test(value)) {
    v.errors.studentId = 'Letters, a hyphen, then digits - for example CS-12345.';
  }
  return value;
}

/** Only these four values are read, so a "role" sent by the client is ignored. */
export function validateRegister(body) {
  const v = validator(body);
  const name = v.text('name', 'Name', { min: 3, max: 50 });
  const studentId = studentIdField(v);
  const email = v.email();
  if (!v.errors.email && !email.endsWith('@seecs.edu.pk')) {
    v.errors.email = 'Only @seecs.edu.pk email addresses are allowed for registration.';
  }
  const password = typeof v.source.password === 'string' ? v.source.password : '';
  if (!password) v.errors.password = 'Password is required.';
  else if (password.length < 6) v.errors.password = 'Password must be at least 6 characters.';
  else if (Buffer.byteLength(password) > 72) v.errors.password = 'Password is too long (72 bytes at most).';
  if (v.source.confirmPassword !== password) v.errors.confirmPassword = 'Passwords do not match.';
  v.done();
  return { name, studentId, email, password };
}

export function validateLogin(body) {
  const v = validator(body);
  const email = v.email();
  const password = typeof v.source.password === 'string' ? v.source.password : '';
  if (!password) v.errors.password = 'Password is required.';
  else if (password.length > 200) v.errors.password = 'Password is too long.';
  v.done();
  return { email, password };
}
