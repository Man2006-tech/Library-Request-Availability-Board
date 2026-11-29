<?php
declare(strict_types=1);

/**
 * Library domain logic (the rules that Assignment 1 kept in JavaScript).
 * All SQL uses prepared statements. Every change runs in a transaction.
 * Ownership and role checks happen here and in the API files, never in the browser.
 */

/* ================================================================== lookups */

function find_book(int $id): array
{
    $book = db_one('SELECT * FROM books WHERE id = :id', [':id' => $id]);
    return $book ?? api_error(404, 'not_found', 'Book not found.');
}

function find_request(int $id): array
{
    $req = db_one('SELECT * FROM requests WHERE id = :id', [':id' => $id]);
    return $req ?? api_error(404, 'not_found', 'Request not found.');
}

function find_loan(int $id): array
{
    $loan = db_one('SELECT * FROM loans WHERE id = :id', [':id' => $id]);
    return $loan ?? api_error(404, 'not_found', 'Loan not found.');
}

/** Loans (active) + pending requests that count towards a student's limit. */
function active_count(int $userId): int
{
    return (int) db_value('SELECT COUNT(*) FROM loans WHERE user_id = :u AND returned_at IS NULL', [':u' => $userId])
         + (int) db_value("SELECT COUNT(*) FROM requests WHERE user_id = :u AND status = 'pending'", [':u' => $userId]);
}

function queue_length(int $bookId): int
{
    return (int) db_value('SELECT COUNT(*) FROM hold_queue WHERE book_id = :b', [':b' => $bookId]);
}

/** 1-based place in the FIFO queue, or 0 when the user is not queued. */
function queue_position(int $bookId, int $userId): int
{
    $entry = db_value('SELECT id FROM hold_queue WHERE book_id = :b AND user_id = :u', [':b' => $bookId, ':u' => $userId]);
    if ($entry === null) {
        return 0;
    }
    return 1 + (int) db_value('SELECT COUNT(*) FROM hold_queue WHERE book_id = :b AND id < :e', [':b' => $bookId, ':e' => (int) $entry]);
}

/* =============================================================== renew rule */

/** Why a loan cannot be renewed, or null when it can. */
function renew_block_reason(array $loan, int $waiting): ?string
{
    if ($loan['returned_at'] !== null) {
        return 'This loan has already been returned.';
    }
    if (is_past_iso($loan['due_at'])) {
        return 'Overdue books cannot be renewed. Please return it.';
    }
    if ((int) $loan['renewals'] >= (int) config('max_renewals')) {
        return 'Renewal limit reached (' . (int) config('max_renewals') . ' renewals).';
    }
    if ($waiting > 0) {
        return 'Other students are waiting for this book.';
    }
    return null;
}

/* ====================================================================== DTOs */

function loan_dto(array $r, bool $withStudent = false): array
{
    $dto = [
        'id'               => (int) $r['id'],
        'bookId'           => (int) $r['book_id'],
        'code'             => $r['code'],
        'title'            => $r['title'],
        'author'           => $r['author'],
        'borrowedAt'       => $r['borrowed_at'],
        'dueAt'            => $r['due_at'],
        'renewals'         => (int) $r['renewals'],
        'maxRenewals'      => (int) config('max_renewals'),
        'overdue'          => is_past_iso($r['due_at']),
        'renewBlockReason' => renew_block_reason($r + ['returned_at' => null], (int) $r['queue_length']),
    ];
    if ($withStudent) {
        $dto['studentName'] = $r['user_name'];
        $dto['studentId']   = $r['student_id'] ?? '';
    }
    return $dto;
}

function request_dto(array $r, bool $withStudent = false): array
{
    $dto = [
        'id'        => (int) $r['id'],
        'code'      => request_code((int) $r['id']),
        'bookId'    => (int) $r['book_id'],
        'bookCode'  => $r['book_code'],
        'bookTitle' => $r['book_title'],
        'status'    => $r['status'],
        'pickup'    => $r['pickup_date'] ?? '',
        'note'      => $r['note'],
        'reason'    => $r['reject_reason'],
        'createdAt' => $r['created_at'],
        'resolvedAt'=> $r['resolved_at'],
    ];
    if ($withStudent) {
        $dto['studentName'] = $r['user_name'];
        $dto['studentId']   = $r['student_id'] ?? '';
    }
    return $dto;
}

