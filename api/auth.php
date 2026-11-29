<?php
declare(strict_types=1);

/**
 * Session endpoint.
 *   GET    -> who is signed in (or null), a CSRF token and the library rules
 *   POST   -> sign in      { "email": "...", "password": "..." }
 *   DELETE -> sign out
 */
require __DIR__ . '/../includes/bootstrap.php';

$user   = api_boot(['GET', 'POST', 'DELETE'], login: false);
$method = request_method();

if ($method === 'GET') {
    respond(200, session_payload($user));
}

if ($method === 'POST') {
    $input = validate_login(read_json_body());
    $user  = attempt_login($input['email'], $input['password']);   // 401 / 429 on failure
    respond(200, session_payload($user));
}

// DELETE: sign out
logout_user();
respond(200, session_payload(null));
