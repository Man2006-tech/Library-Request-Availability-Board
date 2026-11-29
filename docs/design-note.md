# Design Note - Library Request & Availability Board

**Assignment 1 - Client-side web application** | Assigned idea **#14** | Weeks 1-5 (HTML, CSS, JavaScript, DOM)

## 1. User and problem

| | |
|---|---|
| **Primary user** | A university **student** who wants a book and needs to know whether it is free, when it comes back, and how many people are already waiting. |
| **Secondary user** | A **librarian** who approves/rejects pending requests and maintains catalogue records. |
| **Problem** | Students do not know if a book is available, when it will be returned or how long the queue is, so they make wasted trips or request blindly. |
| **Solution** | A single-page portal that shows live availability, due dates and queue positions, and lets students request, queue and renew while librarians process requests. |

**Core workflow:** search -> see status -> request (available) *or* join hold queue (unavailable) -> librarian approves/rejects -> due date appears -> renew or return -> next student in queue is served.

**Assigned rule:** *Add catalog search, hold queue, due dates, renewals and librarian processing. Avoid claiming real library integration.* The app shows a "demonstration prototype" banner and uses only invented sample data.

## 2. Web Development Life Cycle (WDLC)

| Stage | What was done |
|---|---|
| **1. Planning** | Chose the user, problem, six features and the 12-item minimum checklist; defined user roles and the request/queue rules. |
| **2. Analysis & design** | Listed requirements, designed the data model (Book, User, Request), drew the wireframe (`docs/wireframe.svg`), picked a navy/gold "university library" visual style. |
| **3. Development** | HTML structure and forms -> CSS layout and responsive rules -> JavaScript logic (search, queue, renewals, librarian CRUD) built in that order. |
| **4. Testing** | Tested every feature, invalid/empty input, role restrictions, and mobile/tablet/desktop widths (see README checklist). |
| **5. Deployment & maintenance** | Source on GitHub; can be hosted on GitHub Pages. Later assignments add a server and database. |

## 3. Browser client vs. server

| Runs in the **browser** (this assignment) | Would run on a **server** (later) |
|---|---|
| HTML structure, CSS layout, responsive behaviour | Authentication (who is this user?) |
| Search filtering, queue (FIFO) and renewal logic | **Authorization** enforced for every request |
| Form validation and error messages | Database storing books, users, requests, loans |
| Sample data in a JS array (+ `localStorage`) | Business rules that cannot be bypassed |
| Simulated HTTP calls with Promises + `setTimeout` | Real library-system integration (**not claimed**) |

**HTTP explanation.** Each user action calls `callApi(method, path, handler)`, which waits 450 ms (simulated latency) and logs a request such as `GET /api/books?q=clean`, `POST /api/requests`, `PATCH /api/requests/R003`, with a status code (200, 201, 403, 409, 422...). A real version would replace the body of `callApi` with `fetch()`; the paths, methods and status codes were chosen to match a REST-style API. The live log on the Home page shows this.

| Action | Simulated request | Typical status |
|---|---|---|
| Search | `GET /api/books?q=&category=&status=` | 200 |
| Request book | `POST /api/requests` | 201 / 409 / 422 |
| Join / leave queue | `POST` / `DELETE /api/books/:id/queue` | 201 / 200 / 409 |
| Renew | `POST /api/loans/:id/renew` | 201 / 409 |
| Approve / reject | `PATCH /api/requests/:id` | 200 / 422 / 403 |
| Add / edit / delete book | `POST` / `PUT` / `DELETE /api/books` | 201 / 200 / 409 |

## 4. Data model

```js
Book    { id, title, author, category, status: 'available'|'borrowed'|'reserved',
          borrowedBy, reservedFor, dueDate, renewals, queue: [userId, ...] }
User    { id, name, studentId, email, role: 'student'|'librarian' }
Request { id, bookId, userId, status: 'pending'|'approved'|'rejected'|'cancelled',
          createdAt, resolvedAt, pickup, note, reason }
```

## 5. Key rules

- **Request:** only an *available* book can be requested; it becomes *reserved* for that student until a librarian decides.
- **Queue (FIFO):** `queue.push(userId)` to join, `queue.shift()` to serve the first student. When a book is returned or a request is rejected/cancelled, the first queued student automatically gets a pending request.
- **Due date:** approval sets `today + 14 days`. Displayed with a relative label ("3 days left", "2 days overdue").
- **Renewal:** +7 days, max 2 renewals; blocked if overdue or if anyone is waiting.
- **Limits:** max 3 active loans + pending requests per student.
- **Authorization (simulated):** the Role switch hides/shows UI and each API handler checks `requireRole()`, returning 403 if the role is wrong. **This is not real security** - a user can change JavaScript in the browser. Real authorization must be enforced on the server.
- **Privacy:** other students in a queue are shown anonymously.

