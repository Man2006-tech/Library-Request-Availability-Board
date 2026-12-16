# SQLite (Assignment 2) to MongoDB (Assignment 3)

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

## Design decisions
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
