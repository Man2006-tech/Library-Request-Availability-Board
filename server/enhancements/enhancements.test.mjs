import test from 'node:test';
import assert from 'node:assert/strict';

import {
  calculateFine,
  evaluateRenewalEligibility,
  applyLibrarianOverride,
  canStudentCreateRequest,
  formatFineAmount,
} from './finePolicy.mjs';
import {
  getQueuePosition,
  getRemainingPickupHours,
  isReservationExpired,
  planQueuePromotion,
  planExpiredSweep,
} from './queueExpiry.mjs';
import {
  createAuditEntry,
  escapeCsvCell,
  buildOverdueReportCsv,
  CSV_UTF8_BOM,
  withExcelBom,
  filterAuditEntries,
} from './auditCsv.mjs';

const NOW = new Date('2026-12-27T12:00:00Z');

test('calculateFine handles overdue and on-time loans', () => {
  const overdue = calculateFine('2026-12-25T12:00:00Z', NOW);
  assert.equal(overdue.overdueDays, 2);
  assert.equal(overdue.fineAmount, 100);
  assert.equal(overdue.isOverdue, true);

  const onTime = calculateFine('2026-12-28T12:00:00Z', NOW);
  assert.equal(onTime.overdueDays, 0);
  assert.equal(onTime.fineAmount, 0);
  assert.equal(onTime.isOverdue, false);
});

test('evaluateRenewalEligibility enforces all three renewal rules', () => {
  const ok = evaluateRenewalEligibility({
    loan: { status: 'active', dueDate: '2026-12-30T12:00:00Z', renewals: 0 },
    queueCount: 0,
    now: NOW,
  });
  assert.equal(ok.allowed, true);
  assert.equal(ok.nextRenewals, 1);
  assert.equal(ok.newDueDate.toISOString().slice(0, 10), '2027-01-06');

  const blocked = evaluateRenewalEligibility({
    loan: { status: 'active', dueDate: '2026-12-25T12:00:00Z', renewals: 2 },
    queueCount: 1,
    now: NOW,
  });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.reasons.length, 3);
});

test('applyLibrarianOverride restricts role and validates reason', () => {
  const loan = { status: 'active', dueDate: '2026-12-25T12:00:00Z', renewals: 1 };

  assert.throws(
    () => applyLibrarianOverride({ loan, actorRole: 'student', reason: 'Valid reason', now: NOW }),
    (err) => err.status === 403
  );
  assert.throws(
    () => applyLibrarianOverride({ loan, actorRole: 'librarian', reason: 'ok', now: NOW }),
    (err) => err.status === 400
  );

  const result = applyLibrarianOverride({
    loan,
    actorRole: 'librarian',
    reason: 'Exam week extension',
    now: NOW,
  });
  assert.equal(result.nextRenewals, 2);
  assert.equal(result.newDueDate.toISOString().slice(0, 10), '2027-01-03');
  assert.equal(result.overrideEntry.reason, 'Exam week extension');
});

test('canStudentCreateRequest validates inputs and formatFineAmount formats PKR', () => {
  assert.equal(canStudentCreateRequest({ unpaidFineAmount: 100 }).allowed, false);
  assert.equal(canStudentCreateRequest({ unpaidFineAmount: 0 }).allowed, true);
  assert.throws(() => canStudentCreateRequest({ unpaidFineAmount: -10 }), RangeError);
  assert.equal(formatFineAmount(150), 'PKR 150');
  assert.equal(formatFineAmount(0), 'PKR 0');
});

test('queueExpiry handles FIFO positions, countdowns, and auto-promotion', () => {
  const queue = [
    { _id: 'q1', student: 'u1', joinedAt: '2026-12-20T10:00:00Z' },
    { _id: 'q2', student: 'u2', joinedAt: '2026-12-21T10:00:00Z' },
  ];
  assert.equal(getQueuePosition(queue, 'u1'), 1);
  assert.equal(getQueuePosition(queue, 'u2'), 2);
  assert.equal(getQueuePosition(queue, 'missing'), null);

  const promoted = planQueuePromotion({ book: { title: 'Clean Code' }, queueEntries: queue, now: NOW });
  assert.equal(promoted.action, 'PROMOTE_NEXT');
  assert.equal(promoted.nextEntry.student, 'u1');
  assert.equal(promoted.nextBookStatus, 'reserved');
  assert.equal(promoted.pickupDeadline.toISOString(), '2026-12-29T12:00:00.000Z');

  const free = planQueuePromotion({ book: { title: 'Clean Code' }, queueEntries: [], now: NOW });
  assert.equal(free.action, 'MARK_AVAILABLE');

  assert.equal(
    isReservationExpired({ status: 'pending', autoFromQueue: true, pickupDeadline: '2026-12-26T12:00:00Z' }, NOW),
    true
  );
  assert.deepEqual(getRemainingPickupHours({ pickupDeadline: '2026-12-29T00:00:00Z' }, NOW), {
    hoursLeft: 36,
    isExpired: false,
  });
  assert.deepEqual(getRemainingPickupHours({ pickupDeadline: '2026-12-27T00:00:00Z' }, NOW), {
    hoursLeft: 0,
    isExpired: true,
  });

  const sweep = planExpiredSweep({
    requests: [{ _id: 'r1', book: 'b1', status: 'pending', autoFromQueue: true, pickupDeadline: '2026-12-26T12:00:00Z' }],
    queueByBook: { b1: queue },
    booksById: { b1: { title: 'Clean Code' } },
    now: NOW,
  });
  assert.equal(sweep.expiredRequestIds.length, 1);
  assert.equal(sweep.promotions[0].action, 'PROMOTE_NEXT');
});

test('auditCsv builds frozen logs, filters entries, and safely escapes CSV', () => {
  assert.throws(
    () => createAuditEntry({ actorId: 's1', actorRole: 'student', action: 'FINE_MARKED_PAID', targetType: 'loan', targetId: 'L1' }),
    (err) => err.status === 403
  );

  const entry = createAuditEntry({
    actorId: 'lib1',
    actorRole: 'librarian',
    action: 'FINE_MARKED_PAID',
    targetType: 'loan',
    targetId: 'L101',
    details: 'Cleared at desk',
    now: NOW,
  });
  assert.equal(Object.isFrozen(entry), true);

  assert.equal(escapeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(escapeCsvCell('Book, "Vol 1"'), '"Book, ""Vol 1"""');

  const csv = buildOverdueReportCsv(
    [{ bookCode: 'B107', bookTitle: 'Algorithms', studentName: 'Demo', studentCode: 'CS-10001', issuedAt: '2026-12-11', dueDate: '2026-12-25' }],
    calculateFine,
    NOW
  );
  assert.ok(csv.includes('Book ID'));
  assert.ok(csv.includes('100'));
  assert.equal(withExcelBom(csv).startsWith(CSV_UTF8_BOM), true);

  const filtered = filterAuditEntries(
    [entry, { action: 'BOOK_UPDATED', targetType: 'book' }],
    { action: 'FINE_MARKED_PAID' }
  );
  assert.equal(filtered.length, 1);
});