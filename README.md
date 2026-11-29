# Library Request & Availability Board

> **Assignment 2 (PHP + Fetch + database)** is documented in the section [Assignment 2 - PHP and Fetch application](#assignment-2---php-and-fetch-application) at the end of this file. Everything below that section describes Assignment 1 and is kept as submitted.

**Assignment 1 - Client-side web application** (CLO 1, 2, 4)
**Assigned idea:** #14 - Library Request and Availability Board
**Assigned rule:** Add catalog search, hold queue, due dates, renewals and librarian processing. *Avoid claiming real library integration.*
**Concepts:** Search APIs, queue logic, CRUD, authorization, data modeling, HTTP and asynchronous interfaces.

> **Demonstration prototype.** Not connected to any real library system. All books, users and requests are invented sample data stored in the browser only.

Built with **semantic HTML, CSS and vanilla JavaScript only** - no frameworks, libraries, CSS framework or template.

## What it does

Students can search the catalogue, see whether a book is **available, borrowed or reserved**, **request** available books, **join a FIFO hold queue** for unavailable ones (with queue position), see **due dates**, and **renew** eligible loans. A **librarian** can approve/reject pending requests (with a required reason when rejecting) and add, edit and delete catalogue records.

| Section | Contents |
|---|---|
| Navbar | Home, Browse Books, My Requests (student), Librarian (librarian) + role switch |
| Home / Dashboard | Totals, availability bar, pending requests, HTTP explanation and live request log |
| Browse Books | Search (title/author/category/ID), category + availability filters, book cards |
| My Requests | Request form, student details form, borrowed books + due dates, hold queues, request history |
| Librarian | Pending requests (approve/reject), processed list, add/edit/delete books |

## Setup / how to run

No install or build step is needed.

**Option 1:**
Live Application on Vercel: **https://library-request-availability-board.vercel.app/**

**Option 2:**
1. Download or clone the repository.
2. *(Optional)* GitHub Pages: repository **Settings -> Pages -> Deploy from branch -> main / root**.
**Option 3:**
1. **Create and fill the database** (one time):

   ```bash
   php database/setup.php
   ```

   This builds `database/library.sqlite` from `database/schema.sql` and `database/seed.sql`. Use `php database/setup.php --reset` to delete and rebuild it. (If you skip this step the database is also created automatically on the first request.)
2. **Start the PHP server** (keep this terminal open):

   ```bash
   php -S localhost:8000 router.php
   ```

3. **Open** <http://localhost:8000> in your browser and sign in.
4. **Stop the server** with `Ctrl + C` in the terminal.

Use the **Role** dropdown (top right) to switch between Student and Librarian. The footer button **Reset sample data** restores the original records.

## Try these workflows

1. **Search:** Browse Books -> type `tanenbaum`, or filter *Availability = Available*. Try a nonsense word to see the empty state.
2. **Request:** click **Request this book** on *Clean Code* -> it becomes *Reserved for you*.
3. **Queue:** click **Join hold queue** on *JavaScript Basics* -> you are position #2.
4. **Renew:** My Requests -> *Operating Systems* -> **Renew +7 days**. *Introduction to Algorithms* is overdue and cannot be renewed.
5. **Librarian:** switch Role to *Librarian* -> Librarian -> **Approve** or **Reject** (reason required).
6. **FIFO:** as Student, return a book that has a queue - the first student in the queue automatically gets a pending request.
7. **Validation:** submit the request form empty; enter `bad id` as Student ID; type `<` in the search box.

## Requirements checklist

- [x] Responsive navigation bar (hamburger on mobile)
- [x] Dashboard with book statistics
- [x] Ten sample books (6+ required) and sample users/requests
- [x] Search by title, author, category
- [x] Filter by availability and category
- [x] Request an available book
- [x] Join a waiting queue (FIFO) with position
- [x] Display due dates
- [x] Renew eligible books (date calculation)
- [x] Librarian approve/reject
- [x] Form validation and error messages
- [x] README, wireframe and design note (`docs/`)

## Project structure

```
index.html           Semantic page structure and forms
css/styles.css       Variables, Flexbox, Grid, 2+ media-query breakpoints
js/app.js            Data model, simulated server, queue logic, rendering, events
docs/design-note.md  User/problem, WDLC, client vs server, data model, rules
docs/wireframe.svg   Desktop and mobile wireframe
screenshots/         Desktop, tablet and mobile screenshots
```

## Screenshots

| Desktop | Tablet | Mobile |
|---|---|---|
| ![Desktop catalogue](screenshots/desktop-browse.png) | ![Tablet catalogue](screenshots/tablet-browse.png) | ![Mobile catalogue](screenshots/mobile-browse.png) |

More: `screenshots/desktop-home.png`, `screenshots/mobile-home.png`, `screenshots/desktop-requests.png`, `screenshots/mobile-requests.png`.

## JavaScript concepts demonstrated

| Feature | Concept |
|---|---|
| Search | `Array.filter`, `every/some`, `URLSearchParams`, debounce |
| Search API / async | `Promise` + `setTimeout` in `callApi()`, loading state, stale-response guard |
| Queue | FIFO with `push` / `shift` |
| Renewals | `Date` calculations, eligibility conditions |
| Librarian processing | CRUD on arrays of objects |
| Authorization | Role switch + `requireRole()` returning 403 (simulated only) |
| Dashboard / UI | DOM creation via `h()` helper (uses `textContent`, never `innerHTML`) |
| Persistence | `localStorage` with `try/catch` |

## Limitations (honest scope)

- No backend: data lives in the browser (`localStorage`), so it is per-device.
- Role switching is **not real security**; a server must enforce authorization in a later assignment.
- No real library integration is implied or claimed.

## AI Assistance and Attribution

AI tools (Claude by Anthropic) were used to assist with code generation, debugging. The project author reviewed the implementation, tested the application and prepared assignment documentation.

No third-party templates, frameworks, libraries, images, or fonts were used. All icons are created using hand-written inline SVG. Book titles and author names are used as sample catalogue data for demonstration purposes only.

## Testing Summary

The application was tested across its main features and different screen sizes to verify functionality, usability, and input handling.

**Functional testing included:**
- Book catalog search by title, author, category, and ID.
- Availability and category filtering.
- Empty search results and invalid input handling.
- Book request submission and hold queue joining/leaving.
- FIFO queue processing and automatic request promotion.
- Book renewal eligibility, due-date updates, and overdue restrictions.
- Librarian approval and rejection of requests.
- Adding, editing, and deleting catalogue records.
- Preventing deletion when a book has active dependencies.
- Role-based interface restrictions.
- Keyboard navigation and basic accessibility checks.

**Responsive testing:** The application was checked at approximately 390px (mobile), 820px (tablet), and 1280px (desktop) screen widths to verify that the layout adapts appropriately across devices.

**Testing environment:** Modern desktop and mobile browsers.


---

# Assignment 2 - PHP and Fetch application

**Assigned idea:** #14 - Library Request and Availability Board (same project as Assignment 1)
**Assigned rule:** Add catalog search, hold queue, due dates, renewals and librarian processing. *Avoid claiming real library integration.*
**Concepts added:** PHP, PDO and SQLite, JSON endpoints, Fetch with `async/await`, server-side validation, sessions and authorization, CSRF protection.
**CLO alignment:** CLO 1, 2, 3, 4

> **Still a demonstration prototype.** It is not connected to any real library system. All accounts, books and requests are invented sample data.

> **Note:** some Assignment 1 wording above (for example "stored in the browser only" or "simulated") describes Assignment 1. In Assignment 2 the records are stored in a database on the PHP server, and every action is a real HTTP request.

## What is new in Assignment 2

- **Database:** a SQLite database (`users`, `books`, `requests`, `loans`, `hold_queue`, plus `login_attempts`) is now the source of truth. The ten Assignment 1 books and the sample requests, loans and queues were migrated into `database/seed.sql`.
- **PHP backend:** organised PHP files with a PDO connection, prepared statements, transactions, reusable functions and proper HTTP status codes (200, 201, 400, 401, 403, 404, 405, 409, 422, 429, 500).
- **JSON API + Fetch:** `api/*.php` endpoints are called from `js/app.js` with `fetch()` and `async/await`, without page reloads. Loading, success, empty, validation-error and server-error states are shown.
- **Real sign-in:** PHP sessions, `password_hash()` / `password_verify()`. The Student/Librarian dropdown no longer grants any power; it starts a sign-in as the other role. Permissions are checked on the server.
- **Protections:** server-side validation, prepared statements, output encoding (`textContent`, `JSON_HEX_*`, `htmlspecialchars()`), CSRF tokens, `HttpOnly` / `SameSite` cookies, sign-in throttling, students can only reach their own requests and loans.
- **Librarian additions:** process returns (Active loans) and manage hold queues (remove a student), in addition to approve/reject and book CRUD.
- **Frontend preserved:** `index.html` is unchanged and the original CSS is untouched (Assignment 2 styles are appended at the end of `css/styles.css`). The sign-in dialog and the two extra librarian panels are created by `js/app.js`.
- **Browser storage:** only one non-sensitive preference is kept in `localStorage` (the last category/availability filter). Records, tokens and personal data are never stored in the browser.

## Requirements

- **PHP 8.1 or newer** (developed and tested on PHP 8.3; compatible with PHP 8.5) with the **`pdo_sqlite`**, `mbstring` and `session` extensions. These are enabled by default in most PHP installs (XAMPP, Laragon, Homebrew, apt).
- A modern browser. No Node.js, Composer or npm is needed.

Check PHP in the VS Code terminal (Terminal -> New Terminal):

```bash
php -v
php -m | grep -i sqlite        # Windows PowerShell: php -m | findstr /i sqlite   (should show pdo_sqlite)
```

If `php` is not recognised, install PHP (<https://www.php.net/downloads>, or XAMPP / Laragon on Windows, `brew install php` on macOS, `sudo apt install php-cli php-sqlite3 php-mbstring` on Ubuntu) and reopen the terminal. If `pdo_sqlite` is missing, open `php.ini` and remove the `;` before `extension=pdo_sqlite`.

## Setup and run (exact steps)

1. **Open the project folder** in VS Code (the folder that contains `index.html`, `api/` and `router.php`).
2. **Open a terminal** in VS Code: Terminal -> New Terminal.
3. **Create and fill the database** (one time):

   ```bash
   php database/setup.php
   ```

   This builds `database/library.sqlite` from `database/schema.sql` and `database/seed.sql`. Use `php database/setup.php --reset` to delete and rebuild it. (If you skip this step the database is also created automatically on the first request.)
4. **Start the PHP server** (keep this terminal open):

   ```bash
   php -S localhost:8000 router.php
   ```

5. **Open** <http://localhost:8000> in your browser and sign in.
6. **Stop the server** with `Ctrl + C` in the terminal.

> Open the app through the PHP server (step 4). Double-clicking `index.html`, `python -m http.server`, `npx serve` and the Vercel link from Assignment 1 cannot run PHP, so the app will show "The PHP API was not found" or "Cannot reach the server". Use another port if 8000 is busy, for example `php -S localhost:8080 router.php`.

## User Registration

New users can create their own accounts using the registration form and log in with their registered email address and password.

The application supports two roles:

Student: Can browse books, request books, join hold queues, and view personal requests and borrowing records.

Librarian: Can manage books, process requests, and manage library operations.

### Run on Apache / XAMPP instead (optional)

Copy the project folder into `htdocs`, make sure PHP has `pdo_sqlite` enabled and the `database/` folder is writable, then open `http://localhost/<folder>/`. The `.htaccess` files block direct access to `config/`, `includes/`, `database/` and `tests/`.

### Run the automated tests

With the server running, open a second terminal:

```bash
php tests/api-tests.php            # or: php tests/api-tests.php http://localhost:8080
```

Expected last line: `28 passed, 0 failed`. The script resets the demo data first. The written test cases are in `tests/test-cases.md`.

## Try these workflows (Assignment 2)

1. **Sign in** as the demo student. Open **Browse Books** and search `tanenbaum` (results come from `api/books.php`). Watch the **Live request log** on the Home page show the real requests.
2. **Request** *Clean Code*, then **Join hold queue** on *JavaScript Basics* (position #2).
3. **Renew** *Operating Systems* in **My Requests**. *Introduction to Algorithms* is overdue and is refused by the server.
4. Use the **Role** dropdown to sign in as the librarian (`staff@example.edu`). **Approve** a request (a loan with a due date is created) or **Reject** it (a reason is required).
5. In **Active loans**, click **Process return** on *JavaScript Basics*. The first student in its queue (Bilal) automatically gets a pending request (FIFO).
6. **Security checks:** as a student, open `http://localhost:8000/database/library.sqlite` (403); try `#librarian` in the address bar (redirected); add a book titled `<b>Bold</b>` as librarian (shown as plain text).

## Assignment 2 project structure

```
index.html              Unchanged from Assignment 1
css/styles.css          Assignment 1 styles + appended Assignment 2 styles (loading/error states, sign-in)
js/app.js               Fetch client, session handling, rendering and events (simulated server removed)
router.php              Router for "php -S": serves the app, blocks private folders, encodes error pages

api/
  auth.php              GET session + CSRF token, POST sign in, DELETE sign out
  books.php             GET search, POST/PUT/DELETE book CRUD (librarian)
  requests.php          GET/POST/DELETE book requests
  loans.php             GET loans and due dates, POST renew / return
  queue.php             GET queues, POST join, DELETE leave / remove
  librarian.php         POST approve / reject / reset demo data
  profile.php           PUT student details
  dashboard.php         GET dashboard counts

config/
  app.php               Library rules, categories, time zone, session settings
  database.php          SQLite file location

includes/
  bootstrap.php         Loaded by every endpoint: error handling, session, CSRF, auth
  database.php          PDO connection and query helpers, transactions
  http.php              JSON responses, error format, request body reader
  auth.php              Sessions, sign in (password_verify), roles
  csrf.php              CSRF token creation and checking
  validation.php        Server-side validation for every input
  library.php           Business rules: requests, FIFO queue, renewals, returns, CRUD
  functions.php         Helpers: config, e() = htmlspecialchars, dates

database/
  schema.sql            Tables, keys, constraints, indexes
  seed.sql              Migrated Assignment 1 sample data + demo accounts (hashed passwords)
  setup.php             Command-line script that creates / resets the database

tests/
  api-tests.php         28 automated API tests
  test-cases.md         Written test cases (automated + manual)

docs/design-note.md     Assignment 1 note + added Assignment 2 sections (ER diagram, API, security)
```

## Assignment 2 screenshots

| Sign-in | Student - My Requests | Librarian panel | Mobile |
|---|---|---|---|
| ![Sign-in dialog](screenshots/a2-login.png) | ![Student requests](screenshots/a2-student-requests.png) | ![Librarian panel](screenshots/a2-librarian-panel.png) | ![Mobile catalogue](screenshots/a2-mobile-browse.png) |

## Assignment 2 requirements checklist

- [x] PHP with PDO and SQLite; schema and seed scripts for the Assignment 1 records
- [x] Create, read, update and delete workflow (books, requests, loans, queue entries, profile)
- [x] Prepared statements for every query containing user input
- [x] JSON endpoints called with Fetch and `async/await`; loading, success, empty and error states; no unnecessary page reloads
- [x] Server-side validation (browser validation is only a convenience)
- [x] Output encoding (`textContent`, `JSON_HEX_*` flags, `htmlspecialchars()` for PHP-written HTML)
- [x] Session ownership and CSRF protection
- [x] At least four tests: invalid/missing input, a successful update, and unauthorized/invalid operations (28 automated cases)
- [x] Browser storage used only for a non-sensitive preference
- [x] README with setup steps, screenshots and the assigned idea/rule

## Assignment 2 testing summary

28 automated API tests (`tests/api-tests.php`) cover invalid or missing input (422), successful updates (200), unauthorized or invalid operations (401, 403, 405, 409), the FIFO queue promotion, SQL injection and HTML-injection attempts, and blocked access to the database file. The browser flows (sign in, search, request, queue, renew, role switch, librarian approve/reject/return, sign out) were also checked in a real browser, and the layout was re-checked at mobile, tablet and desktop widths. Manual checks are listed in `tests/test-cases.md`.

## Assignment 2 limitations (honest scope)

- **SQLite** is used for simplicity (one file, no database server). It is suited to a single-user demo or a small class, not to a busy production library. The same design would move to MySQL with small SQL changes.
- The sample accounts and their published passwords exist only for demonstration. A real deployment needs its own accounts, no demo reset (`allow_demo_reset => false` in `config/app.php`), HTTPS and a stronger sign-in throttle (the current one is per email and IP address).
- There is no self-registration, password reset, e-mail notification, fines or overdue reminders.
- The app must be served by PHP. The static Vercel link from Assignment 1 does not run Assignment 2; use the local run steps or a PHP host.
- No real library system is connected or implied.

## AI Assistance and Attribution (Assignment 2)

AI tools (Claude by Anthropic) were used to assist with the PHP backend, database design, Fetch integration and documentation for Assignment 2. The project author reviewed the implementation, ran the application and tests, and can explain and modify every part. No third-party frameworks, libraries, templates, images or fonts were added; PHP uses only its standard library. Demo accounts and records are invented and contain no private data or credentials.
