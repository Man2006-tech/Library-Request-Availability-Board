# REST API

Base URL: `http://localhost:5000`. Success: `{ "data": ... }`. Error: `{ "error": { "code", "message", "fields?" } }`.
Authentication is an HttpOnly cookie. Every POST, PUT, PATCH and DELETE must send `X-Requested-With: XMLHttpRequest`, otherwise 403. Any endpoint can return 500 (no internal details).

| Method | URL | Purpose | Access | Body / query | Success | Errors |
|---|---|---|---|---|---|---|
| GET | `/api/health` | Server check | none | – | 200 `{status}` | – |
| GET | `/api/meta` | Categories and library rules | none | – | 200 | – |
| GET | `/api/stats` | Public catalogue totals | none | – | 200 | – |
| POST | `/api/auth/register` | Create a student account | none | `name, studentId, email, password, confirmPassword` | 201 `{user}` + cookie | 409, 422 |
| POST | `/api/auth/login` | Sign in | none | `email, password` | 200 `{user}` + cookie | 401, 422, 429 |
| POST | `/api/auth/logout` | End session | any user | – | 200 | 401 |
| GET | `/api/auth/me` | Current user | any user | – | 200 `{user}` | 401 |
| GET | `/api/profile/me` | Own profile and completion | any user | – | 200 | 401 |
| PUT | `/api/profile/me` | Update own profile | student | `name, studentId, email, currentPassword?, profile{}, academic{}` | 200 | 401, 403, 409, 422 |
| GET | `/api/profile/me/photo` | Own picture | any user | – | 200 image | 401, 404 |
| POST | `/api/profile/me/photo` | Upload picture | student | multipart field `photo` (JPG/PNG/WEBP, ≤2 MB) | 201 | 401, 403, 422 |
| DELETE | `/api/profile/me/photo` | Remove picture | student | – | 200 | 401, 403 |
| GET | `/api/books` | Search catalogue | any user | query `q, category, status, sort, page, limit` | 200 `{books,total,page,pages}` | 401, 422 |
| GET | `/api/books/:id` | One book | any user | – | 200 `{book}` | 400, 401, 404 |
| POST | `/api/books` | Add book | librarian | `title, author, category, totalCopies, coverUrl?` | 201 | 401, 403, 409, 422 |
| PUT | `/api/books/:id` | Edit book | librarian | as above | 200 | 400, 403, 404, 409, 422 |
| DELETE | `/api/books/:id` | Delete book | librarian | – | 200 | 400, 403, 404, 409 |
| GET | `/api/requests/my` | Own requests | student | – | 200 `{requests}` | 401, 403 |
| POST | `/api/requests` | Request a book | student | `bookId, pickupDate?, note?` | 201 | 404, 409, 422 |
| GET | `/api/requests/:id` | One request | owner or librarian | – | 200 | 400, 403, 404 |
| PATCH | `/api/requests/:id/cancel` | Cancel pending request | owner | – | 200 | 403, 404, 409 |
| GET | `/api/loans/my` | Active and past loans | student | – | 200 `{loans}` | 401, 403 |
| POST | `/api/loans/:id/renew` | Renew +7 days | owner | – | 200 | 403, 404, 409 |
| POST | `/api/loans/:id/return` | Return own book | owner | – | 200 | 403, 404, 409 |
| GET | `/api/queues/my` | Own queue positions | student | – | 200 `{queues}` | 401, 403 |
| POST | `/api/queues` | Join hold queue | student | `bookId` | 201 `{position}` | 404, 409 |
| DELETE | `/api/queues/:id` | Leave queue / remove entry | owner or librarian | – | 200 | 403, 404 |
| GET | `/api/notifications` | Own notifications | any user | – | 200 `{notifications,unread}` | 401 |
| PATCH | `/api/notifications/:id/read` | Mark one read | owner | – | 200 | 400, 404 |
| PATCH | `/api/notifications/read-all` | Mark all read | any user | – | 200 | 401 |
| GET | `/api/dashboard/student` | Student summary | student | – | 200 | 401, 403 |
| GET | `/api/dashboard/librarian` | Librarian summary | librarian | – | 200 | 401, 403 |
| GET | `/api/librarian/requests` | Requests | librarian | query `status=pending\|processed\|all` | 200 | 400, 403 |
| PATCH | `/api/librarian/requests/:id/approve` | Approve and issue | librarian | – | 200 `{request,dueAt}` | 403, 404, 409 |
| PATCH | `/api/librarian/requests/:id/reject` | Reject | librarian | `reason` (5–140) | 200 | 403, 404, 409, 422 |
| GET | `/api/librarian/loans` | Active loans | librarian | – | 200 | 403 |
| PATCH | `/api/librarian/loans/:id/return` | Process return | librarian | – | 200 `{loan,queueServed}` | 403, 404, 409 |
| GET | `/api/librarian/queues` | All hold queues | librarian | – | 200 | 403 |
| GET | `/api/librarian/students/:id` | Limited student details | librarian | – | 200 | 403, 404 |

Example:

```json
POST /api/auth/login
{ "email": "demo.student@example.edu", "password": "<your SEED_PASSWORD>" }

200 { "data": { "user": { "name": "Demo Student", "role": "student", "...": "..." } } }
401 { "error": { "code": "invalid_credentials", "message": "Incorrect email or password." } }
```
