import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { photoUpload } from '../middleware/upload.js';
import * as auth from '../controllers/auth.js';
import * as profile from '../controllers/profile.js';
import * as books from '../controllers/books.js';
import * as student from '../controllers/student.js';
import * as librarian from '../controllers/librarian.js';

export const api = Router();
const asStudent = [requireAuth, requireRole('student')];
const asLibrarian = [requireAuth, requireRole('librarian')];

api.get('/health', (req, res) => res.json({ data: { status: 'ok' } }));
api.get('/meta', books.meta);
api.get('/stats', books.publicStats);

// authentication
api.post('/auth/register', auth.register);
api.post('/auth/login', auth.login);
api.post('/auth/logout', requireAuth, auth.logout);
api.get('/auth/me', requireAuth, auth.me);

// own profile (the user id always comes from the token, never from the request)
api.get('/profile/me', requireAuth, profile.get);
api.put('/profile/me', asStudent, profile.update);
api.get('/profile/me/photo', requireAuth, profile.getPhoto);
api.post('/profile/me/photo', requireAuth, photoUpload, profile.savePhoto);
api.delete('/profile/me/photo', requireAuth, profile.removePhoto);

// catalogue
api.get('/books', requireAuth, books.list);
api.get('/books/:id', requireAuth, books.detail);
api.post('/books', asLibrarian, books.create);
api.put('/books/:id', asLibrarian, books.update);
api.delete('/books/:id', asLibrarian, books.remove);

// student requests, loans, queues
api.get('/requests/my', asStudent, student.myRequests);
api.post('/requests', asStudent, student.createRequest);
api.get('/requests/:id', requireAuth, student.getRequest);
api.patch('/requests/:id/cancel', asStudent, student.cancelRequest);
api.get('/loans/my', asStudent, student.myLoans);
api.post('/loans/:id/renew', asStudent, student.renew);
api.post('/loans/:id/return', asStudent, student.returnOwn);
api.get('/queues/my', asStudent, student.myQueues);
api.post('/queues', asStudent, student.joinQueue);
api.delete('/queues/:id', requireAuth, student.leaveQueue);

// notifications
api.get('/notifications', requireAuth, student.notifications);
api.patch('/notifications/read-all', requireAuth, student.readAll);
api.patch('/notifications/:id/read', requireAuth, student.readOne);

// dashboards
api.get('/dashboard/student', asStudent, student.dashboard);
api.get('/dashboard/librarian', asLibrarian, librarian.dashboard);

// librarian
api.get('/librarian/requests', asLibrarian, librarian.requests);
api.patch('/librarian/requests/:id/approve', asLibrarian, librarian.approve);
api.patch('/librarian/requests/:id/reject', asLibrarian, librarian.reject);
api.post('/librarian/requests/process-expired', asLibrarian, librarian.processExpired);
api.get('/librarian/loans', asLibrarian, librarian.loans);
api.patch('/librarian/loans/:id/return', asLibrarian, librarian.returnLoan);
api.patch('/librarian/loans/:id/override-renew', asLibrarian, librarian.overrideRenew);
api.patch('/librarian/loans/:id/fine-paid', asLibrarian, librarian.markFinePaid);
api.get('/librarian/policy', asLibrarian, librarian.getPolicy);
api.patch('/librarian/policy', asLibrarian, librarian.updatePolicy);
api.get('/librarian/audit-logs', asLibrarian, librarian.auditLogs);
api.get('/librarian/reports/overdue.csv', asLibrarian, librarian.exportOverdueCsv);
api.get('/librarian/queues', asLibrarian, librarian.queues);
api.get('/librarian/students/:id', asLibrarian, librarian.student);