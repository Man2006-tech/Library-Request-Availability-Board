<?php
declare(strict_types=1);

/**
 * Librarian-only actions (a student always receives 403).
 *   POST { "action": "approve", "requestId": 1 }
 *   POST { "action": "reject",  "requestId": 1, "reason": "..." }
 *   POST { "action": "reset" }       reload the demo data (can be switched off in config/app.php)
 */
require __DIR__ . '/../includes/bootstrap.php';

$user = api_boot(['POST']);
require_role($user, 'librarian');

$body   = read_json_body();
$action = $body['action'] ?? '';

switch ($action) {
    case 'approve':
        respond(200, approve_request($user, body_int($body, 'requestId')));

    case 'reject':
        $reason = validate_reason($body);
        respond(200, reject_request($user, body_int($body, 'requestId'), $reason));

    case 'reset':
        if (!config('allow_demo_reset')) {
            api_error(403, 'forbidden', 'Resetting the demo data is disabled on this server.');
        }
        db_seed(db());
        respond(200, ['reset' => true]);

    default:
        fail_validation(['action' => 'Action must be "approve", "reject" or "reset".']);
}
