<?php
declare(strict_types=1);

/**
 * Catalogue (Search API + book CRUD).
 *   GET    ?q=&category=&status=[&requestable=1]   any signed-in user
 *   POST   { title, author, category }              librarian only  (Create)
 *   PUT    ?id=  { title, author, category }        librarian only  (Update)
 *   DELETE ?id=                                     librarian only  (Delete)
 */
require __DIR__ . '/../includes/bootstrap.php';

$user   = api_boot(['GET', 'POST', 'PUT', 'DELETE']);
$method = request_method();

if ($method === 'GET') {
    $filters     = validate_search($_GET, ['available', 'borrowed', 'reserved']);
    $requestable = ($_GET['requestable'] ?? '') === '1';
    if ($requestable) {
        require_role($user, 'student');
    }
    respond(200, [
        'books' => books_search($user, $filters, $requestable),
        'total' => books_total(),
    ]);
}

// Everything below changes the catalogue: librarians only.
require_role($user, 'librarian');

if ($method === 'POST') {
    $book = create_book(validate_book(read_json_body()));
    respond(201, ['book' => $book]);
}

$id = query_int('id');

if ($method === 'PUT') {
    respond(200, ['book' => update_book($id, validate_book(read_json_body()))]);
}

// DELETE
respond(200, ['book' => delete_book($id)]);
