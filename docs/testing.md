# Testing

## Run
```powershell
cd server
npm test               # all tests
npm run test:security  # only the tests that need no database
```
By default the tests download a temporary MongoDB on the first run (a few hundred MB, internet needed). To use your own local server instead:
```powershell
$env:MONGODB_TEST_URI="mongodb://127.0.0.1:27017/library_board_test"
npm test
```
The database name must contain `test`; all its data is deleted.

## Cases (`tests/api.test.js`)
| # | Case | Type |
|---|---|---|
| 1–3 | Registration, duplicate email, sign-in | normal / invalid |
| 4 | Wrong password, then throttling (429) | unauthorized |
| 5 | Own profile | normal |
| 6–7 | Cannot edit another student or change role | unauthorized |
| 8 | Librarian adds, edits, deletes a book | normal |
| 9 | Student cannot manage books (403) | unauthorized |
| 10 | Request an available book | normal |
| 11 | Another student's request or loan (403) | unauthorized |
| 12 | Approve and reject | normal |
| 13–14 | Invalid ID, missing fields | invalid |
| 15–17 | Return, FIFO order, notification to the correct student | normal |
| 18 | Search and filters | normal |

Also covered: no public librarian registration, sign-out cancels the token, image checks, private fields hidden from librarians, last copy given to only one student, limit of 3, renewals.

`tests/security.test.js` covers requests without a session, forged tokens, CSRF, bad JSON, validation and renewal rules.

## Results so far (13 December 2026)
| What | Result |
|---|---|
| `security.test.js` | **17 / 17 passed** |
| `api.test.js` with a real MongoDB | **Not run yet.** No MongoDB server was available where the code was written. |
| `api.test.js` with a temporary in-memory stand-in for the database | 31 / 31 passed. This checks the application logic, **not** MongoDB indexes, queries or transactions. |

**Before submitting, run `npm test` and replace this table with your own output.**
