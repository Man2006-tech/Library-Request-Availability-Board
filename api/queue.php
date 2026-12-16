<?php
declare(strict_types=1);

/**
 * Hold queues (first in, first out).
 *   GET                                  all queues (students see other students anonymously)
 *   POST   { bookId }                    student joins the queue of an unavailable book
 *   DELETE ?bookId=                      student leaves a queue they are in
 *   DELETE ?bookId=&userId=              librarian removes a student from a queue
 */
require __DIR__ . '/../includes/bootstrap.php';

$user   = api_boot(['GET', 'POST', 'DELETE']);
$method = request_method();

if ($method === 'GET') {
    respond(200, ['queues' => queues_list($user)]);
}

if ($method === 'POST') {
    require_role($user, 'student');
    respond(201, join_queue($user, body_int(read_json_body(), 'bookId')));
}

// DELETE
$bookId   = query_int('bookId');
$targetId = query_int('userId', false);

if ($targetId !== null) {
    require_role($user, 'librarian');            // only librarians may remove someone else
    respond(200, leave_queue($user, $bookId, $targetId));
}

require_role($user, 'student');
respond(200, leave_queue($user, $bookId));
