# Librarian Enhancement Modules

Standalone modules extending the Assignment 3 librarian workflows without altering existing routes or root documentation.

## Files

- `finePolicy.mjs` — Configurable loan/renewal/fine policy (`14` days, `+7` days, max `2` renewals, `PKR 50/day`), overdue fine calculation, librarian override with mandatory reason, unpaid-fine request check, and `formatFineAmount`.
- `queueExpiry.mjs` — FIFO queue ordering, dynamic position lookup, `48`-hour pickup deadline calculation, `getRemainingPickupHours`, and automatic next-in-queue promotion planning.
- `auditCsv.mjs` — Immutable librarian audit entries (`AUDIT_ACTIONS`), entry filtering, formula-safe RFC-4180 CSV builder, and UTF-8 Excel BOM helper (`withExcelBom`).
- `enhancements.test.mjs` — Dependency-free unit tests using Node's built-in `node:test` runner.
- `../../client/src/components/LibrarianPolicyPanel.jsx` — React panel for policy editing, audited override renewals, and CSV export requests.

## Run Tests

```bash
node --test server/enhancements/enhancements.test.mjs