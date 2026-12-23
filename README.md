# Library Request & Availability Board (MERN)

**Idea #14** · Web Engineering · CLO 1–4
**Assigned rule:** catalog search, hold queue, due dates, renewals and librarian processing. *Avoid claiming real library integration.*

Live Application on Vercel
**<https://library-request-availability-board-seven.vercel.app/>**

## Overview and project evolution
A full-stack Library Request & Availability Board built with React, Express, Node.js, and MongoDB.

| Stage | Technology | Where |
|---|---|---|
| Stage 1 (Assignment 1) | HTML, CSS, JavaScript | Static UI & client-side prototype |
| Stage 2 (Assignment 2) | PHP, PDO, SQLite, Fetch | Server-rendered & SQLite API prototype |
| Stage 3 (MERN Migration) | MongoDB, Express, React, Node | Rebuilt as a decoupled MERN application |
| **Stage 4 (Complete Project)** | **MERN + Production Hardening** | **Current repository root (`client/`, `server/`)** |

### Project Stage & Key Modifications
To transition this application from an academic prototype into a complete, reliable full-stack project, the following engineering improvements were implemented:
- **Domain-Restricted Student Onboarding:** Enforced case-insensitive, trimmed `@seecs.edu.pk` email validation on both the React registration form and Express/Mongoose backend, preventing unauthorized domain sign-ups while preserving existing librarian/admin accounts.
- **Standardized Authentication & Accessible UX:** Unified password policy (minimum 6 characters) across frontend and backend validators, and replaced plain text toggles with accessible, keyboard-navigable eye/eye-off icons embedded inside password fields on both Sign In and Registration pages.
- **Reliable Profile Picture Storage & Fallback:** Resolved BSON `Binary` vs. `Buffer` validation issues in `ProfilePhoto`, enabled authenticated photo upload/removal for all signed-in roles (students and librarians), and added graceful client-side fallback to initials avatars on load errors.
- **Security & Full-Stack Integration:** Maintained bcrypt (cost 12) password hashing, HttpOnly JWT session cookies, CSRF origin/header guards, Helmet security headers, role-based access control, and verified production client bundling.

The colour palette and component styles are Assignment 2's stylesheet, copied unchanged to `client/src/styles/base.css`. The new layout (sidebar, top bar, side panels) is in `app.css`.

## Features
- **Students:** dashboard, catalogue (search, filters, sorting, pages), book details, requests, FIFO hold queue, loans, renewals, returns, history, notifications.
- **Librarians:** dashboard, book add/edit/delete, approve/reject with reason (approval issues the book), returns, hold queues, limited student details.
- **New: student profile.** Picture (preview, change, remove), personal, academic, contact and about sections, completion percentage, password-confirmed email change. Only the owner sees private fields.
- **New: notifications.** When a copy is returned or freed, the first student in the queue gets a pending request and an in-app notification. Approvals and rejections notify too.

## Architecture
```
React (Vite, :5173) --/api, HttpOnly cookie--> Express (:5000) --Mongoose--> MongoDB
routes -> middleware (auth, role, CSRF, upload) -> controllers -> validators/services -> models
```
React state uses Context (session, notifications of success/error) and small `useFetch` / `useAction` hooks.

```
Library-Request-Availability-Board/
├── client/src/  components/ pages/ layouts/ context/ hooks/ services/ utils/ styles/
├── server/      config/ controllers/ middleware/ models/ routes/ services/ validators/ seed/ tests/
├── docs/        api-documentation, database-mapping, testing, inspection-and-plan
└── screenshots/
```

## MongoDB collections and SQLite mapping
`users`, `profilePhotos`, `books`, `requests`, `loans`, `holdQueues`, `notifications`, `loginAttempts`, `counters`.

| SQLite table | MongoDB collection | Notes |
|---|---|---|
| `users` | `users` | profile and academic data embedded |
| (new) | `profilePhotos` | one image per user |
| `books` | `books` | adds copies, cover, soft delete |
| `requests` | `requests` | references book and student |
| `loans` | `loans` | adds `active` flag |
| `hold_queue` | `holdQueues` | FIFO by `createdAt`, then `_id` |
| `login_attempts` | `loginAttempts` | expires automatically (TTL index) |
| (new) | `notifications` | references recipient and book |
| `AUTOINCREMENT` | `counters` | builds the readable codes B111, R003 |

