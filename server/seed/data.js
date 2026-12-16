/** The Assignment 1 / 2 sample records (database/seed.sql), now as MongoDB documents. */
import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { ProfilePhoto } from '../models/ProfilePhoto.js';
import { Book } from '../models/Book.js';
import { Request } from '../models/Request.js';
import { Loan } from '../models/Loan.js';
import { HoldQueue } from '../models/HoldQueue.js';
import { Notification } from '../models/Notification.js';
import { LoginAttempt } from '../models/LoginAttempt.js';
import { Counter } from '../models/Counter.js';
import { addDays, endOfDayIn, localDate } from '../services/dates.js';

const STUDENTS = [
  ['demo', 'Demo Student', 'CS-10001', 'demo.student@example.edu'],
  ['aisha', 'Aisha Khan', 'CS-10002', 'aisha@example.edu'],
  ['bilal', 'Bilal Ahmed', 'EE-10003', 'bilal@example.edu'],
  ['sara', 'Sara Malik', 'SE-10004', 'sara@example.edu']
];

// [code, title, author, category, total copies, available copies, status]
const BOOKS = [
  ['B101', 'Clean Code', 'Robert C. Martin', 'Software Engineering', 1, 1, 'available'],
  ['B102', 'JavaScript Basics', 'David Flanagan', 'Programming', 1, 0, 'borrowed'],
  ['B103', 'Database Systems', 'Ramez Elmasri', 'Databases', 3, 3, 'available'],
  ['B104', 'Operating Systems', 'Abraham Silberschatz', 'Systems', 1, 0, 'borrowed'],
  ['B105', 'Web Development', 'Jon Duckett', 'Web Development', 1, 0, 'reserved'],
  ['B106', 'Computer Networks', 'Andrew Tanenbaum', 'Networking', 2, 2, 'available'],
  ['B107', 'Introduction to Algorithms', 'Thomas Cormen', 'Algorithms', 1, 0, 'borrowed'],
  ['B108', 'Discrete Mathematics', 'Kenneth Rosen', 'Mathematics', 1, 0, 'borrowed'],
  ['B109', 'Software Engineering', 'Ian Sommerville', 'Software Engineering', 2, 2, 'available'],
  ['B110', 'Artificial Intelligence: A Modern Approach', 'Stuart Russell', 'Artificial Intelligence', 1, 0, 'reserved']
];

export async function seedDatabase(password, { rounds = 12 } = {}) {
  const models = [User, ProfilePhoto, Book, Request, Loan, HoldQueue, Notification, LoginAttempt, Counter];
  await Promise.all(models.map((model) => model.deleteMany({})));

  const passwordHash = await bcrypt.hash(password, rounds);
  const users = {};
  for (const [key, name, studentId, email] of STUDENTS) {
    users[key] = await User.create({
      name, studentId, email, passwordHash, role: 'student',
      academic: { university: 'National University of Sciences & Technology', school: 'SEECS', department: 'Computing', program: 'BE Software Engineering', semester: 5 }
    });
  }
  users.staff = await User.create({ name: 'Library Staff', email: 'staff@example.edu', passwordHash, role: 'librarian' });

  const books = {};
  for (const [code, title, author, category, totalCopies, availableCopies, status] of BOOKS) {
    books[code] = await Book.create({ code, title, author, category, totalCopies, availableCopies, status });
  }

  const loan = (code, key, borrowedDaysAgo, dueInDays, renewals = 0) => Loan.create({
    book: books[code]._id, student: users[key]._id, renewals,
    borrowedAt: addDays(new Date(), -borrowedDaysAgo), dueAt: endOfDayIn(dueInDays)
  });
  await loan('B102', 'aisha', 8, 6);
  await loan('B104', 'demo', 11, 3);
  await loan('B107', 'demo', 30, -2, 1);    // overdue on purpose
  await loan('B108', 'sara', 5, 9);

  await Request.create({ code: 'R001', book: books.B105._id, student: users.bilal._id, pickupDate: localDate(1), note: 'Needed for the web design course.' });
  await Request.create({ code: 'R002', book: books.B110._id, student: users.sara._id, pickupDate: localDate(2) });

  const queue = [['B102', 'bilal', 3], ['B105', 'sara', 2], ['B108', 'aisha', 2], ['B108', 'demo', 1]];
  for (const [code, key, daysAgo] of queue) {
    await HoldQueue.create({ book: books[code]._id, student: users[key]._id, createdAt: addDays(new Date(), -daysAgo) });
  }

  await Counter.create([{ _id: 'book', seq: 10 }, { _id: 'request', seq: 2 }]);
  return { users, books };
}
