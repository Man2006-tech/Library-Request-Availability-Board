import { User } from '../models/User.js';
import { Book } from '../models/Book.js';
import { Request } from '../models/Request.js';
import { Loan } from '../models/Loan.js';
import { HoldQueue } from '../models/HoldQueue.js';
import { AuditLog } from '../models/AuditLog.js';
import * as library from '../services/library.js';
import { requestView, loanView, borrowerView, BORROWER_FIELDS } from '../services/views.js';
import { validateReason } from '../validators/library.js';
import { objectId } from '../validators/common.js';
import { ApiError, notFound } from '../services/errors.js';
import { calculateFine } from '../enhancements/finePolicy.mjs';
import { buildOverdueReportCsv, withExcelBom, filterAuditEntries, AUDIT_ACTIONS } from '../enhancements/auditCsv.mjs';

const BOOK = 'code title author';
const withRefs = (query) => query.populate('book', BOOK).populate('student', BORROWER_FIELDS);

export async function requests(req, res) {
  const status = req.query.status ?? 'pending';
  if (!['pending', 'processed', 'all'].includes(status)) throw new ApiError(400, 'bad_request', 'status must be pending, processed or all.');
  const filter = status === 'all' ? {} : { status: status === 'pending' ? 'pending' : { $ne: 'pending' } };
  const order = status === 'pending' ? { createdAt: 1 } : { resolvedAt: -1, createdAt: -1 };
  const items = await withRefs(Request.find(filter).sort(order).limit(100));
  res.json({ data: { requests: items.map((r) => requestView(r, { withStudent: true })) } });
}

export async function approve(req, res) {
  const { request, loan } = await library.approveRequest(req.user, objectId(req.params.id, 'request ID'));
  await request.populate('book', BOOK);
  res.json({ data: { request: requestView(request), dueAt: loan.dueAt } });
}

export async function reject(req, res) {
  const id = objectId(req.params.id, 'request ID');
  const { request } = await library.rejectRequest(req.user, id, validateReason(req.body));
  await request.populate('book', BOOK);
  res.json({ data: { request: requestView(request) } });
}

export async function processExpired(req, res) {
  const summary = await library.processExpiredReservations(req.user);
  res.json({ data: summary });
}

export async function loans(req, res) {
  const [policy, items, unpaidItems] = await Promise.all([
    library.getLoanPolicy(),
    withRefs(Loan.find({ active: true }).sort({ dueAt: 1 })),
    withRefs(Loan.find({ active: false, fineStatus: 'unpaid', fineAmount: { $gt: 0 } }).sort({ returnedAt: -1 }).limit(50))
  ]);
  res.json({
    data: {
      loans: items.map((l) => loanView(l, { withStudent: true, policy })),
      unpaidLoans: unpaidItems.map((l) => loanView(l, { withStudent: true, policy })),
      policy
    }
  });
}

export async function returnLoan(req, res) {
  const { loan, queueServed, fine } = await library.returnLoan(req.user, objectId(req.params.id, 'loan ID'));
  await loan.populate('book', BOOK);
  const policy = await library.getLoanPolicy();
  res.json({ data: { loan: loanView(loan, { policy }), queueServed, fine } });
}

export async function overrideRenew(req, res) {
  const loan = await library.overrideRenewLoan(req.user, objectId(req.params.id, 'loan ID'), req.body?.reason);
  const policy = await library.getLoanPolicy();
  res.json({ data: { loan: loanView(loan, { withStudent: true, policy }) } });
}

export async function markFinePaid(req, res) {
  const loan = await library.markLoanFinePaid(req.user, objectId(req.params.id, 'loan ID'));
  const policy = await library.getLoanPolicy();
  res.json({ data: { loan: loanView(loan, { policy }) } });
}

export async function getPolicy(req, res) {
  res.json({ data: { policy: await library.getLoanPolicy() } });
}

export async function updatePolicy(req, res) {
  res.json({ data: { policy: await library.saveLoanPolicy(req.body || {}) } });
}

export async function auditLogs(req, res) {
  const rows = await AuditLog.find().sort({ createdAt: -1 }).limit(100).lean();
  const filtered = filterAuditEntries(rows, {
    action: req.query.action || 'ALL',
    targetType: req.query.targetType || 'ALL'
  });
  res.json({
    data: {
      logs: filtered.map((e) => ({
        id: String(e._id),
        action: e.action,
        targetType: e.targetType,
        targetId: e.targetId,
        details: e.details,
        createdAt: e.createdAt
      })),
      actions: AUDIT_ACTIONS
    }
  });
}

export async function exportOverdueCsv(req, res) {
  const [policy, activeLoans] = await Promise.all([
    library.getLoanPolicy(),
    withRefs(Loan.find({ active: true }).sort({ dueAt: 1 })).lean()
  ]);
  const rows = activeLoans.map((l) => ({
    bookCode: l.book?.code || '',
    bookTitle: l.book?.title || '',
    studentName: l.student?.name || '',
    studentCode: l.student?.studentId || '',
    issuedAt: l.borrowedAt,
    dueDate: l.dueAt
  }));
  const csv = withExcelBom(
    buildOverdueReportCsv(rows, (dueAt, now) => calculateFine(dueAt, now, policy), new Date())
  );
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="overdue-report.csv"');
  res.send(csv);
}

export async function queues(req, res) {
  const entries = await withRefs(HoldQueue.find().sort({ createdAt: 1, _id: 1 }));
  const byBook = new Map();
  for (const entry of entries) {
    const key = String(entry.book._id);
    if (!byBook.has(key)) {
      byBook.set(key, { book: { id: key, code: entry.book.code, title: entry.book.title }, entries: [] });
    }
    const line = byBook.get(key).entries;
    line.push({ id: String(entry._id), position: line.length + 1, joinedAt: entry.createdAt, student: borrowerView(entry.student) });
  }
  res.json({ data: { queues: [...byBook.values()] } });
}

export async function student(req, res) {
  const found = await User.findOne({ _id: objectId(req.params.id, 'student ID'), role: 'student' }).select(BORROWER_FIELDS);
  if (!found) throw notFound('Student');
  const [activeLoans, pending] = await Promise.all([
    Loan.countDocuments({ student: found._id, active: true }),
    Request.countDocuments({ student: found._id, status: 'pending' })
  ]);
  res.json({ data: { student: borrowerView(found), activeLoans, pending } });
}

export async function dashboard(req, res) {
  const books = (filter = {}) => Book.countDocuments({ isDeleted: false, ...filter });
  const [total, available, borrowed, reserved, pending, waiting, activeLoans, overdue, students, recent, policy, unpaidFineLoans] = await Promise.all([
    books(), books({ status: 'available' }), books({ status: 'borrowed' }), books({ status: 'reserved' }),
    Request.countDocuments({ status: 'pending' }), HoldQueue.countDocuments(), Loan.countDocuments({ active: true }),
    Loan.countDocuments({ active: true, dueAt: { $lt: new Date() } }), User.countDocuments({ role: 'student' }),
    withRefs(Request.find().sort({ updatedAt: -1 }).limit(8)),
    library.getLoanPolicy(),
    Loan.find({ active: false, fineStatus: 'unpaid', fineAmount: { $gt: 0 } }).select('fineAmount').lean()
  ]);
  const unpaidFinesTotal = unpaidFineLoans.reduce((sum, l) => sum + (l.fineAmount || 0), 0);
  res.json({
    data: {
      stats: { total, available, borrowed, reserved, pending, waiting, activeLoans, overdue, students },
      activity: recent.map((r) => requestView(r, { withStudent: true })),
      policy,
      unpaidFinesTotal
    }
  });
}