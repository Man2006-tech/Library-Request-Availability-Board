<?php
declare(strict_types=1);

/**
 * Create and populate the SQLite database from the command line.
 *
 *   php database/setup.php           create the database if it does not exist yet
 *   php database/setup.php --reset   delete it and rebuild it (schema + seed data)
 *
 * Command-line only: it refuses to run when requested through a web server.
 */
if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit('This script can only be run from the command line.');
}

require __DIR__ . '/../includes/functions.php';
require __DIR__ . '/../includes/database.php';

$settings = require __DIR__ . '/../config/database.php';
$path     = (string) $settings['path'];
$reset    = in_array('--reset', $argv, true);

if (!extension_loaded('pdo_sqlite')) {
    fwrite(STDERR, "ERROR: the pdo_sqlite PHP extension is not enabled.\n"
        . "Enable it in php.ini (extension=pdo_sqlite) and try again.\n");
    exit(1);
}

if ($reset && is_file($path)) {
    unlink($path);
    echo "Deleted the old database.\n";
}

$existed = is_file($path);
$pdo = db();                       // creates + seeds the file when it does not exist
if ($existed) {
    echo "Database already exists: $path\nRun with --reset to rebuild it from schema.sql and seed.sql.\n";
} else {
    echo "Created database: $path\n";
}

foreach (['users', 'books', 'requests', 'loans', 'hold_queue'] as $table) {
    $count = (int) $pdo->query("SELECT COUNT(*) FROM $table")->fetchColumn();
    printf("  %-11s %d row(s)\n", $table, $count);
}
echo "\nDemo logins:\n"
   . "  student    demo.student@example.edu  /  Student@123\n"
   . "  librarian  staff@example.edu         /  Library@123\n";
