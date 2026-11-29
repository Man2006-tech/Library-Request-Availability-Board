# Test cases - Assignment 2 (PHP + Fetch)

Idea #14 - Library Request & Availability Board.
The assignment asks for **at least four** cases covering invalid/missing input, a successful update and an unauthorized/invalid operation. This project has 34 automated API cases plus manual browser checks.

## How to run the automated tests

```bash
php -S localhost:8000 router.php        # terminal 1: start the app
php tests/api-tests.php                 # terminal 2: run the tests (uses http://localhost:8000)
```

The script signs in as the demo librarian, **resets the demo data** so every run starts from the same state, and finishes with `34 passed, 0 failed`. It needs `allow_demo_reset` to stay `true` in `config/app.php`.

## A. Invalid or missing input (server-side validation)

| ID | Test | Expected | Result |
|---|---|---|---|
| TC-01 | Sign in with empty email and password | 422, errors for `email` and `password` | PASS |
| TC-02 | Add a book with title `A`, empty author, category `Nonsense` | 422, three field errors | PASS |
| TC-03 | Search text containing `<script>` | 422, error on `q` | PASS |
| TC-04 | Save profile with student ID `bad id` and email `not-an-email` | 422, errors on `studentId` and `email` | PASS |
| TC-23 | Reject a request with the reason `no` (too short) | 422 | PASS |

## B. Successful updates

| ID | Test | Expected | Result |
|---|---|---|---|
| TC-05 | Student updates own name | 200, new name returned and saved | PASS |
| TC-06 | Librarian edits a book's author | 200, author changed | PASS |
| TC-07 | Student renews an eligible loan (B104) | 200, due date moves +7 days, renewals = 1 | PASS |
| TC-24 | Librarian approves a pending request | 200, loan created with a due date | PASS |

## C. Unauthorized or invalid operations

| ID | Test | Expected | Result |
|---|---|---|---|
| TC-08 | Call the API with no session | 401 | PASS |
| TC-09 | Student calls the librarian endpoint | 403 | PASS |
| TC-10 | Student tries to create a book | 403 | PASS |
| TC-11 | POST without the CSRF token | 403 `csrf_invalid` | PASS |
| TC-12 | Renew an overdue book (B107) | 409 | PASS |
| TC-13 | Student cancels another student's request | 403 (ownership) | PASS |
| TC-14 | Student returns another student's loan | 403 | PASS |
| TC-15 | Request a book that is not available | 409 | PASS |
| TC-16 | Delete a book that is on loan | 409 | PASS |
| TC-18 | Sign in with a wrong password | 401, generic message (does not reveal whether the email exists) | PASS |
| TC-19 | Use an unsupported HTTP method (PATCH) | 405 | PASS |
| TC-21 | Join the same hold queue twice | 409 | PASS |
| TC-25 | Approve an already-processed request | 409 | PASS |

## D. Workflow (queue and librarian processing)

| ID | Test | Expected | Result |
|---|---|---|---|
| TC-20 | Join the queue of a borrowed book | 201, position #2 (Bilal is already #1) | PASS |
| TC-22 | Borrower returns the book | The **first** queued student (Bilal) automatically gets a pending request (FIFO) | PASS |

## E. Security of output and files

| ID | Test | Expected | Result |
|---|---|---|---|
| TC-17 | Search for `x' OR 1=1 --` (SQL injection attempt) | 200 with no results; prepared statements treat it as plain text | PASS |
| TC-26 | Create a book titled `<img src=x onerror=alert(1)>` | Stored as text; the JSON escapes the `<` character, and the page shows it as text | PASS |
| TC-27 | Request `/<script>alert(1)</script>` | 404 page shows the path encoded with `htmlspecialchars()` | PASS |
| TC-28 | Download `/database/library.sqlite` | 403 | PASS |

## F. Student sign-up

| ID | Test | Expected | Result |
|---|---|---|---|
| TC-29 | Sign up with invalid fields and mismatched passwords | 422, five field errors | PASS |
| TC-30 | Sign up with an existing email | 409, error on `email` | PASS |
| TC-31 | Sign up with an existing student ID | 409, error on `studentId` | PASS |
| TC-32 | Sign up without a CSRF token | 403 `csrf_invalid` | PASS |
| TC-33 | Sign up passing `role: "librarian"` | 201, role forced to `student`, `librarian.php` returns 403 | PASS |
| TC-34 | Newly signed-up student requests a book and signs back in | 201 on request, 200 on sign-in | PASS |

## Manual browser checks

| ID | Steps | Expected |
|---|---|---|
| M-01 | Open the app, do not sign in | A sign-in dialog opens and cannot be dismissed with Escape |
| M-02 | Sign in with a wrong password | Error message in the dialog; the password field is cleared |
| M-03 | Sign in as the demo student, open **Browse Books** | Loading text, then 10 book cards; the search box filters them without a page reload |
| M-04 | Search for a nonsense word | The "No books match your search" empty state |
| M-05 | Click **Request this book** on *Clean Code* | Button shows "Working...", a success message appears, the card changes to "Reserved for you" |
| M-06 | Submit the request form with no book chosen | Browser validation message; nothing is sent |
| M-07 | Change the **Role** dropdown to Librarian | A sign-in dialog asks for a librarian account; Cancel keeps the student session |
| M-08 | As a student, type `#librarian` in the address bar | Redirected to Home with a message (and the server would return 403 anyway) |
| M-09 | As librarian, add a book titled `<b>Bold</b>` | It appears as the literal text `<b>Bold</b>`, not bold |
| M-10 | Stop the PHP server, then click **Try again** or search | A clear "Cannot reach the server" message, no frozen page |
| M-11 | Click **Sign out** | Returns to the sign-in dialog; the Back button does not show private data |
| M-12 | Resize to about 390px, 820px and 1280px | Layout adapts (unchanged from Assignment 1) |
