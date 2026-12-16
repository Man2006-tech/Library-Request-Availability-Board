-- =====================================================================
-- Library Request & Availability Board  -  Assignment 2 schema (SQLite)
-- Tables: users, books, requests, loans, hold_queue, login_attempts
-- Foreign keys are enforced (PRAGMA foreign_keys = ON is set per connection).
-- Timestamps are stored as UTC ISO-8601 text, e.g. 2026-11-27T18:59:00Z.
-- =====================================================================

PRAGMA foreign_keys = ON;

-- ---------------------------------------------------------------------
-- users: students and librarians (passwords are stored hashed only)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    name          TEXT    NOT NULL CHECK (length(name) BETWEEN 3 AND 50),
    student_id    TEXT    UNIQUE COLLATE NOCASE,          -- NULL for librarians
    email         TEXT    NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT    NOT NULL,                       -- password_hash() output
    role          TEXT    NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'librarian')),
    created_at    TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    updated_at    TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- ---------------------------------------------------------------------
-- books: the catalogue. status is kept in step with loans/requests by the
-- PHP service layer inside transactions.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS books (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    code       TEXT    NOT NULL UNIQUE,                   -- public id shown in the UI: B101, B102 ...
    title      TEXT    NOT NULL CHECK (length(title)  BETWEEN 2 AND 80),
    author     TEXT    NOT NULL CHECK (length(author) BETWEEN 2 AND 60),
    category   TEXT    NOT NULL,
    status     TEXT    NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'borrowed', 'reserved')),
    created_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    updated_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
-- the same title by the same author may only be catalogued once
CREATE UNIQUE INDEX IF NOT EXISTS uq_books_title_author ON books (lower(title), lower(author));
CREATE INDEX IF NOT EXISTS idx_books_status   ON books (status);
CREATE INDEX IF NOT EXISTS idx_books_category ON books (category);

-- ---------------------------------------------------------------------
-- requests: a student's request for a book, processed by a librarian
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS requests (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    book_id       INTEGER NOT NULL REFERENCES books (id) ON DELETE CASCADE,
    user_id       INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    status        TEXT    NOT NULL DEFAULT 'pending'
                          CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
    pickup_date   TEXT    CHECK (pickup_date IS NULL
                                 OR pickup_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    note          TEXT    NOT NULL DEFAULT '' CHECK (length(note) <= 140),
    reject_reason TEXT    NOT NULL DEFAULT '' CHECK (length(reject_reason) <= 140),
    created_at    TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    resolved_at   TEXT,
    resolved_by   INTEGER REFERENCES users (id) ON DELETE SET NULL
);
-- a book can have at most one pending request at a time
CREATE UNIQUE INDEX IF NOT EXISTS uq_requests_one_pending_per_book ON requests (book_id) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_requests_user   ON requests (user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_requests_status ON requests (status, created_at);

-- ---------------------------------------------------------------------
-- loans: a borrowed book. returned_at IS NULL means the loan is active.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS loans (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    book_id     INTEGER NOT NULL REFERENCES books (id) ON DELETE CASCADE,
    user_id     INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    request_id  INTEGER REFERENCES requests (id) ON DELETE SET NULL,
    borrowed_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    due_at      TEXT    NOT NULL,
    returned_at TEXT,
    renewals    INTEGER NOT NULL DEFAULT 0 CHECK (renewals >= 0)
);
-- a book can only be on loan to one student at a time
CREATE UNIQUE INDEX IF NOT EXISTS uq_loans_one_active_per_book ON loans (book_id) WHERE returned_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_loans_user ON loans (user_id, returned_at);

-- ---------------------------------------------------------------------
-- hold_queue: first-in, first-out waiting list (lowest id = front of queue)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS hold_queue (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    book_id   INTEGER NOT NULL REFERENCES books (id) ON DELETE CASCADE,
    user_id   INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    joined_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    UNIQUE (book_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_hold_queue_book ON hold_queue (book_id, id);

-- ---------------------------------------------------------------------
-- login_attempts: failed sign-ins, used to throttle password guessing
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS login_attempts (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    email        TEXT NOT NULL COLLATE NOCASE,
    ip           TEXT NOT NULL,
    attempted_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_login_attempts ON login_attempts (email, ip, attempted_at);
