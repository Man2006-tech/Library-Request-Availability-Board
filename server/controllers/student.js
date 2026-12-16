import { Request } from '../models/Request.js';
import { Loan } from '../models/Loan.js';
import { HoldQueue } from '../models/HoldQueue.js';
import { Notification } from '../models/Notification.js';
import { RULES } from '../config/constants.js';
import * as library from '../services/library.js';
import { requestView, loanView, notificationView, BORROWER_FIELDS } from '../services/views.js';
import { completion } from '../services/profile.js';
import { validateRequest } from '../validators/library.js';
import { objectId } from '../validators/common.js';
import { addDays } from '../services/dates.js';
import { forbidden, notFound } from '../services/errors.js';

const BOOK = 'code title author';

async function loansFor(studentId, filter = {}) {
  const loans = await Loan.find({ student: studentId, ...filter }).populate('book', BOOK).sort({ active: -1, dueAt: 1 });
  return Promise.all(loans.map(async (loan) => {
    const waiting = loan.active ? await HoldQueue.countDocuments({ book: loan.book._id }) : 0;
    return loanView(loan, { blockReason: library.renewBlockReason(loan, waiting) });
  }));
}

async function queuesFor(studentId) {
  const mine = await HoldQueue.find({ student: studentId }).populate('book', 'code title author status').sort({ createdAt: 1 });
  return Promise.all(mine.map(async (entry) => {
    const line = await HoldQueue.find({ book: entry.book._id }).sort({ createdAt: 1, _id: 1 });
    return {
      id: String(entry._id),
      book: { id: String(entry.book._id), code: entry.book.code, title: entry.book.title, author: entry.book.author },
      position: line.findIndex((q) => String(q._id) === String(entry._id)) + 1,
      length: line.length,
      joinedAt: entry.createdAt
    };
  }));
}

export async function myRequests(req, res) {
  const requests = await Request.find({ student: req.user._id }).populate('book', BOOK).sort({ createdAt: -1 }).limit(100);
  res.json({ data: { requests: requests.map((r) => requestView(r)) } });
}

export async function createRequest(req, res) {
  const input = validateRequest(req.body);
  const request = await library.requestBook(req.user, objectId(input.bookId, 'book ID'), input);
  res.status(201).json({ data: { request: requestView(await request.populate('book', BOOK)) } });
}

/** Owner or librarian only. */
export async function getRequest(req, res) {
  const request = await Request.findById(objectId(req.params.id, 'request ID'))
    .populate('book', BOOK).populate('student', BORROWER_FIELDS);
  if (!request) throw notFound('Request');
  const isLibrarian = req.user.role === 'librarian';
  if (!isLibrarian && String(request.student._id) !== String(req.user._id)) throw forbidden('This is not your request.');
  res.json({ data: { request: requestView(request, { withStudent: isLibrarian }) } });
}

export async function cancelRequest(req, res) {
  const request = await library.cancelRequest(req.user, objectId(req.params.id, 'request ID'));
  res.json({ data: { request: requestView(await request.populate('book', BOOK)) } });
}

export async function myLoans(req, res) {
  res.json({ data: { loans: await loansFor(req.user._id) } });
}

export async function renew(req, res) {
  const loan = await library.renewLoan(req.user, objectId(req.params.id, 'loan ID'));
  res.json({ data: { loan: loanView(await loan.populate('book', BOOK)) } });
}

export async function returnOwn(req, res) {
  const { loan } = await library.returnLoan(req.user, objectId(req.params.id, 'loan ID'));
  res.json({ data: { loan: loanView(await loan.populate('book', BOOK)) } });
}

export async function myQueues(req, res) {
  res.json({ data: { queues: await queuesFor(req.user._id) } });
}

export async function joinQueue(req, res) {
  const { entry, book, position } = await library.joinQueue(req.user, objectId(req.body?.bookId, 'book ID'));
  res.status(201).json({ data: { id: String(entry._id), title: book.title, position } });
}

/** A student may remove their own entry; a librarian may remove any entry. */
export async function leaveQueue(req, res) {
  const entry = await HoldQueue.findById(objectId(req.params.id, 'queue entry ID'));
  if (!entry) throw notFound('Queue entry');
  if (req.user.role !== 'librarian' && String(entry.student) !== String(req.user._id)) throw forbidden('This is not your queue entry.');
  await entry.deleteOne();
  res.json({ data: { removed: true } });
}

async function notificationsFor(userId, limit) {
  const [items, unread] = await Promise.all([
    Notification.find({ recipient: userId }).sort({ createdAt: -1 }).limit(limit),
    Notification.countDocuments({ recipient: userId, readAt: null })
  ]);
  return { notifications: items.map(notificationView), unread };
}

export async function notifications(req, res) {
  res.json({ data: await notificationsFor(req.user._id, 50) });
}

export async function readOne(req, res) {
  // the recipient is part of the filter, so other people's notifications look missing
  const item = await Notification.findOneAndUpdate(
    { _id: objectId(req.params.id, 'notification ID'), recipient: req.user._id }, { readAt: new Date() }, { returnDocument: 'after' });
  if (!item) throw notFound('Notification');
  res.json({ data: { notification: notificationView(item) } });
}

export async function readAll(req, res) {
  await Notification.updateMany({ recipient: req.user._id, readAt: null }, { readAt: new Date() });
  res.json({ data: { unread: 0 } });
}

export async function dashboard(req, res) {
  const id = req.user._id;
  const [totalRequested, pending, loans, queues, recent, alerts] = await Promise.all([
    Request.countDocuments({ student: id }),
    Request.countDocuments({ student: id, status: 'pending' }),
    loansFor(id, { active: true }),
    queuesFor(id),
    Request.find({ student: id }).populate('book', BOOK).sort({ updatedAt: -1 }).limit(5),
    notificationsFor(id, 4)
  ]);
  const soon = addDays(new Date(), RULES.dueSoonDays);
  res.json({
    data: {
      stats: { totalRequested, pending, borrowed: loans.length, dueSoon: loans.filter((l) => l.dueAt <= soon).length, queued: queues.length },
      loans, queues,
      activity: recent.map((r) => requestView(r)),
      notifications: alerts.notifications,
      unread: alerts.unread,
      completion: completion(req.user)
    }
  });
}