/** Fetch one request in its public shape (used after create/approve/reject). */
function request_dto_by_id(int $id, bool $withStudent = false): array
{
    $row = db_one(
        'SELECT r.*, b.code AS book_code, b.title AS book_title, u.name AS user_name, u.student_id
           FROM requests r
           JOIN books b ON b.id = r.book_id
           JOIN users u ON u.id = r.user_id
          WHERE r.id = :id',
        [':id' => $id]
    );
    return request_dto($row ?? api_error(404, 'not_found', 'Request not found.'), $withStudent);
}

function book_dto(array $r, int $userId): array
{
    $mine = $r['loan_user_id'] !== null && (int) $r['loan_user_id'] === $userId;
    $dto  = [
        'id'               => (int) $r['id'],
        'code'             => $r['code'],
        'title'            => $r['title'],
        'author'           => $r['author'],
        'category'         => $r['category'],
        'status'           => $r['status'],
        'dueAt'            => $r['status'] === 'borrowed' ? $r['due_at'] : null,
        'queueLength'      => (int) $r['queue_length'],
        'myQueuePosition'  => (int) $r['my_position'],
        'mine'             => $mine,
        'reservedForMe'    => $r['pending_user_id'] !== null && (int) $r['pending_user_id'] === $userId,
        'loanId'           => null,
        'renewals'         => null,
        'renewBlockReason' => null,
    ];
    if ($mine) {
        $dto['loanId']           = (int) $r['loan_id'];
        $dto['renewals']         = (int) $r['renewals'];
        $dto['renewBlockReason'] = renew_block_reason(
            ['returned_at' => null, 'due_at' => $r['due_at'], 'renewals' => $r['renewals']],
            (int) $r['queue_length']
        );
    }
    return $dto;
}

/* ================================================================== READ ops */

