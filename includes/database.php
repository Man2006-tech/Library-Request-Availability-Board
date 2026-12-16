<?php
declare(strict_types=1);

/**
 * PDO connection (SQLite) and small query helpers.
 * Every query that contains user input uses placeholders (prepared statements).
 */

/** Shared PDO connection. Creates and seeds the database on first use. */
function db(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $settings = require __DIR__ . '/../config/database.php';
    $path     = (string) $settings['path'];
    $isNew    = !is_file($path);

    $pdo = new PDO('sqlite:' . $path, null, null, [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false,
    ]);
    $pdo->exec('PRAGMA foreign_keys = ON');
    $pdo->exec('PRAGMA busy_timeout = 5000');

    if ($isNew) {
        db_install($pdo, true);
    }
    return $pdo;
}

/** Create the tables (schema.sql) and optionally load the sample data (seed.sql). */
function db_install(PDO $pdo, bool $withSeed): void
{
    $base = __DIR__ . '/../database/';
    $pdo->exec((string) file_get_contents($base . 'schema.sql'));
    if ($withSeed) {
        db_seed($pdo);
    }
}

/** (Re)load the sample data. Wipes existing rows first (see seed.sql). */
function db_seed(PDO $pdo): void
{
    $sql = (string) file_get_contents(__DIR__ . '/../database/seed.sql');
    $pdo->exec('BEGIN IMMEDIATE');
    try {
        $pdo->exec($sql);
        $pdo->exec('COMMIT');
    } catch (Throwable $e) {
        try { $pdo->exec('ROLLBACK'); } catch (Throwable $ignored) { /* nothing to roll back */ }
        throw $e;
    }
}

/** Prepare, bind (typed) and run a query. $params may be named or positional. */
function db_run(string $sql, array $params = []): PDOStatement
{
    $stmt = db()->prepare($sql);
    foreach ($params as $key => $value) {
        $type = match (true) {
            is_int($value)  => PDO::PARAM_INT,
            is_null($value) => PDO::PARAM_NULL,
            default         => PDO::PARAM_STR,
        };
        $stmt->bindValue(is_int($key) ? $key + 1 : $key, $value, $type);
    }
    $stmt->execute();
    return $stmt;
}

/** All rows. */
function db_all(string $sql, array $params = []): array
{
    return db_run($sql, $params)->fetchAll();
}

/** First row or null. */
function db_one(string $sql, array $params = []): ?array
{
    $row = db_run($sql, $params)->fetch();
    return $row === false ? null : $row;
}

/** First column of the first row (or null). */
function db_value(string $sql, array $params = []): mixed
{
    $row = db_run($sql, $params)->fetch(PDO::FETCH_NUM);
    return $row === false ? null : $row[0];
}

/** Id of the last inserted row. */
function db_last_id(): int
{
    return (int) db()->lastInsertId();
}

/**
 * Run $work inside one write transaction (BEGIN IMMEDIATE locks the database
 * for writing, so two students cannot grab the same book at the same time).
 */
function db_transaction(callable $work): mixed
{
    $pdo = db();
    $pdo->exec('BEGIN IMMEDIATE');
    try {
        $result = $work();
        $pdo->exec('COMMIT');
        return $result;
    } catch (Throwable $e) {
        try { $pdo->exec('ROLLBACK'); } catch (Throwable $ignored) { /* already rolled back */ }
        throw $e;
    }
}
