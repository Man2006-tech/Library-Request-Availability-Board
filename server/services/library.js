/**
 * Library business rules (ported from Assignment 2: includes/library.php).
 * Every write starts with a guarded atomic update, then records the rest.
 */
import { Book } from '../models/Book.js';
import { Request } from '../models/Request.js';
import { Loan } from '../models/Loan.js';
import { HoldQueue } from '../models/HoldQueue.js';
import { Notification } from '../models/Notification.js';
import { Counter } from '../models/Counter.js';
import { RULES } from '../config/constants.js';
import { ApiError, conflict, forbidden, notFound } from './errors.js';
import { addDays, endOfDayIn } from './dates.js';
import { withTransaction } from './transaction.js';

const FIFO = { createdAt: 1, _id: 1 };

export async function nextSequence(name, session = null) {
  const counter = await Counter.findOneAndUpdate(
    { _id: name }, { $inc: { seq: 1 } }, { returnDocument: 'after', upsert: true, session });
  return counter.seq;
}

export async function findBook(id, session = null) {
  const book = await Book.findOne({ _id: id, isDeleted: false }).session(session);
  if (!book) throw notFound('Book');
  return book;
}

/** Keep the status label in step with the copy counter. */
export async function syncStatus(bookId, session = null) {
  const book = await Book.findById(bookId).session(session);
  if (!book) return null;
  let status = 'available';
  if (book.availableCopies === 0) {
    status = (await Loan.exists({ book: bookId, active: true }).session(session)) ? 'borrowed' : 'reserved';
  }
  if (book.status !== status) {
    book.status = status;
    await book.save({ session });
  }
  return book;
}

async function createRequest(data, session) {
  const code = 'R' + String(await nextSequence('request', session)).padStart(3, '0');
  const [request] = await Request.create([{ ...data, code }], { session });
  return request;
}

async function notify(data, session) {
  await Notification.create([data], { session });
}

/**
 * A copy has become free: give it to the FIRST student in the queue (FIFO) as a
 * pending request and notify them; with no queue the copy returns to the shelf.
 */
async function promoteOrRelease(bookId, session) {
  const first = await HoldQueue.findOneAndDelete({ book: bookId }, { sort: FIFO, session });
  if (first) {
    await createRequest({ book: bookId, student: first.student, note: 'Created automatically from the hold queue.' }, session);
    const book = await Book.findById(bookId).session(session);
    await notify({
      recipient: first.student,
      type: 'queue_ready',
      book: bookId,
      message: `"${book.title}" is now reserved for you. A librarian will review your request.`
    }, session);
  } else {
    await Book.updateOne({ _id: bookId }, { $inc: { availableCopies: 1 } }, { session });
  }
  await syncStatus(bookId, session);
  return first ? first.student : null;
}

export async function requestBook(student, bookId, { pickupDate = '', note = '' } = {}) {
  return withTransaction(async (session) => {
    const book = await findBook(bookId, session);
    const who = { student: student._id, book: book._id };
    if (await Loan.exists({ ...who, active: true }).session(session)) throw conflict('You already have this book on loan.');
    if (await Request.exists({ ...who, status: 'pending' }).session(session)) throw conflict('You already have a pending request for this book.');

    const loans = await Loan.countDocuments({ student: student._id, active: true }).session(session);
    const pending = await Request.countDocuments({ student: student._id, status: 'pending' }).session(session);
    if (loans + pending >= RULES.maxActive) {
      throw new ApiError(422, 'limit_reached', `Limit reached: you can have at most ${RULES.maxActive} loans and pending requests.`);
    }

    // atomic: only succeeds while a copy is still free
    const taken = await Book.findOneAndUpdate(
      { _id: book._id, isDeleted: false, availableCopies: { $gt: 0 } },
      { $inc: { availableCopies: -1 } }, { returnDocument: 'after', session });
    if (!taken) throw conflict(`"${book.title}" is no longer available. Join its hold queue instead.`);

    try {
      const request = await createRequest({ ...who, pickupDate, note }, session);
      await syncStatus(book._id, session);
      return request;
    } catch (err) {
      if (!session) await Book.updateOne({ _id: book._id }, { $inc: { availableCopies: 1 } });
      throw err;
    }
  });
}

export async function cancelRequest(student, requestId) {
  return withTransaction(async (session) => {
    const existing = await Request.findById(requestId).session(session);
    if (!existing) throw notFound('Request');
    if (String(existing.student) !== String(student._id)) throw forbidden('This is not your request.');
    const request = await Request.findOneAndUpdate(
      { _id: requestId, status: 'pending' },
      { status: 'cancelled', resolvedAt: new Date() }, { returnDocument: 'after', session });
    if (!request) throw conflict('Only pending requests can be cancelled.');
    await promoteOrRelease(request.book, session);
    return request;
  });
}

async function takePending(requestId, update, session) {
  const request = await Request.findOneAndUpdate({ _id: requestId, status: 'pending' }, update, { returnDocument: 'after', session });
  if (request) return request;
  if (await Request.exists({ _id: requestId }).session(session)) throw conflict('This request was already processed.');
  throw notFound('Request');
}

