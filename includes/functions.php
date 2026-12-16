<?php
declare(strict_types=1);

/**
 * Small reusable helpers: configuration, output encoding, dates, text.
 */

/** Read a setting from config/app.php. */
function config(string $key, mixed $default = null): mixed
{
    static $settings = null;
    $settings ??= require __DIR__ . '/../config/app.php';
    return $settings[$key] ?? $default;
}

/** The library rules sent to the browser (so the UI never hard-codes them). */
function rules(): array
{
    return [
        'loanDays'    => (int) config('loan_days'),
        'renewDays'   => (int) config('renew_days'),
        'maxRenewals' => (int) config('max_renewals'),
        'maxActive'   => (int) config('max_active'),
        'categories'  => config('categories'),
    ];
}

/**
 * Output encoding for any HTML that PHP writes (e.g. router error pages).
 * JSON responses are encoded separately in http.php; the browser renders
 * user text with textContent, never innerHTML.
 */
function e(?string $value): string
{
    return htmlspecialchars((string) $value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

/* ------------------------------------------------------------------ dates */

function app_timezone(): DateTimeZone
{
    return new DateTimeZone((string) config('timezone', 'UTC'));
}

/** Current time as a UTC ISO-8601 string, e.g. 2026-11-27T10:15:00Z */
function utc_now(): string
{
    return gmdate('Y-m-d\TH:i:s\Z');
}

/** 23:59 (app time zone) of the day that is $days from today, as UTC ISO-8601. */
function end_of_day_in(int $days): string
{
    $d = (new DateTimeImmutable('now', app_timezone()))
        ->modify(sprintf('%+d days', $days))
        ->setTime(23, 59, 0)
        ->setTimezone(new DateTimeZone('UTC'));
    return $d->format('Y-m-d\TH:i:s\Z');
}

/** Add whole calendar days (app time zone) to a stored UTC timestamp. */
function add_days_iso(string $iso, int $days): string
{
    $d = (new DateTimeImmutable($iso, new DateTimeZone('UTC')))
        ->setTimezone(app_timezone())
        ->modify(sprintf('%+d days', $days))
        ->setTimezone(new DateTimeZone('UTC'));
    return $d->format('Y-m-d\TH:i:s\Z');
}

function is_past_iso(string $iso): bool
{
    return $iso < utc_now(); // same fixed-width format, so string order = time order
}

/** Today's date (YYYY-MM-DD) in the app time zone, shifted by $days. */
function local_date(int $days = 0): string
{
    return (new DateTimeImmutable('now', app_timezone()))
        ->modify(sprintf('%+d days', $days))
        ->format('Y-m-d');
}

/* ------------------------------------------------------------------- text */

/** Normalise user text: must be a string, trimmed, control characters removed. */
function clean_text(mixed $value): string
{
    if (!is_string($value)) {
        return '';
    }
    $value = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/', '', $value) ?? '';
    return trim($value);
}

/** Length in characters (not bytes). */
function text_length(string $value): int
{
    return (int) preg_match_all('/./us', $value);
}

function is_valid_utf8(string $value): bool
{
    return preg_match('//u', $value) === 1;
}

/** Escape LIKE wildcards so user input is matched literally. */
function like_escape(string $term): string
{
    return str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $term);
}

function client_ip(): string
{
    return (string) ($_SERVER['REMOTE_ADDR'] ?? 'cli');
}

function request_code(int $id): string
{
    return 'R' . str_pad((string) $id, 3, '0', STR_PAD_LEFT);
}
