<?php
declare(strict_types=1);

/**
 * Book requests.
 *   GET    [?status=pending|processed|all][&limit=]   students: their own; librarians: everyone's
 *   POST   { bookId, pickup, note }                    student requests an AVAILABLE book
 *   DELETE ?id=                                        student cancels their OWN pending request
 */
require __DIR__ . '/../includes/bootstrap.php';

$user   = api_boot(['GET', 'POST', 'DELETE']);
$method = request_method();

if ($method === 'GET') {
    $scope = $_GET['status'] ?? 'all';
    if (!is_string($scope) || !in_array($scope, ['all', 'pending', 'processed'], true)) {
        api_error(400, 'bad_request', 'status must be all, pending or processed.');
    }
    $limit = query_int('limit', false) ?? 50;
    respond(200, ['requests' => requests_list($user, $scope, min($limit, 100))]);
}

require_role($user, 'student');

if ($method === 'POST') {
    $body  = read_json_body();
    $input = validate_request_input($body);
    $request = create_request($user, body_int($body, 'bookId'), $input);
    respond(201, ['request' => $request]);
}

// DELETE: cancel own pending request
respond(200, ['request' => cancel_request($user, query_int('id'))]);
