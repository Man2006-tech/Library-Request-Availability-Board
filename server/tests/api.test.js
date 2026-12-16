/** End-to-end API tests: real Express app + real MongoDB. Numbers match docs/testing.md. */
import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../app.js';
import { startDb, stopDb } from './db.js';
import { seedDatabase } from '../seed/data.js';
import { User } from '../models/User.js';
import { Notification } from '../models/Notification.js';
import { Loan } from '../models/Loan.js';
import { Request } from '../models/Request.js';
import { HoldQueue } from '../models/HoldQueue.js';
import { Book } from '../models/Book.js';

const PASSWORD = 'Test-Password-1';
let users;
let books;

beforeAll(startDb);
afterAll(stopDb);
beforeEach(async () => ({ users, books } = await seedDatabase(PASSWORD, { rounds: 4 })));

/** A browser-like client that keeps cookies and sends the CSRF header. */
function client() {
  const agent = request.agent(app);
  const send = (method) => (url) => agent[method](url).set('X-Requested-With', 'XMLHttpRequest');
  return { get: send('get'), post: send('post'), put: send('put'), patch: send('patch'), delete: send('delete') };
}
async function signIn(email) {
  const c = client();
  const res = await c.post('/api/auth/login').send({ email, password: PASSWORD });
  expect(res.status).toBe(200);
  return c;
}
const demo = () => signIn('demo.student@example.edu');
const aisha = () => signIn('aisha@example.edu');
const staff = () => signIn('staff@example.edu');

const newStudent = { name: 'New Student', studentId: 'SE-55555', email: 'new@example.edu', password: 'Str0ng-pass', confirmPassword: 'Str0ng-pass' };
const profileBody = (extra = {}) => ({ name: 'Demo Student', studentId: 'CS-10001', email: 'demo.student@example.edu', profile: { city: 'Islamabad' }, academic: { semester: 6 }, ...extra });

describe('Authentication', () => {
  it('1. registers a student and stores only a password hash', async () => {
    const res = await client().post('/api/auth/register').send(newStudent);
    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe('student');
    expect(JSON.stringify(res.body)).not.toMatch(/password/i);
    const saved = await User.findOne({ email: newStudent.email }).select('+passwordHash');
    expect(saved.passwordHash).toMatch(/^\$2/);
  });

  it('2. rejects a duplicate email', async () => {
    const res = await client().post('/api/auth/register').send({ ...newStudent, email: 'aisha@example.edu' });
    expect(res.status).toBe(409);
    expect(res.body.error.fields.email).toBeDefined();
  });

  it('public registration cannot create a librarian', async () => {
    const res = await client().post('/api/auth/register').send({ ...newStudent, role: 'librarian' });
    expect(res.body.data.user.role).toBe('student');
  });

  it('3. signs in with an HttpOnly cookie', async () => {
    const res = await client().post('/api/auth/login').send({ email: 'demo.student@example.edu', password: PASSWORD });
    expect(res.status).toBe(200);
    expect(res.headers['set-cookie'][0]).toMatch(/HttpOnly/);
  });

  it('4. rejects a wrong password and throttles repeated guesses', async () => {
    const attempt = () => client().post('/api/auth/login').send({ email: 'demo.student@example.edu', password: 'wrong' });
    for (let i = 0; i < 5; i++) expect((await attempt()).status).toBe(401);
    expect((await attempt()).status).toBe(429);
  });

  it('cancels the session on sign out', async () => {
    const c = await demo();
    expect((await c.post('/api/auth/logout')).status).toBe(200);
    expect((await c.get('/api/auth/me')).status).toBe(401);
  });
});

