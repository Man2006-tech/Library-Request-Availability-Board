/** Checks that need no database: they are rejected before any data is read. */
import { describe, it, expect } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { app } from '../app.js';
import { detectImage } from '../middleware/upload.js';
import { validateProfile } from '../validators/profile.js';
import { validateRegister } from '../validators/auth.js';
import { bookQuery } from '../validators/library.js';
import { renewBlockReason } from '../services/library.js';

const post = (url) => request(app).post(url).set('X-Requested-With', 'XMLHttpRequest');

describe('Unauthorized requests', () => {
  it.each([
    ['get', '/api/profile/me'], ['get', '/api/books'], ['get', '/api/requests/my'],
    ['get', '/api/loans/my'], ['get', '/api/notifications'], ['get', '/api/dashboard/librarian']
  ])('%s %s without a session returns 401', async (method, url) => {
    const res = await request(app)[method](url);
    expect(res.status).toBe(401);
  });

  it('rejects a token signed with another secret', async () => {
    const forged = jwt.sign({ sub: '0123456789abcdef01234567', v: 0 }, 'x'.repeat(40));
    const res = await request(app).get('/api/auth/me').set('Cookie', `lrab_token=${forged}`);
    expect(res.status).toBe(401);
  });

  it('blocks a state-changing request without the CSRF header', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'a@b.co', password: 'x' });
    expect(res.status).toBe(403);
  });

  it('blocks a request from another website', async () => {
    const res = await post('/api/auth/login').set('Origin', 'https://evil.example').send({});
    expect(res.status).toBe(403);
  });
});

describe('Invalid input', () => {
  it('rejects missing registration fields with 422', async () => {
    const res = await post('/api/auth/register').send({});
    expect(res.status).toBe(422);
    expect(Object.keys(res.body.error.fields)).toEqual(expect.arrayContaining(['name', 'studentId', 'email', 'password']));
  });

  it('rejects broken JSON with 400 and no stack trace', async () => {
    const res = await post('/api/auth/login').set('Content-Type', 'application/json').send('{bad');
    expect(res.status).toBe(400);
    expect(res.text).not.toMatch(/at .*\.js/);
  });

  it('returns 404 for an unknown endpoint', async () => {
    expect((await request(app).get('/api/nothing')).status).toBe(404);
  });
});

describe('Validation rules', () => {
  it('never reads a role from the registration form', () => {
    const out = validateRegister({ name: 'Eve Test', studentId: 'cs-12345', email: 'E@x.co', password: 'password1', confirmPassword: 'password1', role: 'librarian' });
    expect(out).not.toHaveProperty('role');
    expect(out.email).toBe('e@x.co');
  });

  it('only writes whitelisted profile fields', () => {
    const set = validateProfile({ name: 'Eve Test', studentId: 'CS-12345', email: 'e@x.co', role: 'librarian', accountStatus: 'active', profile: { role: 'librarian' } });
    expect(Object.keys(set).some((key) => /role|accountStatus|passwordHash/.test(key))).toBe(false);
  });

  it('refuses search values that are MongoDB operators', () => {
    expect(() => bookQuery({ q: { $ne: '' } })).toThrow();
    expect(() => bookQuery({ category: { $gt: '' } })).toThrow();
  });

  it('recognises images by content, not by file name', () => {
    expect(detectImage(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(detectImage(Buffer.from('MZ this is a program'))).toBeNull();
    expect(detectImage(Buffer.from('<svg onload=alert(1)></svg>'))).toBeNull();
  });

  it('applies the renewal rules', () => {
    const loan = { active: true, renewals: 0, dueAt: new Date(Date.now() + 86400000) };
    expect(renewBlockReason(loan, 0)).toBeNull();
    expect(renewBlockReason(loan, 1)).toMatch(/waiting/);
    expect(renewBlockReason({ ...loan, renewals: 2 }, 0)).toMatch(/limit/i);
    expect(renewBlockReason({ ...loan, dueAt: new Date(0) }, 0)).toMatch(/Overdue/);
  });
});
