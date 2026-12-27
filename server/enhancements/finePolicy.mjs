export const DEFAULT_LOAN_POLICY = Object.freeze({
  loanDays: 14,
  renewalDays: 7,
  maxRenewals: 2,
  finePerDay: 50,
  currency: 'PKR',
});

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function toUtcDayMs(dateInput) {
  const date = new Date(dateInput);
  if (Number.isNaN(date.getTime())) {
    throw new RangeError('Invalid date provided.');
  }
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

export function normalizePolicy(overrides = {}) {
  const merged = { ...DEFAULT_LOAN_POLICY, ...overrides };
  const numericFields = ['loanDays', 'renewalDays', 'maxRenewals', 'finePerDay'];

  for (const field of numericFields) {
    const val = Number(merged[field]);
    const min = field === 'maxRenewals' || field === 'finePerDay' ? 0 : 1;
    if (!Number.isFinite(val) || val < min) {
      throw new RangeError(`Policy field "${field}" must be a number >= ${min}.`);
    }
    merged[field] = val;
  }

  return merged;
}

export function calculateOverdueDays(dueDate, referenceDate = new Date()) {
  const diffDays = Math.floor((toUtcDayMs(referenceDate) - toUtcDayMs(dueDate)) / MS_PER_DAY);
  return diffDays > 0 ? diffDays : 0;
}

export function calculateFine(dueDate, referenceDate = new Date(), policyInput = {}) {
  const policy = normalizePolicy(policyInput);
  const overdueDays = calculateOverdueDays(dueDate, referenceDate);
  return {
    overdueDays,
    fineAmount: overdueDays * policy.finePerDay,
    currency: policy.currency,
    isOverdue: overdueDays > 0,
  };
}

export function evaluateRenewalEligibility({
  loan,
  queueCount = 0,
  now = new Date(),
  policy: policyInput = {},
}) {
  const policy = normalizePolicy(policyInput);
  const reasons = [];

  if (!loan || loan.status !== 'active') {
    reasons.push('Only active loans can be renewed.');
  } else {
    if ((loan.renewals ?? 0) >= policy.maxRenewals) {
      reasons.push(`Maximum ${policy.maxRenewals} renewals reached.`);
    }
    if (calculateOverdueDays(loan.dueDate, now) > 0) {
      reasons.push('Overdue books cannot be renewed. Please return it.');
    }
    if (queueCount > 0) {
      reasons.push('Cannot renew while other students are waiting in the hold queue.');
    }
  }

  if (reasons.length > 0) {
    return {
      allowed: false,
      reasons,
      nextRenewals: loan?.renewals ?? 0,
      newDueDate: null,
    };
  }

  const newDueDate = new Date(loan.dueDate);
  newDueDate.setUTCDate(newDueDate.getUTCDate() + policy.renewalDays);

  return {
    allowed: true,
    reasons: [],
    nextRenewals: (loan.renewals ?? 0) + 1,
    newDueDate,
  };
}

export function applyLibrarianOverride({
  loan,
  actorRole,
  reason,
  now = new Date(),
  policy: policyInput = {},
}) {
  if (actorRole !== 'librarian') {
    const err = new Error('Access denied. Librarian role required.');
    err.status = 403;
    throw err;
  }
  if (typeof reason !== 'string' || reason.trim().length < 5) {
    const err = new Error('Override reason must be at least 5 characters.');
    err.status = 400;
    throw err;
  }
  if (!loan || loan.status !== 'active') {
    const err = new Error('Only active loans can be overridden.');
    err.status = 409;
    throw err;
  }

  const policy = normalizePolicy(policyInput);
  const currentDue = new Date(loan.dueDate);
  const refNow = new Date(now);
  // Extend from the later of dueDate or today so overdue loans get usable extra days.
  const baseDate = currentDue.getTime() > refNow.getTime() ? currentDue : refNow;
  const newDueDate = new Date(baseDate);
  newDueDate.setUTCDate(newDueDate.getUTCDate() + policy.renewalDays);

  return {
    newDueDate,
    nextRenewals: (loan.renewals ?? 0) + 1,
    overrideEntry: {
      byRole: actorRole,
      reason: reason.trim(),
      previousDueDate: currentDue.toISOString(),
      extendedTo: newDueDate.toISOString(),
      at: refNow.toISOString(),
    },
  };
}

export function canStudentCreateRequest({
  unpaidFineAmount = 0,
  maxAllowedUnpaidFine = 0,
} = {}) {
  const fine = Number(unpaidFineAmount);
  const limit = Number(maxAllowedUnpaidFine);
  if (!Number.isFinite(fine) || fine < 0) {
    throw new RangeError('unpaidFineAmount must be a finite number >= 0.');
  }
  if (!Number.isFinite(limit) || limit < 0) {
    throw new RangeError('maxAllowedUnpaidFine must be a finite number >= 0.');
  }
  if (fine > limit) {
    return {
      allowed: false,
      status: 403,
      message: 'Clear pending library fines before requesting another book.',
    };
  }
  return {
    allowed: true,
    status: 200,
    message: 'Eligible to request.',
  };
}
export function formatFineAmount(amount = 0, currency = DEFAULT_LOAN_POLICY.currency) {
  const numeric = Number(amount);
  const safe = Number.isFinite(numeric) && numeric > 0 ? numeric : 0;
  return `${currency} ${safe}`;
}