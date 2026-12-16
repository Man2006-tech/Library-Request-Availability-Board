<?php
declare(strict_types=1);

/**
 * Loans and due dates.
 *   GET                                       students: their own active loans; librarians: all
 *   POST { "action": "renew",  "loanId": 1 }  student renews their OWN loan
 *   POST { "action": "return", "loanId": 1 }  student returns their own loan, or a librarian processes any return
 */
require __DIR__ . '/../includes/bootstrap.php';

$user   = api_boot(['GET', 'POST']);
$method = request_method();

if ($method === 'GET') {
    respond(200, ['loans' => loans_list($user)]);
}

$body   = read_json_body();
$action = $body['action'] ?? '';
$loanId = body_int($body, 'loanId');

if ($action === 'renew') {
    require_role($user, 'student');
    respond(200, ['loan' => renew_loan($user, $loanId)]);
}

if ($action === 'return') {
    respond(200, return_loan($user, $loanId));
}

fail_validation(['action' => 'Action must be "renew" or "return".']);
