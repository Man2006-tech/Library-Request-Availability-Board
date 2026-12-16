import { validator, clean, isObject } from './common.js';
import { GENDERS } from '../config/constants.js';
import { localDate } from '../services/dates.js';
import { studentIdField } from './auth.js';

const TEXT_FIELDS = {
  profile: { city: ['City', 60], area: ['Area / locality', 80], address: ['Address', 160], bio: ['Biography', 300] },
  academic: {
    university: ['University', 100], school: ['School / faculty', 100], department: ['Department', 80],
    program: ['Degree / program', 80], academicYear: ['Academic year', 20], section: ['Section', 20],
    registrationNumber: ['Registration number', 30]
  }
};
const LIST_FIELDS = { profile: ['interests', 'skills'], academic: ['courses'] };

/**
 * Whitelist validation: only the fields named here are ever written, so role,
 * accountStatus, passwordHash or another user's id cannot be changed.
 */
export function validateProfile(body) {
  const top = validator(body);
  const errors = top.errors;
  const set = {};
  const name = top.text('name', 'Name', { min: 3, max: 50 });
  set.name = name;
  set.studentId = studentIdField(top);
  set.email = top.email();

  for (const group of ['profile', 'academic']) {
    const source = isObject(top.source[group]) ? top.source[group] : {};
    const v = validator(source);
    for (const [field, [label, max]] of Object.entries(TEXT_FIELDS[group])) {
      set[`${group}.${field}`] = v.text(field, label, { max });
    }
    for (const field of LIST_FIELDS[group]) {
      const raw = source[field] ?? [];
      if (!Array.isArray(raw) || raw.some((item) => typeof item !== 'string')) { v.errors[field] = 'Enter a list of short items.'; continue; }
      const items = [...new Set(raw.map(clean).filter(Boolean))];
      if (items.length > 10 || items.some((item) => item.length > 60)) v.errors[field] = 'At most 10 items of 60 characters each.';
      set[`${group}.${field}`] = items;
    }
    Object.assign(errors, v.errors);
  }

  const p = isObject(top.source.profile) ? top.source.profile : {};
  const a = isObject(top.source.academic) ? top.source.academic : {};

  const phone = typeof p.phone === 'string' ? p.phone.trim() : '';
  if (phone && !/^\+?[0-9 ()-]{7,20}$/.test(phone)) errors.phone = 'Use 7-20 digits; spaces, + ( ) and - are allowed.';
  set['profile.phone'] = phone;

  const gender = p.gender ?? '';
  if (!GENDERS.includes(gender)) errors.gender = 'Please choose one of the listed options.';
  set['profile.gender'] = gender;

  const dob = p.dateOfBirth ?? '';
  set['profile.dateOfBirth'] = null;
  if (dob) {
    const date = new Date(`${dob}T00:00:00.000Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dob) || Number.isNaN(date.getTime()) || !date.toISOString().startsWith(dob)
      || dob >= localDate(0) || dob < '1900-01-01') errors.dateOfBirth = 'Please enter a valid past date.';
    else set['profile.dateOfBirth'] = date;
  }

  for (const [field, min, max, label] of [['semester', 1, 12, 'Semester'], ['graduationYear', 2000, 2100, 'Graduation year']]) {
    const raw = a[field];
    const empty = raw === '' || raw === null || raw === undefined;
    const value = empty ? null : Number(raw);
    if (!empty && (!Number.isInteger(value) || value < min || value > max)) errors[field] = `${label} must be from ${min} to ${max}.`;
    set[`academic.${field}`] = value;
  }

  top.done();
  return set;
}