### Design decisions
- **Rows become documents.** Column names become camelCase fields; ISO text timestamps become BSON `Date`.
- **Primary keys.** Integer `id` becomes `_id` (ObjectId). Readable codes stay as a unique `code` field.
- **Foreign keys** (`book_id`, `user_id`, `resolved_by`) become ObjectId references (`book`, `student`, `resolvedBy`) read with `populate()`. MongoDB does not enforce them, so the service layer checks that records exist, and books are soft-deleted so loan history never points at nothing.
- **Embedded or referenced.** `profile` and `academic` are embedded in the user because they are one-to-one and always read with it. Requests, loans, queue entries and notifications are referenced because they grow without limit. The photo is separate so ordinary user queries stay small.
- **Validation.** `NOT NULL` → `required`; `CHECK (... IN ...)` → `enum`; length checks → `minlength` / `maxlength`; `UNIQUE COLLATE NOCASE` → unique index with lower-casing or a collation; `CHECK (renewals >= 0)` → `min: 0`. Requests are also validated in `validators/` before reaching Mongoose.
- **Partial unique indexes.** "One pending request per book" becomes "one per student per book", and "one active loan per book" becomes "one per student per book", because a title can now have several copies. `availableCopies` limits how many can be taken.
- **Transactions.** Used automatically on a replica set (Atlas). On a standalone local server, each change begins with an atomic conditional update (`availableCopies > 0`, `status: 'pending'`, `active: true`), so a copy cannot be taken twice. A crash halfway through could still leave a partial change, and two simultaneous requests from the same student could pass the limit of 3.
- **Profile information** is new: `users.profile` (phone, date of birth, gender, city, area, private address, bio, interests, skills) and `users.academic` (university, school, department, program, semester, year, section, registration number, courses, graduation year).
- **Notifications** store `recipient`, `type`, `message`, `book`, `readAt`; unread means `readAt` is null.
- **Seed data.** The ten Assignment 2 books and sample loans, requests and queues are recreated by `server/seed/data.js`. Some titles now have 2 or 3 copies. This is a fresh seed, not a transfer of your SQLite file.

## API
39 endpoints, all documented in [docs/api-documentation.md](docs/api-documentation.md).

## Authentication, authorization and security
- Passwords hashed with bcrypt (cost 12); hashes are never returned.
- Signed token (2 hours) in an HttpOnly, SameSite=Lax cookie (Secure in production); sign-out cancels it.
- Role read from the database on every request; public registration always creates a student.
- Ownership checks on requests, loans, queue entries, notifications and profile.
- Server validation with field whitelists; search text is escaped (no query injection).
- CSRF: custom header plus Origin check. CORS allows only `CLIENT_ORIGIN`. Security headers by Helmet.
- Uploads: ≤2 MB, type decided from file bytes, stored in the database (no file paths).
- Sign-in throttled after 5 failures in 5 minutes. Errors never include stack traces.
- Secrets only in `server/.env`, which is git-ignored.

## How to run

### Option 1: Live Application on Vercel
**<https://library-request-availability-board-seven.vercel.app/>**

No install or build step is needed. Open the link to use the live React frontend and Express/MongoDB Atlas backend directly (you can register a new student account or sign in with the demo accounts below).

### Option 2: Run locally (Windows, VS Code, PowerShell)

#### 1. Install
- **Node.js 22 LTS** from <https://nodejs.org>. Check with `node -v` (needs 22.12 or newer).
- **MongoDB**, one of:
  - *Local:* install "MongoDB Community Server" (keep "Install as a Service" ticked). It then runs by itself at `mongodb://127.0.0.1:27017`.
  - *Atlas (cloud):* create a free cluster at <https://www.mongodb.com/atlas>, add a database user, allow your IP under Network Access, and copy the connection string. Put `/library_board` before the `?`.

If PowerShell says *running scripts is disabled*, run once: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

#### 2. Backend (first terminal)
```powershell
cd server
npm install
copy .env.example .env
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```
Open `server\.env` and set:

| Variable | Value |
|---|---|
| `MONGODB_URI` | leave as is for local, or paste the Atlas string |
| `JWT_SECRET` | the long text printed by the last command |
| `SEED_PASSWORD` | any password of 8+ characters that you choose |

Other variables (`PORT`, `NODE_ENV`, `CLIENT_ORIGIN`, `TZ_OFFSET_MINUTES`) can stay.

```powershell
npm run seed    # creates demo data (deletes existing data in this database)
npm run dev     # "Library API running on http://localhost:5000"
```

#### 3. Frontend (second terminal)
```powershell
cd client
npm install
npm run dev
```
Open **<http://localhost:5173>** (use `localhost`, not `127.0.0.1`). Stop either terminal with `Ctrl + C`.

#### 4. How to Sign In (Student & Admin / Librarian)

You can sign in using **email and password** on the `/login` page:

1. **Student Login**
   - **Demo Student:** `demo.student@seecs.edu.pk` (also `aisha@seecs.edu.pk`, `bilal@seecs.edu.pk`, `sara@seecs.edu.pk`)
   - **Password:** Your configured `SEED_PASSWORD` (for local setup).
   - **New Student Registration:** Click **Create an account** (`/register`) and sign up with any valid `@seecs.edu.pk` email address and a password of at least **6 characters**.
2. **Admin / Librarian Login**
   - **Librarian / Admin Email:** `staff@example.edu`
   - **Password:** Your configured `SEED_PASSWORD` (for local setup).
   - Once signed in, librarians are routed directly to `/librarian` to manage the book catalogue, approve/reject requests, process returns, and monitor FIFO hold queues.