describe('Profile', () => {
  it('5. returns the student their own profile', async () => {
    const res = await (await demo()).get('/api/profile/me');
    expect(res.status).toBe(200);
    expect(res.body.data.email).toBe('demo.student@example.edu');
    expect(res.body.data.completion.percent).toBeGreaterThan(0);
  });

  it('6. cannot edit another student: ids sent by the client are ignored', async () => {
    const res = await (await demo()).put('/api/profile/me').send(profileBody({ id: String(users.aisha._id), _id: String(users.aisha._id) }));
    expect(res.status).toBe(200);
    expect((await User.findById(users.aisha._id)).name).toBe('Aisha Khan');
    expect((await User.findById(users.demo._id)).profile.city).toBe('Islamabad');
  });

  it('7. cannot change their own role', async () => {
    await (await demo()).put('/api/profile/me').send(profileBody({ role: 'librarian' }));
    expect((await User.findById(users.demo._id)).role).toBe('student');
  });

  it('needs the current password to change the email', async () => {
    const c = await demo();
    expect((await c.put('/api/profile/me').send(profileBody({ email: 'other@example.edu' }))).status).toBe(422);
    const ok = await c.put('/api/profile/me').send(profileBody({ email: 'other@example.edu', currentPassword: PASSWORD }));
    expect(ok.status).toBe(200);
  });

  it('accepts a real image and rejects a renamed program', async () => {
    const c = await demo();
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32)]);
    expect((await c.post('/api/profile/me/photo').attach('photo', png, 'me.png')).status).toBe(201);
    expect((await c.get('/api/profile/me/photo')).headers['content-type']).toBe('image/png');
    expect((await c.post('/api/profile/me/photo').attach('photo', Buffer.from('MZ program'), 'me.png')).status).toBe(422);
    expect((await c.post('/api/profile/me/photo').attach('photo', Buffer.alloc(3 * 1024 * 1024), 'big.png')).status).toBe(422);
    expect((await c.delete('/api/profile/me/photo')).status).toBe(200);
    expect((await c.get('/api/profile/me/photo')).status).toBe(404);
  });

  it('shows librarians no private profile fields', async () => {
    await (await demo()).put('/api/profile/me').send(profileBody({ profile: { address: 'Secret Street 1', phone: '0300 1234567' } }));
    const res = await (await staff()).get(`/api/librarian/students/${users.demo._id}`);
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).not.toMatch(/Secret Street|1234567|address|dateOfBirth/);
  });
});

describe('Catalogue', () => {
  const book = { title: 'Refactoring', author: 'Martin Fowler', category: 'Software Engineering', totalCopies: 2 };

  it('8. lets a librarian add, edit and delete a book', async () => {
    const c = await staff();
    const made = await c.post('/api/books').send(book);
    expect(made.status).toBe(201);
    expect(made.body.data.book.code).toBe('B111');
    const { id } = made.body.data.book;
    expect((await c.put(`/api/books/${id}`).send({ ...book, totalCopies: 3 })).body.data.book.availableCopies).toBe(3);
    expect((await c.delete(`/api/books/${id}`)).status).toBe(200);
    expect((await c.get(`/api/books/${id}`)).status).toBe(404);
  });

  it('9. does not let a student manage books', async () => {
    const c = await demo();
    expect((await c.post('/api/books').send(book)).status).toBe(403);
    expect((await c.delete(`/api/books/${books.B101._id}`)).status).toBe(403);
  });

  it('refuses to delete a book that is on loan', async () => {
    expect((await (await staff()).delete(`/api/books/${books.B102._id}`)).status).toBe(409);
  });

  it('13. returns proper errors for bad or unknown ids', async () => {
    const c = await demo();
    expect((await c.get('/api/books/not-an-id')).status).toBe(400);
    expect((await c.get('/api/books/0123456789abcdef01234567')).status).toBe(404);
  });

  it('14. rejects missing required fields', async () => {
    const res = await (await staff()).post('/api/books').send({});
    expect(res.status).toBe(422);
    expect(Object.keys(res.body.error.fields)).toEqual(expect.arrayContaining(['title', 'author', 'category']));
  });

  it('18. searches and filters correctly', async () => {
    const c = await demo();
    const titles = async (query) => (await c.get('/api/books').query(query)).body.data.books.map((b) => b.title);
    expect(await titles({ q: 'tanenbaum' })).toEqual(['Computer Networks']);
    expect(await titles({ q: 'B101' })).toEqual(['Clean Code']);
    expect(await titles({ category: 'Databases' })).toEqual(['Database Systems']);
    expect((await titles({ status: 'available', limit: 50 })).length).toBe(4);
    expect(await titles({ q: 'no-such-book' })).toEqual([]);
  });
});