## 6. Layout and responsive design

Single-page app with sections: Navbar, Dashboard, Book Catalogue, Hold Queue, My Borrowed Books, Librarian Panel.

| Breakpoint | Layout |
|---|---|
| **< 768px (mobile)** | Hamburger menu; one-column cards; tables turn into stacked "cards"; filters stacked. |
| **>= 768px (tablet)** | Horizontal nav; 2-column card grid; 3-column stats; side-by-side forms. |
| **>= 1024px (desktop)** | 3-column card grid; 6 stat tiles in one row; 4-step "How it works" row. |

CSS techniques: CSS variables, box-sizing/box model, Flexbox (header, actions, badges), Grid (cards, stats, forms), media queries (`min-width: 768px`, `1024px`, plus `max-width: 767px` and `480px` refinements).

## 7. Accessibility

Semantic landmarks (`header`, `nav`, `main`, `section`, `footer`), one `h1` per view, skip link, labelled form controls with `aria-describedby` hints/errors, correct input types (`search`, `date`, `email`), `aria-live` regions for results and toasts, `aria-current` on the active nav link, `aria-expanded` on the menu button, visible focus outlines, 44px touch targets, text labels on every status badge (colour is never the only cue), and a `prefers-reduced-motion` rule.

## 8. Sources, attribution and AI disclosure

- No frameworks, libraries, CSS frameworks, templates, fonts or images were used. Icons are hand-written inline SVG. Fonts are system fonts.
- Book titles and authors are real, well-known textbooks used only as sample records; no real library data or availability is claimed.
- **AI assistance:** *Claude (Anthropic) was used to help generate and review the code and documentation for this project.* The author reviewed, tested and is responsible for the submission and can explain and modify every part. (Edit this paragraph so it matches exactly how you used AI, as your course requires.)

---

# Assignment 2 - PHP and Fetch application (added)

The sections above describe Assignment 1 and are kept as they were. Assignment 2 extends the **same user, problem and visual design** with a server and a database.

## A2.1 What changed and what stayed

| Stayed the same | Changed in Assignment 2 |
|---|---|
| User and problem (students and librarians, availability, queue, due dates) | Records live in a **SQLite database**, not in a JavaScript array or `localStorage` |
| `index.html` (not edited), CSS design, navigation, forms, wording | Business rules (queue, renewals, approvals) moved from `js/app.js` into **PHP** |
| Search, request, queue, renew, approve/reject, book CRUD features | The simulated `Promise` + `setTimeout` calls were replaced by real `fetch()` calls to **JSON endpoints** |
| Six or more sample records (now ten) | Real **sign-in** (sessions, `password_hash`), server-side roles, **CSRF** protection and server-side validation |

## A2.2 WDLC for this stage

| Stage | Assignment 2 work |
|---|---|
| Planning | Listed what must move to the server: persistence, authentication, authorization, validation. Kept the Assignment 1 UI. |
| Analysis and design | Designed the relational schema and the JSON API (below). |
| Development | Database -> PHP services and endpoints -> Fetch integration in `js/app.js`. |
| Testing | 28 automated API tests (`tests/api-tests.php`) and manual browser checks (`tests/test-cases.md`). |
| Deployment | Runs with PHP's built-in server (`php -S localhost:8000 router.php`) or Apache with PHP. |

## A2.3 Browser client vs. server (updated)

| Runs in the **browser** | Runs on the **PHP server** |
|---|---|
| Rendering, layout, responsive CSS | Sign-in, session, role checks (student / librarian) |
| Quick form feedback (HTML validation) | **All validation** (browser validation alone is not trusted) |
| Calling the API with `fetch()` and showing loading / success / empty / error states | Queue order (FIFO), renewal rules, approve/reject, availability |
| Remembering one non-sensitive preference (last filter) in `localStorage` | PDO queries with prepared statements, transactions, CSRF check |

## A2.4 Database design

