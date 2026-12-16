# Inspection report and plan

## What was inspected
The GitHub repository `Man2006-tech/Library-Request-Availability-Board`, branch `main` (3 commits, no other branches or tags).

**Assignment 1 source is not preserved separately.** The first commit already contains the Assignment 2 code. `index.html` and the first part of `css/styles.css` come from Assignment 1, but the original Assignment 1 `js/app.js` is not in the repository. It could not be inspected.

## Existing features (Assignment 2)
- Catalogue search (title, author, category, ID) with category and availability filters.
- Request an available book; FIFO hold queue with position; cancel a pending request.
- Loans with due dates, renewals (+7 days, max 2, not if overdue or queued), returns.
- Librarian: approve / reject with reason, active loans, returns, hold queues, book create/edit/delete.
- Student sign-up and sign-in, three-field student details, dashboard counts, live request log, demo reset.

## Workflows
- **Student:** sign in → search → request or queue → librarian approves → loan → renew / return.
- **Librarian:** sign in → approve or reject pending requests → process returns → manage queues and books.

## Database (SQLite)
`users`, `books`, `requests`, `loans`, `hold_queue`, `login_attempts`, with foreign keys, CHECK constraints and partial unique indexes (one pending request and one active loan per book).

## API
`api/auth.php`, `signup.php`, `profile.php`, `books.php`, `requests.php`, `loans.php`, `queue.php`, `librarian.php`, `dashboard.php`.

## Protections and tests
PHP sessions (HttpOnly, SameSite), CSRF token, prepared statements, server validation, ownership checks, sign-in throttling, `textContent` rendering. `tests/api-tests.php` plus `tests/test-cases.md`.

## Problems found
- README says 28 automated tests in places; `tests/test-cases.md` says 34.
- The README's "Limitations" says there is no self-registration, but `api/signup.php` provides it.
- The pick-up date is required in the HTML form but optional on the server.
- A2 screenshots still show the Assignment 1 "stored in this browser only" banner.
- Single copy per title; no notifications; no real profile.

## Carried forward
All features above and all library rules. Changed: the role dropdown is replaced by normal sign-in; the demo reset button is replaced by `npm run seed`; demo passwords are no longer published.

## Added
Full student profile with picture, queue and request notifications, several copies per title, sorting and pagination, separate student and librarian dashboards.

## Plan and structure
1. Mongoose models → 2. business rules → 3. routes and security → 4. tests → 5. React pages → 6. documentation.
Collections, API and component structure are described in the [README](../README.md).
