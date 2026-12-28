/**
 * Library business rules (ported from Assignment 2: includes/library.php),
 * enhanced with configurable policy, overdue fines, 48h queue expiry, and audit logs.
 */
import { Book } from '../models/Book.js';
import { Request } from '../models/Request.js';
import { Loan } from '../models/Loan.js';
import { HoldQueue } from '../models/HoldQueue.js';
import { Notification } from '../models/Notification.js';
import { Counter } from '../models/Counter.js';
import { LibraryPolicy } from '../models/LibraryPolicy.js';
import { AuditLog } from '../models/AuditLog.js';
import { RULES } from '../config/constants.js';
import { ApiError, conflict, forbidden, notFound } from './errors.js';
import { addDays, endOfDayIn } from './dates.js';
import { withTransaction } from './transaction.js';
import { BORROWER_FIELDS } from './views.js';
import {
  DEFAULT_LOAN_POLICY,
  normalizePolicy,
  calculateFine,
  applyLibrarianOverride,
  canStudentCreateRequest,
  formatFineAmount
} from '../enhancements/finePolicy.mjs';
import {
  planQueuePromotion,
  planExpiredSweep
} from '../enhancements/queueExpiry.mjs';
import { createAuditEntry } from '../enhancements/auditCsv.mjs';

const FIFO = { createdAt: 1, _id: 1 };

export async function getLoanPolicy(session = null) {
  const doc = await LibraryPolicy.findById('default').session(session).lean();
  if (!doc) return { ...DEFAULT_LOAN_POLICY };
  return normalizePolicy({
    loanDays: doc.loanDays,
    renewalDays: doc.renewalDays,
    maxRenewals: doc.maxRenewals,
    finePerDay: doc.finePerDay,
    currency: doc.currency || DEFAULT_LOAN_POLICY.currency
  });
}

export async function saveLoanPolicy(input) {
  let normalized;
  try {
    normalized = normalizePolicy(input);
  } catch (err) {
    throw new ApiError(400, 'validation_error', err.message);
  }
  const doc = await LibraryPolicy.findByIdAndUpdate(
    'default',
    { $set: normalized },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  ).lean();
  return normalizePolicy({
    loanDays: doc.loanDays,
    renewalDays: doc.renewalDays,
    maxRenewals: doc.maxRenewals,
    finePerDay: doc.finePerDay,
    currency: doc.currency || DEFAULT_LOAN_POLICY.currency
  });
}

async function recordAudit(actor, action, targetType, targetId, details, session = null) {
  if (!actor || actor.role !== 'librarian') return;
  const entry = createAuditEntry({
    actorId: String(actor._id),
    actorRole: actor.role,
    action,
    targetType,
    targetId,
    details
  });
  await AuditLog.create([entry], { session });
}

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
 * pending request with a 48-hour pickup deadline and notify them; otherwise return it to the shelf.
 */
