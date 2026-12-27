export const DEFAULT_PICKUP_WINDOW_HOURS = 48;

export function computePickupDeadline(
  reservedAt = new Date(),
  windowHours = DEFAULT_PICKUP_WINDOW_HOURS
) {
  const start = new Date(reservedAt);
  if (Number.isNaN(start.getTime())) {
    throw new RangeError('Invalid reservation date.');
  }
  if (!Number.isFinite(windowHours) || windowHours <= 0) {
    throw new RangeError('Pickup window hours must be > 0.');
  }
  return new Date(start.getTime() + windowHours * 60 * 60 * 1000);
}

export function isReservationExpired(request, now = new Date()) {
  if (!request || request.status !== 'pending' || !request.autoFromQueue || !request.pickupDeadline) {
    return false;
  }
  const ref = new Date(now).getTime();
  const deadline = new Date(request.pickupDeadline).getTime();
  return !Number.isNaN(ref) && !Number.isNaN(deadline) && ref > deadline;
}

export function sortFifoQueue(queueEntries = []) {
  return [...queueEntries].sort((a, b) => {
    const timeDiff = new Date(a.joinedAt).getTime() - new Date(b.joinedAt).getTime();
    if (timeDiff !== 0) return timeDiff;
    return String(a._id ?? '').localeCompare(String(b._id ?? ''));
  });
}

export function getQueuePosition(queueEntries = [], studentId) {
  const sorted = sortFifoQueue(queueEntries);
  const idx = sorted.findIndex((entry) => String(entry.student) === String(studentId));
  return idx === -1 ? null : idx + 1;
}

export function planQueuePromotion({
  book,
  queueEntries = [],
  now = new Date(),
  windowHours = DEFAULT_PICKUP_WINDOW_HOURS,
}) {
  const sorted = sortFifoQueue(queueEntries);

  if (sorted.length > 0) {
    const [nextEntry, ...remainingQueue] = sorted;
    const pickupDeadline = computePickupDeadline(now, windowHours);
    return {
      action: 'PROMOTE_NEXT',
      nextEntry,
      remainingQueue,
      nextBookStatus: 'reserved',
      pickupDeadline,
      notificationMessage: `"${book.title}" is now reserved for you. Please pick it up within ${windowHours} hours.`,
    };
  }

  return {
    action: 'MARK_AVAILABLE',
    nextEntry: null,
    remainingQueue: [],
    nextBookStatus: 'available',
    pickupDeadline: null,
    notificationMessage: null,
  };
}

export function planExpiredSweep({
  requests = [],
  queueByBook = {},
  booksById = {},
  now = new Date(),
  windowHours = DEFAULT_PICKUP_WINDOW_HOURS,
}) {
  const expiredRequestIds = [];
  const promotions = [];

  for (const request of requests) {
    if (!isReservationExpired(request, now)) continue;
    expiredRequestIds.push(request._id);

    const bookKey = String(request.book);
    const book = booksById[bookKey] ?? { title: 'Reserved Book' };
    const queueEntries = queueByBook[bookKey] ?? [];
    promotions.push({
      bookId: bookKey,
      expiredRequestId: request._id,
      ...planQueuePromotion({ book, queueEntries, now, windowHours }),
    });
  }

  return { expiredRequestIds, promotions };
}
export function getRemainingPickupHours(request, now = new Date()) {
  if (!request || !request.pickupDeadline) {
    return { hoursLeft: null, isExpired: false };
  }
  const ref = new Date(now).getTime();
  const deadline = new Date(request.pickupDeadline).getTime();
  if (Number.isNaN(ref) || Number.isNaN(deadline)) {
    throw new RangeError('Invalid date provided for pickup window check.');
  }
  const diffMs = deadline - ref;
  if (diffMs <= 0) {
    return { hoursLeft: 0, isExpired: true };
  }
  return {
    hoursLeft: Math.ceil(diffMs / (60 * 60 * 1000)),
    isExpired: false,
  };
}