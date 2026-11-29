<?php
declare(strict_types=1);

/**
 * Database settings. SQLite needs no server or password: the whole
 * database is one file. Override the location with LRAB_DB_PATH if needed.
 */
return [
    'driver' => 'sqlite',
    'path'   => getenv('LRAB_DB_PATH') ?: __DIR__ . '/../database/library.sqlite',
];
