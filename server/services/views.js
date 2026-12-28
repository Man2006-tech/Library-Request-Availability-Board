import { calculateFine, formatFineAmount } from '../enhancements/finePolicy.mjs';
import { getRemainingPickupHours } from '../enhancements/queueExpiry.mjs';

/** Public shapes. Only the fields listed here ever leave the server. */
export const userView = (u) => ({
  id: String(u._id),
  name: u.name,
  email: u.email,
  role: u.role,
  studentId: u.studentId || '',
  photoVersion: u.photoUpdatedAt ? u.photoUpdatedAt.getTime() : null,
  university: u.academic?.university || '',
  department: u.academic?.department || '',
  program: u.academic?.program || '',
  semester: u.academic?.semester ?? null
});

export const bookView = (b) => ({
  id: String(b._id),
  code: b.code,
  title: b.title,
  author: b.author,
  category: b.category,
  coverUrl: b.coverUrl,
  totalCopies: b.totalCopies,
  availableCopies: b.availableCopies,
  status: b.status
});

const bookRef = (b) => (b ? { id: String(b._id), code: b.code, title: b.title, author: b.author } : null);

/** What a librarian may know about a borrower: identity and course, nothing private. */
export const borrowerView = (s) => (s ? {
  id: String(s._id),
  name: s.name,
  email: s.email,
  studentId: s.studentId || '',
  department: s.academic?.department || '',
  program: s.academic?.program || '',
  semester: s.academic?.semester ?? null
} : null);

export const BORROWER_FIELDS = 'name email studentId academic.department academic.program academic.semester';

export const requestView = (r, { withStudent = false } = {}) => {
  const pickup = r.status === 'pending' && r.autoFromQueue && r.pickupDeadline
    ? getRemainingPickupHours(r)
    : { hoursLeft: null, isExpired: false };
  return {
    id: String(r._id),
    code: r.code,
    book: bookRef(r.book),
    status: r.status,
    pickupDate: r.pickupDate,
    note: r.note,
    rejectReason: r.rejectReason,
    autoFromQueue: Boolean(r.autoFromQueue),
    pickupDeadline: r.pickupDeadline || null,
    pickupHoursLeft: pickup.hoursLeft,
    pickupExpired: pickup.isExpired,
    createdAt: r.createdAt,
    resolvedAt: r.resolvedAt,
    ...(withStudent ? { student: borrowerView(r.student) } : {})
  };
};

export const loanView = (l, { blockReason = null, withStudent = false, policy = null } = {}) => {
  const now = new Date();
  const fineInfo = l.active
    ? calculateFine(l.dueAt, now, policy || {})
    : {
        overdueDays: 0,
        fineAmount: l.fineAmount || 0,
        currency: policy?.currency || 'PKR',
        isOverdue: false
      };
  const fineStatus = l.active
    ? (fineInfo.fineAmount > 0 ? 'accruing' : 'none')
    : (l.fineStatus || 'none');

  return {
    id: String(l._id),
    book: bookRef(l.book),
    borrowedAt: l.borrowedAt,
    dueAt: l.dueAt,
    returnedAt: l.returnedAt,
    active: l.active,
    renewals: l.renewals,
    overdue: l.active && l.dueAt < now,
    overdueDays: fineInfo.overdueDays,
    fineAmount: fineInfo.fineAmount,
    fineFormatted: formatFineAmount(fineInfo.fineAmount, fineInfo.currency),
    fineStatus,
    overrideCount: Array.isArray(l.overrideHistory) ? l.overrideHistory.length : 0,
    renewBlockReason: l.active ? blockReason : null,
    ...(withStudent ? { student: borrowerView(l.student) } : {})
  };
};

export const notificationView = (n) => ({
  id: String(n._id), type: n.type, message: n.message, read: Boolean(n.readAt), createdAt: n.createdAt
});