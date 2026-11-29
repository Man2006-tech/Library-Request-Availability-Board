<?php
declare(strict_types=1);

/**
 * Router for PHP's built-in development server:
 *
 *     php -S localhost:8000 router.php
 *
 * It serves index.html, css/, js/, docs/, screenshots/ and api/*.php, and
 * refuses to serve private folders (config, includes, database, tests) or
 * dotfiles, so the SQLite file and the PHP source cannot be downloaded.
 * (On Apache the .htaccess files do the same job.)
 */
require_once __DIR__ . '/includes/functions.php';

$path = rawurldecode((string) parse_url((string) ($_SERVER['REQUEST_URI'] ?? '/'), PHP_URL_PATH));

function error_page(int $status, string $title, string $path): never
{
    http_response_code($status);
    header('Content-Type: text/html; charset=utf-8');
    // $path comes from the URL (user-controlled), so it is encoded with e() = htmlspecialchars().
    echo '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>' . e($title) . '</title></head><body>'
       . '<h1>' . e($title) . '</h1><p>The address <code>' . e($path) . '</code> '
       . ($status === 404 ? 'was not found.' : 'is not available.') . '</p>'
       . '<p><a href="/">Back to the Library Board</a></p></body></html>';
    exit;
}

// Path traversal / null bytes
if (str_contains($path, '..') || str_contains($path, "\0")) {
    error_page(400, 'Bad request', $path);
}

// Private folders, dotfiles, database/SQL files, this router
if (preg_match('#^/(config|includes|database|tests)(/|$)#i', $path)
    || preg_match('#(^|/)\.#', $path)
    || preg_match('#\.(sqlite3?|db|sql|lnk)(-\w+)?$#i', $path)
    || $path === '/router.php'
    || $path === '/Dockerfile') {
    error_page(403, 'Forbidden', $path);
}

if ($path === '/' || $path === '') {
    return false;                       // built-in server serves index.html
}

$file = __DIR__ . $path;
if (is_file($file)) {
    return false;                       // static file, or a PHP file in api/
}

error_page(404, 'Not found', $path);