```mermaid
erDiagram
    users ||--o{ requests : makes
    users ||--o{ loans : borrows
    users ||--o{ hold_queue : waits_in
    books ||--o{ requests : receives
    books ||--o{ loans : lent_as
    books ||--o{ hold_queue : has
    requests ||--o| loans : becomes

    users { int id PK
            text name
            text student_id UK
            text email UK
            text password_hash
            text role }
    books { int id PK
            text code UK
            text title
            text author
            text category
            text status }
    requests { int id PK
               int book_id FK
               int user_id FK
               text status
               text pickup_date
               text note
               text reject_reason
               text created_at
               text resolved_at
               int resolved_by FK }
    loans { int id PK
            int book_id FK
            int user_id FK
            int request_id FK
            text borrowed_at
            text due_at
            text returned_at
            int renewals }
    hold_queue { int id PK
                 int book_id FK
                 int user_id FK
                 text joined_at }
```

Integrity rules enforced **by the database**: foreign keys, `CHECK` constraints on roles and statuses, unique email and student ID, one active loan per book (partial unique index), one pending request per book (partial unique index), one queue entry per student per book. Queue position = order of `hold_queue.id` (first in, first out). A sixth table, `login_attempts`, throttles password guessing. Full SQL: `database/schema.sql`; sample data: `database/seed.sql`.

## A2.5 JSON API

All responses are JSON: success `{ "data": ... }`, failure `{ "error": { "code", "message", "fields" } }`. State-changing requests send the `X-CSRF-Token` header.

| Endpoint | Methods | Who | Purpose |
|---|---|---|---|
| `api/auth.php` | GET, POST, DELETE | anyone | Session info and CSRF token / sign in / sign out |
| `api/dashboard.php` | GET | signed in | Dashboard counts |
| `api/books.php` | GET | signed in | Search (`q`, `category`, `status`) |
| `api/books.php` | POST, PUT, DELETE | librarian | Create / update / delete a book |
| `api/requests.php` | GET | signed in | Students: own requests. Librarians: all |
| `api/requests.php` | POST, DELETE | student | Request an available book / cancel own pending request |
| `api/queue.php` | GET | signed in | Hold queues (other students anonymous) |
| `api/queue.php` | POST, DELETE | student | Join / leave a queue |
| `api/queue.php` | DELETE (with `userId`) | librarian | Remove a student from a queue |
| `api/loans.php` | GET | signed in | Active loans and due dates (students: own only) |
| `api/loans.php` | POST | student / librarian | Renew (student, own loan) or return |
| `api/librarian.php` | POST | librarian | Approve, reject, reset demo data |
| `api/profile.php` | PUT | student | Update own details |

Status codes used: 200, 201, 400 (bad parameter / JSON), 401 (not signed in), 403 (wrong role, not your record, bad CSRF), 404, 405, 409 (conflict, e.g. book no longer available), 413, 422 (validation), 429 (too many sign-in attempts), 500.

## A2.6 Security measures

| Risk | Protection |
|---|---|
| SQL injection | PDO **prepared statements** for every query that contains user input; LIKE wildcards escaped |
| Cross-site scripting | The browser builds the page with `textContent` (never `innerHTML`); JSON is encoded with `JSON_HEX_*` flags; PHP-written HTML uses `htmlspecialchars()` (helper `e()`) |
| Forged requests (CSRF) | Per-session random token, checked with `hash_equals()` on every POST / PUT / DELETE; cookies are `HttpOnly` and `SameSite=Lax` |
| Broken access control | Role and ownership checked **on the server** for every action; the browser role dropdown only starts a new sign-in. Students only see their own loans and requests |
| Password storage | `password_hash()` / `password_verify()`; no plain-text passwords; same error for unknown email or wrong password; attempt throttling |
| Session fixation | `session_regenerate_id(true)` after sign-in; idle timeout; session destroyed on sign-out |
| Private files | `router.php` (built-in server) and `.htaccess` (Apache) block `config/`, `includes/`, `database/`, `tests/` |
| Browser storage | Only the last-used filter (non-sensitive) is stored; no records, tokens or personal data |

## A2.7 Fetch and interface states

`js/app.js` has one `request()` function built on `fetch()` and `async/await`. Every list shows **loading** (spinner text), **empty** (friendly message), **error** (message with a "Try again" button) and **success** (toast message) states. Server validation errors (422) appear next to the matching form field. If the CSRF token has expired the client fetches a new one and retries once; if the session has ended (401) the sign-in dialog opens again.

## A2.8 AI disclosure and attribution (Assignment 2)

Claude (Anthropic) assisted with the PHP backend, database design and Fetch integration. The author reviewed, ran and tested the work and can explain every part. No frameworks, template, library or third-party code was used; PHP uses only its standard library (PDO, sessions). Demo accounts are invented and contain no real personal data.
