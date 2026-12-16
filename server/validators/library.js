import { validator, clean } from './common.js';
import { CATEGORIES, RULES } from '../config/constants.js';
import { localDate } from '../services/dates.js';

export function validateBook(body) {
  const v = validator(body);
  const title = v.text('title', 'Title', { min: 2, max: 80 });
  const author = v.text('author', 'Author', { min: 2, max: 60 });
  const category = typeof v.source.category === 'string' ? v.source.category : '';
  if (!CATEGORIES.includes(category)) v.errors.category = 'Please choose a valid category.';
  const totalCopies = Number(v.source.totalCopies ?? 1);
  if (!Number.isInteger(totalCopies) || totalCopies < 1 || totalCopies > 50) v.errors.totalCopies = 'Copies must be a whole number from 1 to 50.';
  const coverUrl = v.text('coverUrl', 'Cover URL', { max: 300 });
  if (coverUrl && !v.errors.coverUrl && !/^https:\/\/[^\s"'<>]+$/.test(coverUrl)) v.errors.coverUrl = 'The cover must be an https:// address.';
  v.done();
  return { title, author, category, totalCopies, coverUrl };
}

export function validateRequest(body) {
  const v = validator(body);
  if (typeof v.source.bookId !== 'string' || !v.source.bookId) v.errors.bookId = 'Please choose a book.';
  let pickupDate = v.source.pickupDate ?? '';
  if (pickupDate !== '') {
    const real = typeof pickupDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(pickupDate)
      && !Number.isNaN(Date.parse(pickupDate)) && new Date(pickupDate).toISOString().startsWith(pickupDate);
    if (!real) v.errors.pickupDate = 'Please enter a valid date.';
    else if (pickupDate < localDate(0)) v.errors.pickupDate = 'That date is in the past.';
    else if (pickupDate > localDate(RULES.pickupWindowDays)) v.errors.pickupDate = 'Please choose a date within the next 7 days.';
  }
  const note = v.text('note', 'Note', { max: 140 });
  v.done();
  return { bookId: v.source.bookId, pickupDate, note };
}

export function validateReason(body) {
  const v = validator(body);
  const reason = v.text('reason', 'Reason', { min: 5, max: 140 });
  v.done();
  return reason;
}

const SORTS = {
  title: { title: 1, _id: 1 },
  author: { author: 1, title: 1 },
  newest: { createdAt: -1, _id: -1 },
  availability: { availableCopies: -1, title: 1 }
};

/** Build a safe MongoDB filter from the query string (no operator injection). */
export function bookQuery(query) {
  const v = validator(query);
  const q = v.text('q', 'Search text', { max: 60 });
  const category = v.text('category', 'Category', { max: 40 });
  const status = v.text('status', 'Availability', { max: 12 });
  if (category && !CATEGORIES.includes(category)) v.errors.category = 'Unknown category.';
  if (status && !['available', 'borrowed', 'reserved'].includes(status)) v.errors.status = 'Unknown status.';
  v.done();

  const filter = { isDeleted: false };
  if (category) filter.category = category;
  if (status) filter.status = status;
  const terms = clean(q).split(/\s+/).filter(Boolean).slice(0, 6);
  if (terms.length) {
    filter.$and = terms.map((term) => {
      const pattern = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      return { $or: ['title', 'author', 'category', 'code'].map((field) => ({ [field]: pattern })) };
    });
  }
  const page = Math.max(1, Math.trunc(Number(query.page)) || 1);
  const limit = Math.min(100, Math.max(1, Math.trunc(Number(query.limit)) || 9));
  const sortKey = Object.hasOwn(SORTS, query.sort) ? query.sort : 'title';
  return { filter, page, limit, sort: SORTS[sortKey] };
}