describe('Requests', () => {
  it('10. lets a student request an available book', async () => {
    const res = await (await demo()).post('/api/requests').send({ bookId: String(books.B101._id) });
    expect(res.status).toBe(201);
    expect((await Book.findById(books.B101._id)).availableCopies).toBe(0);
  });

  it('gives the last copy to only one of two students', async () => {
    const [a, b] = [await demo(), await aisha()];
    const body = { bookId: String(books.B101._id) };
    const results = await Promise.all([a.post('/api/requests').send(body), b.post('/api/requests').send(body)]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
  });

  it('enforces the limit of 3 loans and pending requests', async () => {
    const c = await demo(); // already has 2 loans
    expect((await c.post('/api/requests').send({ bookId: String(books.B101._id) })).status).toBe(201);
    expect((await c.post('/api/requests').send({ bookId: String(books.B103._id) })).status).toBe(422);
  });

  it('11. hides another student’s request and loan', async () => {
    const c = await demo();
    const other = await Request.findOne({ code: 'R001' });
    expect((await c.get(`/api/requests/${other._id}`)).status).toBe(403);
    expect((await c.patch(`/api/requests/${other._id}/cancel`)).status).toBe(403);
    const loan = await Loan.findOne({ student: users.aisha._id });
    expect((await c.post(`/api/loans/${loan._id}/return`)).status).toBe(403);
    expect((await c.post(`/api/loans/${loan._id}/renew`)).status).toBe(403);
  });

  it('does not let a student approve or reject', async () => {
    const c = await demo();
    const pending = await Request.findOne({ code: 'R001' });
    expect((await c.patch(`/api/librarian/requests/${pending._id}/approve`)).status).toBe(403);
    expect((await c.patch(`/api/librarian/requests/${pending._id}/reject`).send({ reason: 'because' })).status).toBe(403);
  });

  it('12. lets a librarian approve (issues a loan) and reject (with a reason)', async () => {
    const c = await staff();
    const [first, second] = await Request.find().sort({ code: 1 });
    expect((await c.patch(`/api/librarian/requests/${first._id}/approve`)).status).toBe(200);
    expect(await Loan.exists({ request: first._id, active: true })).toBeTruthy();
    expect((await c.patch(`/api/librarian/requests/${first._id}/approve`)).status).toBe(409);
    expect((await c.patch(`/api/librarian/requests/${second._id}/reject`).send({ reason: 'no' })).status).toBe(422);
    const rejected = await c.patch(`/api/librarian/requests/${second._id}/reject`).send({ reason: 'Reference copy only' });
    expect(rejected.body.data.request.rejectReason).toBe('Reference copy only');
  });

  it('renews an eligible loan but not an overdue one', async () => {
    const c = await demo();
    const loanOf = async (code) => Loan.findOne({ student: users.demo._id, book: books[code]._id });
    expect((await c.post(`/api/loans/${(await loanOf('B104'))._id}/renew`)).status).toBe(200);
    expect((await c.post(`/api/loans/${(await loanOf('B107'))._id}/renew`)).status).toBe(409);
  });
});

describe('Returns, FIFO queue and notifications', () => {
  const returnBook = async (code) => {
    const loan = await Loan.findOne({ book: books[code]._id, active: true });
    return (await staff()).patch(`/api/librarian/loans/${loan._id}/return`);
  };

  it('15. returns a book to the shelf when nobody is waiting', async () => {
    const res = await returnBook('B104');
    expect(res.status).toBe(200);
    expect(res.body.data.loan.active).toBe(false);
    expect((await Book.findById(books.B104._id)).status).toBe('available');
    expect((await returnBook('B102')).status).toBe(200);
  });

  it('16. serves the queue first in, first out', async () => {
    await returnBook('B108'); // Aisha joined before Demo Student
    expect(await Request.exists({ book: books.B108._id, student: users.aisha._id, status: 'pending' })).toBeTruthy();
    const left = await HoldQueue.find({ book: books.B108._id });
    expect(left.map((q) => String(q.student))).toEqual([String(users.demo._id)]);
  });

  it('17. notifies only the correct student, who can mark it read', async () => {
    await returnBook('B108');
    const all = await Notification.find();
    expect(all).toHaveLength(1);
    expect(String(all[0].recipient)).toBe(String(users.aisha._id));
    const other = await demo();
    expect((await other.patch(`/api/notifications/${all[0]._id}/read`)).status).toBe(404);
    const owner = await aisha();
    expect((await owner.get('/api/notifications')).body.data.unread).toBe(1);
    expect((await owner.patch(`/api/notifications/${all[0]._id}/read`)).status).toBe(200);
    expect((await owner.get('/api/notifications')).body.data.unread).toBe(0);
  });

  it('creates no notification when the return is refused', async () => {
    const loan = await Loan.findOne({ book: books.B108._id, active: true });
    expect((await (await demo()).post(`/api/loans/${loan._id}/return`)).status).toBe(403);
    expect(await Notification.countDocuments()).toBe(0);
  });

  it('lets a student join a queue once, only when unavailable', async () => {
    const c = await demo();
    expect((await c.post('/api/queues').send({ bookId: String(books.B102._id) })).body.data.position).toBe(2);
    expect((await c.post('/api/queues').send({ bookId: String(books.B102._id) })).status).toBe(409);
    expect((await c.post('/api/queues').send({ bookId: String(books.B101._id) })).status).toBe(409);
  });

  it('serves the dashboards', async () => {
    const mine = (await (await demo()).get('/api/dashboard/student')).body.data;
    expect(mine.stats).toMatchObject({ borrowed: 2, queued: 1 });
    const lib = (await (await staff()).get('/api/dashboard/librarian')).body.data;
    expect(lib.stats).toMatchObject({ total: 10, pending: 2, overdue: 1 });
  });
});