/** Approving a request issues the book: a loan with a due date is created. */
export async function approveRequest(librarian, requestId) {
  return withTransaction(async (session) => {
    const request = await takePending(requestId,
      { status: 'approved', resolvedAt: new Date(), resolvedBy: librarian._id }, session);
    const [loan] = await Loan.create([{
      book: request.book, student: request.student, request: request._id, dueAt: endOfDayIn(RULES.loanDays)
    }], { session });
    const book = await syncStatus(request.book, session);
    await notify({
      recipient: request.student, type: 'request_approved', book: request.book,
      message: `Your request ${request.code} for "${book.title}" was approved. The book has been issued to you.`
    }, session);
    return { request, loan, book };
  });
}

export async function rejectRequest(librarian, requestId, reason) {
  return withTransaction(async (session) => {
    const request = await takePending(requestId,
      { status: 'rejected', rejectReason: reason, resolvedAt: new Date(), resolvedBy: librarian._id }, session);
    const book = await Book.findById(request.book).session(session);
    await notify({
      recipient: request.student, type: 'request_rejected', book: request.book,
      message: `Your request ${request.code} for "${book.title}" was rejected: ${reason}`
    }, session);
    await promoteOrRelease(request.book, session);
    return { request };
  });
}

export async function joinQueue(student, bookId) {
  return withTransaction(async (session) => {
    const book = await findBook(bookId, session);
    const who = { student: student._id, book: book._id };
    if (book.availableCopies > 0) throw conflict('This book is available - request it directly.');
    if (await Loan.exists({ ...who, active: true }).session(session)) throw conflict('You already have this book on loan.');
    if (await Request.exists({ ...who, status: 'pending' }).session(session)) throw conflict('You already have a pending request for this book.');
    if (await HoldQueue.exists(who).session(session)) throw conflict('You are already in this queue.');
    const [entry] = await HoldQueue.create([who], { session });
    const position = await HoldQueue.countDocuments({ book: book._id }).session(session);
    return { entry, book, position };
  });
}

/** Why a loan cannot be renewed, or null when it can. */
export function renewBlockReason(loan, waiting, now = new Date()) {
  if (!loan.active) return 'This loan has already been returned.';
  if (loan.dueAt < now) return 'Overdue books cannot be renewed. Please return it.';
  if (loan.renewals >= RULES.maxRenewals) return `Renewal limit reached (${RULES.maxRenewals} renewals).`;
  if (waiting > 0) return 'Other students are waiting for this book.';
  return null;
}

export async function renewLoan(student, loanId) {
  const loan = await Loan.findById(loanId);
  if (!loan) throw notFound('Loan');
  if (String(loan.student) !== String(student._id)) throw forbidden('This is not your loan.');
  const reason = renewBlockReason(loan, await HoldQueue.countDocuments({ book: loan.book }));
  if (reason) throw conflict(reason);
  const renewed = await Loan.findOneAndUpdate(
    { _id: loan._id, active: true, renewals: loan.renewals },
    { dueAt: addDays(loan.dueAt, RULES.renewDays), $inc: { renewals: 1 } }, { returnDocument: 'after' });
  if (!renewed) throw conflict('This loan changed while renewing. Please reload.');
  return renewed;
}

/** The borrower or any librarian may return a loan. */
export async function returnLoan(user, loanId) {
  return withTransaction(async (session) => {
    const loan = await Loan.findById(loanId).session(session);
    if (!loan) throw notFound('Loan');
    if (user.role !== 'librarian' && String(loan.student) !== String(user._id)) throw forbidden('This is not your loan.');
    const returned = await Loan.findOneAndUpdate(
      { _id: loanId, active: true }, { active: false, returnedAt: new Date() }, { returnDocument: 'after', session });
    if (!returned) throw conflict('This loan has already been returned.');
    const nextStudent = await promoteOrRelease(returned.book, session);
    return { loan: returned, queueServed: Boolean(nextStudent) };
  });
}

/* ------------------------------------------------------------ catalogue */

const DUPLICATE = 'A book with this title and author already exists.';
const duplicateToConflict = (err) => { throw err.code === 11000 ? conflict(DUPLICATE, { title: DUPLICATE }) : err; };

export async function createBook(data) {
  const code = 'B' + (100 + await nextSequence('book'));
  return Book.create({ ...data, code, availableCopies: data.totalCopies, status: 'available' }).catch(duplicateToConflict);
}

export async function updateBook(id, data) {
  const updated = await withTransaction(async (session) => {
    const book = await findBook(id, session);
    const inUse = book.totalCopies - book.availableCopies;
    if (data.totalCopies < inUse) throw conflict(`${inUse} copies are on loan or reserved, so the total cannot be lower.`);
    book.set({ ...data, availableCopies: data.totalCopies - inUse });
    await book.save({ session }).catch(duplicateToConflict);
    return book;
  });
  // new copies go to waiting students first
  while (await HoldQueue.exists({ book: id })) {
    const served = await withTransaction(async (session) => {
      const taken = await Book.findOneAndUpdate(
        { _id: id, availableCopies: { $gt: 0 } }, { $inc: { availableCopies: -1 } }, { returnDocument: 'after', session });
      return taken ? promoteOrRelease(updated._id, session) : null;
    });
    if (!served) break;
  }
  return syncStatus(id);
}

export async function deleteBook(id) {
  const book = await findBook(id);
  const busy = book.availableCopies !== book.totalCopies || await HoldQueue.exists({ book: id });
  if (busy) throw conflict('Cannot delete a book that is on loan, reserved or has a queue.');
  const removed = await Book.findOneAndUpdate(
    { _id: id, availableCopies: book.totalCopies }, { isDeleted: true }, { returnDocument: 'after' });
  if (!removed) throw conflict('This book was just requested. Please reload.');
  return removed;
}
