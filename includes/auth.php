<?php
declare(strict_types=1);

/**
 * Sessions, login and authorization.
 * Roles are enforced here on the server; the browser's role dropdown is only a
 * convenience and has no security value.
 */

/** Start the PHP session with safe cookie settings. */
function session_boot(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');

    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    session_name((string) config('session_name'));
    session_set_cookie_params([
        'lifetime' => 0,
        'path'     => '/',
        'secure'   => $https,
        'httponly' => true,          // JavaScript cannot read the session cookie
        'samesite' => 'Lax',         // not sent on cross-site POSTs
    ]);
    session_start();

    // Idle timeout
    $now  = time();
    $last = $_SESSION['last_seen'] ?? $now;
    if (is_int($last) && ($now - $last) > (int) config('session_idle_seconds')) {
        session_unset();
        session_regenerate_id(true);
    }
    $_SESSION['last_seen'] = $now;
}

/** The signed-in user (without the password hash), or null. Re-read every request. */
function current_user(): ?array
{
    $id = $_SESSION['user_id'] ?? null;
    if (!is_int($id)) {
        return null;
    }
    $user = db_one('SELECT id, name, student_id, email, role FROM users WHERE id = :id', [':id' => $id]);
    if ($user === null) {            // account was removed: drop the session
        unset($_SESSION['user_id']);
        return null;
    }
    return $user;
}

/** 401 unless signed in. */
function require_login(?array $user): array
{
    return $user ?? api_error(401, 'unauthenticated', 'Please sign in to continue.');
}

/** 401 unless signed in, 403 unless the user has exactly this role. */
function require_role(?array $user, string $role): array
{
    $user = require_login($user);
    if ($user['role'] !== $role) {
        api_error(403, 'forbidden', "Forbidden: this action needs the $role role.");
    }
    return $user;
}

/** Public shape of a user (never includes the password hash). */
function user_dto(array $u): array
{
    return [
        'id'        => (int) $u['id'],
        'name'      => $u['name'],
        'email'     => $u['email'],
        'studentId' => $u['student_id'] ?? '',
        'role'      => $u['role'],
    ];
}

/** What the browser needs to start: who is signed in, the CSRF token and the rules. */
function session_payload(?array $user): array
{
    return [
        'user'      => $user ? user_dto($user) : null,
        'csrfToken' => csrf_token(),
        'rules'     => rules(),
        'demoReset' => (bool) config('allow_demo_reset'),
    ];
}

/**
 * Verify e-mail + password. Throttled per e-mail + IP; the error message is the
 * same whether the e-mail exists or not (no account enumeration).
 */
function attempt_login(string $email, string $password): array
{
    // A valid bcrypt hash used when the e-mail is unknown, so timing does not reveal it.
    $dummyHash = '$2y$10$57RJWawt/unEqUGDLt8Fsu0KS8RmmDe2BkKjjJApYsH9Pm6WLJ0NK';
    $ip        = client_ip();
    $window    = (int) config('login_window_seconds');
    $since     = gmdate('Y-m-d\TH:i:s\Z', time() - $window);

    $failures = (int) db_value(
        'SELECT COUNT(*) FROM login_attempts WHERE email = :email AND ip = :ip AND attempted_at >= :since',
        [':email' => $email, ':ip' => $ip, ':since' => $since]
    );
    if ($failures >= (int) config('login_max_attempts')) {
        api_error(429, 'too_many_attempts', 'Too many failed sign-in attempts. Please wait a few minutes and try again.');
    }

    $row  = db_one('SELECT * FROM users WHERE email = :email', [':email' => $email]);
    $hash = $row['password_hash'] ?? $dummyHash;
    $ok   = password_verify($password, $hash) && $row !== null;

    if (!$ok) {
        db_run('INSERT INTO login_attempts (email, ip) VALUES (:email, :ip)', [':email' => $email, ':ip' => $ip]);
        db_run('DELETE FROM login_attempts WHERE attempted_at < :old', [':old' => gmdate('Y-m-d\TH:i:s\Z', time() - 86400)]);
        api_error(401, 'invalid_credentials', 'Incorrect email or password.');
    }

    db_run('DELETE FROM login_attempts WHERE email = :email AND ip = :ip', [':email' => $email, ':ip' => $ip]);
    if (password_needs_rehash($row['password_hash'], PASSWORD_DEFAULT)) {
        db_run('UPDATE users SET password_hash = :h WHERE id = :id', [':h' => password_hash($password, PASSWORD_DEFAULT), ':id' => (int) $row['id']]);
    }

    session_regenerate_id(true);     // new session id after login (prevents session fixation)
    $_SESSION['user_id']   = (int) $row['id'];
    $_SESSION['last_seen'] = time();
    csrf_rotate();

    unset($row['password_hash']);
    return $row;
}

/**
 * Register a new student account in SQLite and sign them in.
 * Role is always hardcoded to 'student' on the server.
 */
function register_student(array $input): array
{
    $user = db_transaction(function () use ($input): array {
        $errors = [];
        if (db_value('SELECT 1 FROM users WHERE email = :e', [':e' => $input['email']])) {
            $errors['email'] = 'That email is already registered.';
        }
        if (db_value('SELECT 1 FROM users WHERE student_id = :s', [':s' => $input['studentId']])) {
            $errors['studentId'] = 'That student ID is already registered.';
        }
        if ($errors) {
            api_error(409, 'conflict', 'That email or student ID is already registered.', $errors);
        }

        $hash = password_hash($input['password'], PASSWORD_DEFAULT);
        db_run(
            "INSERT INTO users (name, student_id, email, password_hash, role)
             VALUES (:name, :sid, :email, :hash, 'student')",
            [
                ':name'  => $input['name'],
                ':sid'   => $input['studentId'],
                ':email' => $input['email'],
                ':hash'  => $hash,
            ]
        );
        $id = db_last_id();
        return db_one('SELECT id, name, student_id, email, role FROM users WHERE id = :id', [':id' => $id]);
    });

    session_regenerate_id(true);
    $_SESSION['user_id']   = (int) $user['id'];
    $_SESSION['last_seen'] = time();
    csrf_rotate();

    return $user;
}

/** End the session completely. */
function logout_user(): void
{
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $p = session_get_cookie_params();
        setcookie(session_name(), '', [
            'expires'  => time() - 3600,
            'path'     => $p['path'],
            'secure'   => $p['secure'],
            'httponly' => $p['httponly'],
            'samesite' => $p['samesite'] ?? 'Lax',
        ]);
    }
    session_destroy();
    session_boot();                  // start a fresh anonymous session (gets its own CSRF token)
}