| Role | Email | Access |
|---|---|---|
| Student | `demo.student@seecs.edu.pk` (or any `@seecs.edu.pk` account) | Catalogue, requests, FIFO queue, loans, renewals, profile |
| Admin / Librarian | `staff@example.edu` | Librarian dashboard, book CRUD, request approval/rejection, returns, queues |

#### 5. Tests
`cd server` then `npm test`. Details and actual results: [docs/testing.md](docs/testing.md).

#### Common problems
| Problem | Fix |
|---|---|
| `ECONNREFUSED 127.0.0.1:27017` | Start the "MongoDB" service (press Win+R, `services.msc`) |
| `Set JWT_SECRET...` | Edit `server\.env` |
| "Cannot reach the server" | The backend terminal must be running |
| `EADDRINUSE` | Another program uses the port; close it |

## Demonstration walkthrough
1. Student: **Book Catalogue** → request *Clean Code*; join the queue for *Discrete Mathematics* (already queued as #2).
2. **My Profile** → upload a picture, edit details, save.
3. Sign out, sign in as librarian → **Requests** → approve; **Loans & Returns** → return *Discrete Mathematics*.
4. Sign in as `aisha@example.edu` → the bell shows the queue notification.

## Deployment
One web service, so the cookie stays on one address: build command `cd client && npm install && npm run build && cd ../server && npm install`, start command `node server/server.js`. Set `NODE_ENV=production`, `MONGODB_URI` (Atlas), `JWT_SECRET`, and `CLIENT_ORIGIN` to the site's https address. Express serves `client/dist` and the API together, so no separate API URL is needed. Do not run the seed on a production database.

## Preserving the project stages
All earlier stages are documented in the repository history:
- **Stage 1:** Static HTML, CSS, and JavaScript prototype.
- **Stage 2:** PHP, PDO, and SQLite prototype (`git tag assignment-2`).
- **Stage 3 & 4 (Current):** Complete MERN stack application (`client/` + `server/`) with production hardening.

## Screenshots
These were captured from this code with the seed data, using temporary in-memory storage in place of MongoDB. Retake them on your computer if your instructor expects the real setup.

| Home | Student dashboard |
|---|---|
| ![Home](screenshots/01-home.png) | ![Dashboard](screenshots/03-student-dashboard.png) |
| **Catalogue** | **Profile** |
| ![Catalogue](screenshots/04-catalogue.png) | ![Profile](screenshots/09-profile.png) |
| **Librarian dashboard** | **Requests** |
| ![Librarian](screenshots/13-librarian-dashboard.png) | ![Requests](screenshots/15-manage-requests.png) |
| **Notification** | **Mobile** |
| ![Notification](screenshots/19-queue-notification.png) | ![Mobile](screenshots/mobile-dashboard.png) |

All 18 pages and tablet/mobile views are in `screenshots/`.

## Known limitations
- The MongoDB tests have not yet been run against a real server (see testing notes).
- Without a replica set there are no multi-step transactions (see mapping notes).
- Pictures are kept in MongoDB: simple and deployable, but not suited to very large numbers of users.
- No password reset, email messages, fines, account administration screen or e-mail verification.
- Librarian lists show at most 100 requests.

## Attribution
Libraries: React, React Router, Vite, Express, Mongoose, bcryptjs, jsonwebtoken, cookie-parser, cors, helmet, multer, dotenv, Vitest, Supertest, mongodb-memory-server. Icons and covers are hand-made with SVG and CSS. Book titles and authors are sample data.


## Team Contribution and Work Distribution
The project was developed through an equal division of responsibilities between two team members. Each member contributed approximately 50% of the overall development work, covering both frontend and backend implementation.

### Muhammad Abdullah Nadeem | CMS ID: 504853 | Github: [Man2006-tech](https://github.com/Man2006-tech) | CMS ID: 504853 | Github: <Man2006-tech>
**Frontend Responsibilities:**
- Login and registration pages.
- Student dashboard.
- Book catalogue and search interface.
- Book details and availability display.
- Book request and hold queue interface.
- Responsive CSS and React components.
- Frontend state management.

**Backend Responsibilities:**
- Authentication and registration APIs.
- Login and password hashing.
- User profile APIs.
- User-related MongoDB models.
- Authentication middleware.

### Muhammad Abdullah Khalid | CMS ID: 509741 | Github: [abdullahkhalid1a2b3c-wq](https://github.com/abdullahkhalid1a2b3c-wq) | CMS ID: 509741 | Github: <abdullahkhalid1a2b3c-wq>
**Frontend Responsibilities:**
- Librarian dashboard.
- Book management interface.
- Add, edit and delete book forms.
- Request management interface.
- Request approval and rejection interface.
- Borrowing and renewal interface.
- Responsive CSS.

**Backend Responsibilities:**
- Book CRUD APIs.
- Book search and filtering APIs.
- Request and FIFO queue APIs.
- Borrowing and renewal APIs.
- MongoDB book and request models.
- Librarian authorization.
