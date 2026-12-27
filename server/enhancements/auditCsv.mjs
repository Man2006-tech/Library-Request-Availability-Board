export const AUDIT_ACTIONS = Object.freeze([
  'BOOK_CREATED',
  'BOOK_UPDATED',
  'BOOK_SOFT_DELETED',
  'BOOK_RESTORED',
  'REQUEST_APPROVED',
  'REQUEST_REJECTED',
  'RESERVATION_EXPIRED',
  'LOAN_RETURNED',
  'RENEWAL_OVERRIDE',
  'FINE_MARKED_PAID',
  'QUEUE_MEMBER_REMOVED',
]);

export function createAuditEntry({
  actorId,
  actorRole,
  action,
  targetType,
  targetId,
  details = '',
  now = new Date(),
}) {
  if (actorRole !== 'librarian') {
    const err = new Error('Only librarians can record administrative audit events.');
    err.status = 403;
    throw err;
  }
  if (!AUDIT_ACTIONS.includes(action)) {
    throw new RangeError(`Unsupported audit action: ${action}`);
  }
  if (!targetType || !targetId) {
    throw new RangeError('targetType and targetId are required.');
  }

  return Object.freeze({
    actorId: String(actorId),
    actorRole,
    action,
    targetType: String(targetType),
    targetId: String(targetId),
    details: String(details).trim().slice(0, 500),
    createdAt: new Date(now).toISOString(),
  });
}

export function escapeCsvCell(value) {
  let str = value === null || value === undefined ? '' : String(value);

  // Neutralize spreadsheet formula injection (Excel / Google Sheets).
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }

  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsv(headers = [], rows = []) {
  const headerLine = headers.map((h) => escapeCsvCell(h.label)).join(',');
  const dataLines = rows.map((row) =>
    headers.map((h) => escapeCsvCell(row[h.key])).join(',')
  );
  return [headerLine, ...dataLines].join('\r\n');
}

export function buildOverdueReportCsv(loans = [], calculateFineFn = null, now = new Date()) {
  const headers = [
    { key: 'bookCode', label: 'Book ID' },
    { key: 'bookTitle', label: 'Book Title' },
    { key: 'studentName', label: 'Student Name' },
    { key: 'studentCode', label: 'Student ID' },
    { key: 'issuedAt', label: 'Issued Date' },
    { key: 'dueDate', label: 'Due Date' },
    { key: 'overdueDays', label: 'Overdue Days' },
    { key: 'fineAmount', label: 'Fine Amount' },
    { key: 'fineStatus', label: 'Fine Status' },
  ];

  const rows = loans.map((loan) => {
    const fineInfo = calculateFineFn
      ? calculateFineFn(loan.dueDate, now)
      : { overdueDays: loan.overdueDays ?? 0, fineAmount: loan.fineAmount ?? 0 };

    return {
      bookCode: loan.bookCode ?? '',
      bookTitle: loan.bookTitle ?? '',
      studentName: loan.studentName ?? '',
      studentCode: loan.studentCode ?? '',
      issuedAt: loan.issuedAt ? new Date(loan.issuedAt).toISOString().slice(0, 10) : '',
      dueDate: loan.dueDate ? new Date(loan.dueDate).toISOString().slice(0, 10) : '',
      overdueDays: fineInfo.overdueDays,
      fineAmount: fineInfo.fineAmount,
      fineStatus: loan.fineStatus ?? (fineInfo.fineAmount > 0 ? 'unpaid' : 'none'),
    };
  });

  return buildCsv(headers, rows);
}
export const CSV_UTF8_BOM = '\uFEFF';

export function withExcelBom(csvText = '') {
  const str = String(csvText);
  return str.startsWith(CSV_UTF8_BOM) ? str : `${CSV_UTF8_BOM}${str}`;
}

export function filterAuditEntries(entries = [], { action, targetType } = {}) {
  return entries.filter((entry) => {
    if (action && action !== 'ALL' && entry.action !== action) return false;
    if (targetType && targetType !== 'ALL' && entry.targetType !== targetType) return false;
    return true;
  });
}