/** Catalogue search (title, author, category, id) with optional filters. */
function books_search(array $user, array $filters, bool $requestableOnly = false): array
{
    $where  = [];
    $params = [':uid' => (int) $user['id']];

    foreach ($filters['terms'] as $i => $term) {
        $key     = ":t$i";
        $where[] = "(b.title LIKE $key ESCAPE '\\' OR b.author LIKE $key ESCAPE '\\'"
                 . " OR b.category LIKE $key ESCAPE '\\' OR b.code LIKE $key ESCAPE '\\')";
        $params[$key] = '%' . like_escape($term) . '%';
    }
    if ($filters['category'] !== '') {
        $where[]            = 'b.category = :category';
        $params[':category'] = $filters['category'];
    }
    if ($filters['status'] !== '') {
        $where[]          = 'b.status = :status';
        $params[':status'] = $filters['status'];
    }
    if ($requestableOnly) {
        $where[] = 'COALESCE(l.user_id, 0) <> :uid';
        $where[] = "NOT EXISTS (SELECT 1 FROM requests r WHERE r.book_id = b.id AND r.status = 'pending' AND r.user_id = :uid)";
        $where[] = 'NOT EXISTS (SELECT 1 FROM hold_queue q WHERE q.book_id = b.id AND q.user_id = :uid)';
    }

    $sql = 'SELECT b.id, b.code, b.title, b.author, b.category, b.status,
                   l.id AS loan_id, l.user_id AS loan_user_id, l.due_at, l.renewals,
                   (SELECT COUNT(*) FROM hold_queue q WHERE q.book_id = b.id) AS queue_length,
                   (SELECT COUNT(*) FROM hold_queue q
                     WHERE q.book_id = b.id
                       AND q.id <= (SELECT q2.id FROM hold_queue q2 WHERE q2.book_id = b.id AND q2.user_id = :uid)) AS my_position,
                   (SELECT r.user_id FROM requests r WHERE r.book_id = b.id AND r.status = \'pending\') AS pending_user_id
              FROM books b
              LEFT JOIN loans l ON l.book_id = b.id AND l.returned_at IS NULL'
         . ($where ? ' WHERE ' . implode(' AND ', $where) : '')
         . ' ORDER BY b.title COLLATE NOCASE, b.id';

    return array_map(static fn (array $r) => book_dto($r, (int) $user['id']), db_all($sql, $params));
}

function books_total(): int
{
    return (int) db_value('SELECT COUNT(*) FROM books');
}

function dashboard_stats(): array
{
    $row = db_one(
        "SELECT COUNT(*) AS total,
                COALESCE(SUM(status = 'available'), 0) AS available,
                COALESCE(SUM(status = 'borrowed'), 0)  AS borrowed,
                COALESCE(SUM(status = 'reserved'), 0)  AS reserved
           FROM books"
    );
    return [
        'total'     => (int) $row['total'],
        'available' => (int) $row['available'],
        'borrowed'  => (int) $row['borrowed'],
        'reserved'  => (int) $row['reserved'],
        'pending'   => (int) db_value("SELECT COUNT(*) FROM requests WHERE status = 'pending'"),
        'waiting'   => (int) db_value('SELECT COUNT(*) FROM hold_queue'),
    ];
}

/** Active loans: a student sees only their own, a librarian sees all. */
function loans_list(array $user): array
{
    $isLib  = $user['role'] === 'librarian';
    $params = [];
    $sql = 'SELECT l.id, l.book_id, l.user_id, l.borrowed_at, l.due_at, l.renewals, l.returned_at,
                   b.code, b.title, b.author, u.name AS user_name, u.student_id,
                   (SELECT COUNT(*) FROM hold_queue q WHERE q.book_id = l.book_id) AS queue_length
              FROM loans l
              JOIN books b ON b.id = l.book_id
              JOIN users u ON u.id = l.user_id
             WHERE l.returned_at IS NULL';
    if (!$isLib) {
        $sql .= ' AND l.user_id = :uid';
        $params[':uid'] = (int) $user['id'];
    }
    $sql .= ' ORDER BY l.due_at, l.id';
    return array_map(static fn (array $r) => loan_dto($r, $isLib), db_all($sql, $params));
}

/** Requests: a student sees only their own, a librarian can see all. */
function requests_list(array $user, string $scope, int $limit): array
{
    $isLib  = $user['role'] === 'librarian';
    $where  = [];
    $params = [];
    if (!$isLib) {
        $where[] = 'r.user_id = :uid';
        $params[':uid'] = (int) $user['id'];
    }
    if ($scope === 'pending') {
        $where[] = "r.status = 'pending'";
        $order   = 'r.created_at ASC, r.id ASC';
    } elseif ($scope === 'processed') {
        $where[] = "r.status <> 'pending'";
        $order   = 'r.resolved_at DESC, r.id DESC';
    } else {
        $order = 'r.created_at DESC, r.id DESC';
    }
    $sql = 'SELECT r.*, b.code AS book_code, b.title AS book_title, u.name AS user_name, u.student_id
              FROM requests r
              JOIN books b ON b.id = r.book_id
              JOIN users u ON u.id = r.user_id'
         . ($where ? ' WHERE ' . implode(' AND ', $where) : '')
         . " ORDER BY $order LIMIT :limit";
    $params[':limit'] = $limit;
    return array_map(static fn (array $r) => request_dto($r, $isLib), db_all($sql, $params));
}

/** Hold queues. Students see other students anonymously; librarians see names. */
function queues_list(array $user): array
{
    $isLib = $user['role'] === 'librarian';
    $rows  = db_all(
        'SELECT q.id AS entry_id, q.book_id, q.user_id, q.joined_at, u.name, u.student_id,
                b.code, b.title, b.status, l.due_at
           FROM hold_queue q
           JOIN books b ON b.id = q.book_id
           JOIN users u ON u.id = q.user_id
           LEFT JOIN loans l ON l.book_id = b.id AND l.returned_at IS NULL
          ORDER BY b.title COLLATE NOCASE, q.id'
    );
    $queues = [];
    foreach ($rows as $r) {
        $bid = (int) $r['book_id'];
        $queues[$bid] ??= [
            'bookId'      => $bid,
            'code'        => $r['code'],
            'title'       => $r['title'],
            'status'      => $r['status'],
            'dueAt'       => $r['status'] === 'borrowed' ? $r['due_at'] : null,
            'queueLength' => 0,
            'myPosition'  => 0,
            'entries'     => [],
        ];
        $queues[$bid]['queueLength']++;
        $position = $queues[$bid]['queueLength'];
        $isMe     = (int) $r['user_id'] === (int) $user['id'];
        if ($isMe) {
            $queues[$bid]['myPosition'] = $position;
        }
        $entry = ['position' => $position, 'isMe' => $isMe];
        if ($isLib) {
            $entry['userId']    = (int) $r['user_id'];
            $entry['name']      = $r['name'];
            $entry['studentId'] = $r['student_id'] ?? '';
        }
        $queues[$bid]['entries'][] = $entry;
    }
    return array_values($queues);
}

/* ================================================================ WRITE ops */

/**
 * The book is free again: serve the FIRST student in the queue (FIFO) by
 * creating a pending request for them, otherwise make the book available.
 */
function promote_or_release(int $bookId): void
{
    $first = db_one('SELECT id, user_id FROM hold_queue WHERE book_id = :b ORDER BY id LIMIT 1', [':b' => $bookId]);
    if ($first !== null) {
        db_run('DELETE FROM hold_queue WHERE id = :id', [':id' => (int) $first['id']]);
        db_run(
            "INSERT INTO requests (book_id, user_id, status, note, created_at)
             VALUES (:b, :u, 'pending', 'Created automatically from the hold queue.', :now)",
            [':b' => $bookId, ':u' => (int) $first['user_id'], ':now' => utc_now()]
        );
        $status = 'reserved';
    } else {
        $status = 'available';
    }
    db_run('UPDATE books SET status = :s, updated_at = :now WHERE id = :id', [':s' => $status, ':now' => utc_now(), ':id' => $bookId]);
}

/** Student requests an AVAILABLE book. */
function create_request(array $user, int $bookId, array $input): array
{
    return db_transaction(function () use ($user, $bookId, $input): array {
        $book = find_book($bookId);
        if ($book['status'] !== 'available') {
            api_error(409, 'conflict', '"' . $book['title'] . '" is no longer available. Join its hold queue instead.');
        }
        if (active_count((int) $user['id']) >= (int) config('max_active')) {
            api_error(422, 'limit_reached', 'Limit reached: you can have at most ' . (int) config('max_active') . ' loans and pending requests.');
        }
        db_run(
            "INSERT INTO requests (book_id, user_id, status, pickup_date, note, created_at)
             VALUES (:b, :u, 'pending', :p, :n, :now)",
            [':b' => $bookId, ':u' => (int) $user['id'], ':p' => $input['pickup'], ':n' => $input['note'], ':now' => utc_now()]
        );
        $id = db_last_id();
        db_run("UPDATE books SET status = 'reserved', updated_at = :now WHERE id = :id", [':now' => utc_now(), ':id' => $bookId]);
        return request_dto_by_id($id);
    });
}

/** Student cancels their own pending request. */
function cancel_request(array $user, int $requestId): array
{
    return db_transaction(function () use ($user, $requestId): array {
        $req = find_request($requestId);
        if ((int) $req['user_id'] !== (int) $user['id']) {
            api_error(403, 'forbidden', 'This is not your request.');
        }
        if ($req['status'] !== 'pending') {
            api_error(409, 'conflict', 'Only pending requests can be cancelled.');
        }
        db_run("UPDATE requests SET status = 'cancelled', resolved_at = :now WHERE id = :id", [':now' => utc_now(), ':id' => $requestId]);
        promote_or_release((int) $req['book_id']);
        return request_dto_by_id($requestId);
    });
}

/** Student joins the FIFO hold queue of an unavailable book. */
function join_queue(array $user, int $bookId): array
{
    return db_transaction(function () use ($user, $bookId): array {
        $book = find_book($bookId);
        $uid  = (int) $user['id'];
        if ($book['status'] === 'available') {
            api_error(409, 'conflict', 'This book is available - request it directly.');
        }
        if (db_value('SELECT 1 FROM loans WHERE book_id = :b AND user_id = :u AND returned_at IS NULL', [':b' => $bookId, ':u' => $uid])) {
            api_error(409, 'conflict', 'You already have this book on loan.');
        }
        if (db_value("SELECT 1 FROM requests WHERE book_id = :b AND user_id = :u AND status = 'pending'", [':b' => $bookId, ':u' => $uid])) {
            api_error(409, 'conflict', 'You already have a pending request for this book.');
        }
        if (queue_position($bookId, $uid) > 0) {
            api_error(409, 'conflict', 'You are already in this queue.');
        }
        db_run('INSERT INTO hold_queue (book_id, user_id, joined_at) VALUES (:b, :u, :now)', [':b' => $bookId, ':u' => $uid, ':now' => utc_now()]);
        return ['bookId' => $bookId, 'title' => $book['title'], 'position' => queue_position($bookId, $uid)];
    });
}

/** Leave a queue. A librarian may remove any student by passing $targetUserId. */
function leave_queue(array $user, int $bookId, ?int $targetUserId = null): array
{
    return db_transaction(function () use ($user, $bookId, $targetUserId): array {
        $book = find_book($bookId);
        $uid  = $targetUserId ?? (int) $user['id'];
        $stmt = db_run('DELETE FROM hold_queue WHERE book_id = :b AND user_id = :u', [':b' => $bookId, ':u' => $uid]);
        if ($stmt->rowCount() === 0) {
            api_error(404, 'not_found', $targetUserId === null ? 'You are not in this queue.' : 'That student is not in this queue.');
        }
        return ['bookId' => $bookId, 'title' => $book['title']];
    });
}

/** Student renews their own loan: due date + renew_days. */
function renew_loan(array $user, int $loanId): array
{
    return db_transaction(function () use ($user, $loanId): array {
        $loan = find_loan($loanId);
        if ((int) $loan['user_id'] !== (int) $user['id']) {
            api_error(403, 'forbidden', 'This is not your loan.');
        }
        $reason = renew_block_reason($loan, queue_length((int) $loan['book_id']));
        if ($reason !== null) {
            api_error(409, 'conflict', $reason);
        }
        db_run(
            'UPDATE loans SET due_at = :due, renewals = renewals + 1 WHERE id = :id',
            [':due' => add_days_iso($loan['due_at'], (int) config('renew_days')), ':id' => $loanId]
        );
        return loans_dto_by_id($loanId);
    });
}

function loans_dto_by_id(int $loanId): array
{
    $row = db_one(
        'SELECT l.id, l.book_id, l.user_id, l.borrowed_at, l.due_at, l.renewals, l.returned_at,
                b.code, b.title, b.author, u.name AS user_name, u.student_id,
                (SELECT COUNT(*) FROM hold_queue q WHERE q.book_id = l.book_id) AS queue_length
           FROM loans l JOIN books b ON b.id = l.book_id JOIN users u ON u.id = l.user_id
          WHERE l.id = :id',
        [':id' => $loanId]
    );
    return loan_dto($row ?? api_error(404, 'not_found', 'Loan not found.'));
}

/** Return a book. The owner (student) or any librarian may process it. */
function return_loan(array $user, int $loanId): array
{
    return db_transaction(function () use ($user, $loanId): array {
        $loan = find_loan($loanId);
        if ($user['role'] !== 'librarian' && (int) $loan['user_id'] !== (int) $user['id']) {
            api_error(403, 'forbidden', 'This is not your loan.');
        }
        if ($loan['returned_at'] !== null) {
            api_error(409, 'conflict', 'This loan has already been returned.');
        }
        $book = find_book((int) $loan['book_id']);
        db_run('UPDATE loans SET returned_at = :now WHERE id = :id', [':now' => utc_now(), ':id' => $loanId]);
        promote_or_release((int) $loan['book_id']);
        return ['loanId' => $loanId, 'bookId' => (int) $book['id'], 'title' => $book['title']];
    });
}

/** Librarian approves a pending request: creates the loan with a due date. */
function approve_request(array $librarian, int $requestId): array
{
    return db_transaction(function () use ($librarian, $requestId): array {
        $req = find_request($requestId);
        if ($req['status'] !== 'pending') {
            api_error(409, 'conflict', 'This request was already processed.');
        }
        $book = find_book((int) $req['book_id']);
        $due  = end_of_day_in((int) config('loan_days'));
        db_run(
            "UPDATE requests SET status = 'approved', resolved_at = :now, resolved_by = :by WHERE id = :id",
            [':now' => utc_now(), ':by' => (int) $librarian['id'], ':id' => $requestId]
        );
        db_run(
            'INSERT INTO loans (book_id, user_id, request_id, borrowed_at, due_at) VALUES (:b, :u, :r, :now, :due)',
            [':b' => (int) $req['book_id'], ':u' => (int) $req['user_id'], ':r' => $requestId, ':now' => utc_now(), ':due' => $due]
        );
        db_run("UPDATE books SET status = 'borrowed', updated_at = :now WHERE id = :id", [':now' => utc_now(), ':id' => (int) $req['book_id']]);
        return ['request' => request_dto_by_id($requestId, true), 'book' => ['id' => (int) $book['id'], 'title' => $book['title'], 'dueAt' => $due]];
    });
}

/** Librarian rejects a pending request (reason required). */
function reject_request(array $librarian, int $requestId, string $reason): array
{
    return db_transaction(function () use ($librarian, $requestId, $reason): array {
        $req = find_request($requestId);
        if ($req['status'] !== 'pending') {
            api_error(409, 'conflict', 'This request was already processed.');
        }
        db_run(
            "UPDATE requests SET status = 'rejected', reject_reason = :why, resolved_at = :now, resolved_by = :by WHERE id = :id",
            [':why' => $reason, ':now' => utc_now(), ':by' => (int) $librarian['id'], ':id' => $requestId]
        );
        promote_or_release((int) $req['book_id']);
        return ['request' => request_dto_by_id($requestId, true)];
    });
}

/* --------------------------------------------------------- catalogue CRUD */

function book_row_dto(array $b): array
{
    return [
        'id' => (int) $b['id'], 'code' => $b['code'], 'title' => $b['title'], 'author' => $b['author'],
        'category' => $b['category'], 'status' => $b['status'],
    ];
}

function create_book(array $in): array
{
    return db_transaction(function () use ($in): array {
        $dup = db_value('SELECT 1 FROM books WHERE lower(title) = lower(:t) AND lower(author) = lower(:a)', [':t' => $in['title'], ':a' => $in['author']]);
        if ($dup) {
            api_error(409, 'conflict', 'A book with this title and author already exists.');
        }
        db_run(
            'INSERT INTO books (code, title, author, category) VALUES (:code, :t, :a, :c)',
            [':code' => 'TMP-' . bin2hex(random_bytes(4)), ':t' => $in['title'], ':a' => $in['author'], ':c' => $in['category']]
        );
        $id = db_last_id();
        db_run('UPDATE books SET code = :code WHERE id = :id', [':code' => 'B' . (100 + $id), ':id' => $id]);
        return book_row_dto(find_book($id));
    });
}

function update_book(int $id, array $in): array
{
    return db_transaction(function () use ($id, $in): array {
        find_book($id);
        $dup = db_value(
            'SELECT 1 FROM books WHERE lower(title) = lower(:t) AND lower(author) = lower(:a) AND id <> :id',
            [':t' => $in['title'], ':a' => $in['author'], ':id' => $id]
        );
        if ($dup) {
            api_error(409, 'conflict', 'A book with this title and author already exists.');
        }
        db_run(
            'UPDATE books SET title = :t, author = :a, category = :c, updated_at = :now WHERE id = :id',
            [':t' => $in['title'], ':a' => $in['author'], ':c' => $in['category'], ':now' => utc_now(), ':id' => $id]
        );
        return book_row_dto(find_book($id));
    });
}

function delete_book(int $id): array
{
    return db_transaction(function () use ($id): array {
        $book = find_book($id);
        if ($book['status'] !== 'available' || queue_length($id) > 0) {
            api_error(409, 'conflict', 'Cannot delete a book that is on loan, reserved or has a queue.');
        }
        db_run('DELETE FROM books WHERE id = :id', [':id' => $id]);
        return book_row_dto($book);
    });
}

/* ----------------------------------------------------------------- profile */

function update_profile(array $user, array $in): array
{
    return db_transaction(function () use ($user, $in): array {
        $errors = [];
        if (db_value('SELECT 1 FROM users WHERE email = :e AND id <> :id', [':e' => $in['email'], ':id' => (int) $user['id']])) {
            $errors['email'] = 'That email is already registered.';
        }
        if (db_value('SELECT 1 FROM users WHERE student_id = :s AND id <> :id', [':s' => $in['studentId'], ':id' => (int) $user['id']])) {
            $errors['studentId'] = 'That student ID is already registered.';
        }
        if ($errors) {
            api_error(409, 'conflict', 'That email or student ID is already in use.', $errors);
        }
        db_run(
            'UPDATE users SET name = :n, email = :e, student_id = :s, updated_at = :now WHERE id = :id',
            [':n' => $in['name'], ':e' => $in['email'], ':s' => $in['studentId'], ':now' => utc_now(), ':id' => (int) $user['id']]
        );
        return user_dto(db_one('SELECT id, name, student_id, email, role FROM users WHERE id = :id', [':id' => (int) $user['id']]));
    });
}
