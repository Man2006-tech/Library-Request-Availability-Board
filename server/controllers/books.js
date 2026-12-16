import { Book } from '../models/Book.js';
import { Loan } from '../models/Loan.js';
import { Request } from '../models/Request.js';
import { HoldQueue } from '../models/HoldQueue.js';
import { CATEGORIES, RULES } from '../config/constants.js';
import * as library from '../services/library.js';
import { bookView } from '../services/views.js';
import { validateBook, bookQuery } from '../validators/library.js';
import { objectId } from '../validators/common.js';

export const meta = (req, res) => res.json({ data: { categories: CATEGORIES, rules: RULES } });

/** Totals only - safe to show on the public landing page. */
export async function publicStats(req, res) {
  const count = (filter) => Book.countDocuments({ isDeleted: false, ...filter });
  const [total, available, borrowed, reserved] = await Promise.all(
    [count({}), count({ status: 'available' }), count({ status: 'borrowed' }), count({ status: 'reserved' })]);
  res.json({ data: { total, available, borrowed, reserved } });
}

/** Adds what the signed-in student has to do with each book. */
async function withMine(books, user) {
  const ids = books.map((b) => b._id);
  const [loans, requests, queue] = await Promise.all([
    Loan.find({ book: { $in: ids }, active: true }),
    Request.find({ book: { $in: ids }, status: 'pending' }),
    HoldQueue.find({ book: { $in: ids } }).sort({ createdAt: 1, _id: 1 })
  ]);
  const same = (a, b) => String(a) === String(b);
  return books.map((book) => {
    const waiting = queue.filter((q) => same(q.book, book._id));
    const bookLoans = loans.filter((l) => same(l.book, book._id));
    const myLoan = bookLoans.find((l) => same(l.student, user._id));
    const myRequest = requests.find((r) => same(r.book, book._id) && same(r.student, user._id));
    const nextDue = bookLoans.map((l) => l.dueAt).sort((a, b) => a - b)[0] || null;
    return {
      ...bookView(book),
      nextDueAt: nextDue,
      queueLength: waiting.length,
      myQueuePosition: waiting.findIndex((q) => same(q.student, user._id)) + 1,
      myLoanId: myLoan ? String(myLoan._id) : null,
      myRequestId: myRequest ? String(myRequest._id) : null
    };
  });
}

export async function list(req, res) {
  const { filter, page, limit, sort } = bookQuery(req.query);
  const [books, total] = await Promise.all([
    Book.find(filter).collation({ locale: 'en' }).sort(sort).skip((page - 1) * limit).limit(limit),
    Book.countDocuments(filter)
  ]);
  res.json({ data: { books: await withMine(books, req.user), total, page, pages: Math.max(1, Math.ceil(total / limit)) } });
}

export async function detail(req, res) {
  const book = await library.findBook(objectId(req.params.id, 'book ID'));
  const [view] = await withMine([book], req.user);
  res.json({ data: { book: view } });
}

export async function create(req, res) {
  const book = await library.createBook(validateBook(req.body));
  res.status(201).json({ data: { book: bookView(book) } });
}

export async function update(req, res) {
  const id = objectId(req.params.id, 'book ID');
  res.json({ data: { book: bookView(await library.updateBook(id, validateBook(req.body))) } });
}

export async function remove(req, res) {
  res.json({ data: { book: bookView(await library.deleteBook(objectId(req.params.id, 'book ID'))) } });
}