async function promoteOrRelease(bookId, session) {
  const first = await HoldQueue.findOneAndDelete({ book: bookId }, { sort: FIFO, session });
  if (first) {
    const book = await Book.findById(bookId).session(session);
    const plan = planQueuePromotion({
      book,
      queueEntries: [{ _id: first._id, student: first.student, joinedAt: first.createdAt }],
      now: new Date()
    });
    await createRequest({
      book: bookId,
      student: first.student,
      note: 'Created automatically from the hold queue.',
      autoFromQueue: true,
      pickupDeadline: plan.pickupDeadline
    }, session);
    await notify({
      recipient: first.student,
      type: 'queue_ready',
      book: bookId,
      message: plan.notificationMessage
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

    const unpaidLoans = await Loan.find({ student: student._id, fineStatus: 'unpaid', fineAmount: { $gt: 0 } })
      .select('fineAmount').session(session).lean();
    const unpaidFineAmount = unpaidLoans.reduce((sum, l) => sum + (l.fineAmount || 0), 0);
    const gate = canStudentCreateRequest({ unpaidFineAmount });
    if (!gate.allowed) throw new ApiError(gate.status, 'unpaid_fine', gate.message);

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

/** Approving a request issues the book using the configured loan period. */
export async function approveRequest(librarian, requestId) {
  return withTransaction(async (session) => {
    const policy = await getLoanPolicy(session);
    const request = await takePending(requestId,
      { status: 'approved', resolvedAt: new Date(), resolvedBy: librarian._id }, session);
    const [loan] = await Loan.create([{
      book: request.book, student: request.student, request: request._id, dueAt: endOfDayIn(policy.loanDays)
    }], { session });
    const book = await syncStatus(request.book, session);
    await notify({
      recipient: request.student, type: 'request_approved', book: request.book,
      message: `Your request ${request.code} for "${book.title}" was approved. The book has been issued to you.`
    }, session);
    await recordAudit(librarian, 'REQUEST_APPROVED', 'request', request.code,
      `Issued "${book.title}" for ${policy.loanDays} days`, session);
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
    await recordAudit(librarian, 'REQUEST_REJECTED', 'request', request.code, reason, session);
    return { request };
  });
}

export async function processExpiredReservations(librarian) {
  const now = new Date();
  const pendingAuto = await Request.find({
    status: 'pending',
    autoFromQueue: true,
    pickupDeadline: { $ne: null }
  }).lean();
  const queueRows = await HoldQueue.find().sort(FIFO).lean();
  const bookIds = [...new Set(pendingAuto.map((r) => String(r.book)))];
  const books = await Book.find({ _id: { $in: bookIds } }).select('title code').lean();

  const queueByBook = {};
  for (const q of queueRows) {
    const k = String(q.book);
    if (!queueByBook[k]) queueByBook[k] = [];
    queueByBook[k].push({ _id: q._id, student: q.student, joinedAt: q.createdAt });
  }
  const booksById = Object.fromEntries(books.map((b) => [String(b._id), b]));
  const { expiredRequestIds } = planExpiredSweep({ requests: pendingAuto, queueByBook, booksById, now });

  let expiredCount = 0;
  let promotedCount = 0;
  for (const reqId of expiredRequestIds) {
    const res = await withTransaction(async (session) => {
      const expired = await Request.findOneAndUpdate(
        { _id: reqId, status: 'pending', autoFromQueue: true },
        { status: 'expired', rejectReason: 'Pickup window (48h) expired.', resolvedAt: now, resolvedBy: librarian._id },
        { returnDocument: 'after', session }
      );
      if (!expired) return { expired: false, promoted: false };
      const book = await Book.findById(expired.book).session(session);
      await notify({
        recipient: expired.student,
        type: 'request_rejected',
        book: expired.book,
        message: `Your reserved request ${expired.code} for "${book?.title || 'book'}" expired after the 48-hour pickup window.`
      }, session);
      const nextStudent = await promoteOrRelease(expired.book, session);
      await recordAudit(
        librarian,
        'RESERVATION_EXPIRED',
        'request',
        expired.code,
        `Expired "${book?.title || 'book'}"${nextStudent ? ' and promoted next student' : ' and released copy'}`,
        session
      );
      return { expired: true, promoted: Boolean(nextStudent) };
    });
    if (res.expired) expiredCount += 1;
    if (res.promoted) promotedCount += 1;
  }
  return { expiredCount, promotedCount };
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
export function renewBlockReason(loan, waiting, now = new Date(), policy = DEFAULT_LOAN_POLICY) {
  if (!loan.active) return 'This loan has already been returned.';
  if (loan.dueAt < now) return 'Overdue books cannot be renewed. Please return it.';
  if (loan.renewals >= policy.maxRenewals) return `Renewal limit reached (${policy.maxRenewals} renewals).`;
  if (waiting > 0) return 'Other students are waiting for this book.';
  return null;
}

export async function renewLoan(student, loanId) {
  const loan = await Loan.findById(loanId);
  if (!loan) throw notFound('Loan');
  if (String(loan.student) !== String(student._id)) throw forbidden('This is not your loan.');
  const policy = await getLoanPolicy();
  const reason = renewBlockReason(loan, await HoldQueue.countDocuments({ book: loan.book }), new Date(), policy);
  if (reason) throw conflict(reason);
  const renewed = await Loan.findOneAndUpdate(
    { _id: loan._id, active: true, renewals: loan.renewals },
    { dueAt: addDays(loan.dueAt, policy.renewalDays), $inc: { renewals: 1 } }, { returnDocument: 'after' });
  if (!renewed) throw conflict('This loan changed while renewing. Please reload.');
  return renewed;
}

export async function overrideRenewLoan(librarian, loanId, reason) {
  return withTransaction(async (session) => {
    const loan = await Loan.findById(loanId).populate('book', 'title code').session(session);
    if (!loan) throw notFound('Loan');
    const policy = await getLoanPolicy(session);
    let result;
    try {
      result = applyLibrarianOverride({
        loan: {
          status: loan.active ? 'active' : 'returned',
          dueDate: loan.dueAt,
          renewals: loan.renewals
        },
        actorRole: librarian.role,
        reason,
        now: new Date(),
        policy
      });
    } catch (err) {
      const code = err.status === 403 ? 'forbidden' : err.status === 409 ? 'conflict' : 'validation_error';
      throw new ApiError(err.status || 400, code, err.message);
    }
    const updated = await Loan.findOneAndUpdate(
      { _id: loan._id, active: true },
      {
        dueAt: result.newDueDate,
        $inc: { renewals: 1 },
        $push: { overrideHistory: result.overrideEntry }
      },
      { returnDocument: 'after', session }
    ).populate('book', 'code title author').populate('student', BORROWER_FIELDS);
    if (!updated) throw conflict('This loan is no longer active.');
    await notify({
      recipient: updated.student._id,
      type: 'request_approved',
      book: updated.book._id,
      message: `A librarian extended your loan for "${updated.book.title}" (reason: ${result.overrideEntry.reason}).`
    }, session);
    await recordAudit(
      librarian,
      'RENEWAL_OVERRIDE',
      'loan',
      String(updated._id),
      `Extended "${updated.book.title}" - ${result.overrideEntry.reason}`,
      session
    );
    return updated;
  });
}

export async function markLoanFinePaid(librarian, loanId) {
  return withTransaction(async (session) => {
    const updated = await Loan.findOneAndUpdate(
      { _id: loanId, fineStatus: 'unpaid', fineAmount: { $gt: 0 } },
      { fineStatus: 'paid', finePaidAt: new Date() },
      { returnDocument: 'after', session }
    ).populate('book', 'code title author');
    if (!updated) {
      const exists = await Loan.exists({ _id: loanId }).session(session);
      throw exists ? conflict('This loan does not have an unpaid fine.') : notFound('Loan');
    }
    const policy = await getLoanPolicy(session);
    await notify({
      recipient: updated.student,
      type: 'request_approved',
      book: updated.book._id,
      message: `Your fine of ${formatFineAmount(updated.fineAmount, policy.currency)} for "${updated.book.title}" has been marked paid.`
    }, session);
    await recordAudit(
      librarian,
      'FINE_MARKED_PAID',
      'loan',
      String(updated._id),
      `Cleared ${formatFineAmount(updated.fineAmount, policy.currency)} for "${updated.book.title}"`,
      session
    );
    return updated;
  });
}

/** The borrower or any librarian may return a loan. Overdue fines are frozen on return. */
export async function returnLoan(user, loanId) {
  return withTransaction(async (session) => {
    const loan = await Loan.findById(loanId).session(session);
    if (!loan) throw notFound('Loan');
    if (user.role !== 'librarian' && String(loan.student) !== String(user._id)) throw forbidden('This is not your loan.');
    const now = new Date();
    const policy = await getLoanPolicy(session);
    const fineInfo = calculateFine(loan.dueAt, now, policy);
    const returned = await Loan.findOneAndUpdate(
      { _id: loanId, active: true },
      {
        active: false,
        returnedAt: now,
        fineAmount: fineInfo.fineAmount,
        fineStatus: fineInfo.fineAmount > 0 ? 'unpaid' : 'none'
      },
      { returnDocument: 'after', session }
    );
    if (!returned) throw conflict('This loan has already been returned.');
    const nextStudent = await promoteOrRelease(returned.book, session);
    const bookDoc = await Book.findById(returned.book).session(session);
    await recordAudit(
      user,
      'LOAN_RETURNED',
      'loan',
      String(returned._id),
      `Returned "${bookDoc?.title || 'Book'}"${fineInfo.fineAmount > 0 ? ` (${formatFineAmount(fineInfo.fineAmount, policy.currency)})` : ''}`,
      session
    );
    return { loan: returned, queueServed: Boolean(nextStudent), fine: fineInfo };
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