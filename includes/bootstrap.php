<?php
declare(strict_types=1);

/**
 * Loaded first by every file in api/. Sets up error handling, the database,
 * sessions, CSRF checking and returns the signed-in user.
 */

require_once __DIR__ . '/functions.php';
require_once __DIR__ . '/database.php';
require_once __DIR__ . '/http.php';
require_once __DIR__ . '/csrf.php';
require_once __DIR__ . '/auth.php';
require_once __DIR__ . '/validation.php';
require_once __DIR__ . '/library.php';

date_default_timezone_set((string) config('timezone', 'UTC'));
register_error_handlers();

/**
 * Standard start of an API endpoint.
 *
 * @param string[] $methods  HTTP methods this endpoint accepts
 * @param bool     $login    true = a signed-in user is required (401 otherwise)
 * @return array|null        the current user (never null when $login is true)
 */
function api_boot(array $methods, bool $login = true): ?array
{
    api_headers();

    $method = request_method();
    if (!in_array($method, $methods, true)) {
        header('Allow: ' . implode(', ', $methods));
        api_error(405, 'method_not_allowed', 'Method not allowed. Use: ' . implode(', ', $methods) . '.');
    }

    session_boot();

    // Every state-changing request must carry the CSRF token.
    if (!in_array($method, ['GET', 'HEAD', 'OPTIONS'], true)) {
        csrf_require();
    }

    $user = current_user();
    return $login ? require_login($user) : $user;
}
