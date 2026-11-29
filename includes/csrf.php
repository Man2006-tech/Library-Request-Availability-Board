<?php
declare(strict_types=1);

/**
 * CSRF protection (synchroniser token pattern).
 * A random token is stored in the PHP session and handed to the page by
 * GET api/auth.php. The browser must send it back in the X-CSRF-Token header
 * on every state-changing request (POST, PUT, PATCH, DELETE).
 */

function csrf_token(): string
{
    if (empty($_SESSION['csrf']) || !is_string($_SESSION['csrf'])) {
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf'];
}

/** Replace the token (done after login so a pre-login token cannot be reused). */
function csrf_rotate(): string
{
    $_SESSION['csrf'] = bin2hex(random_bytes(32));
    return $_SESSION['csrf'];
}

/** Reject the request with 403 unless it carries the correct token. */
function csrf_require(): void
{
    $sent = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    if (!is_string($sent) || $sent === '' || !hash_equals(csrf_token(), $sent)) {
        api_error(403, 'csrf_invalid', 'Your security token is missing or has expired. Please try again.');
    }
}
