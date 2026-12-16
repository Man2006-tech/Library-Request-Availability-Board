<?php
declare(strict_types=1);

/**
 * Server-side validation. The browser also validates (for convenience), but
 * these functions are the ones that count: they run on every request.
 * Each validator returns clean values or throws a 422 with per-field messages.
 */

const VALIDATION_MESSAGE = 'Please correct the highlighted fields.';

function fail_validation(array $errors): never
{
    api_error(422, 'validation_failed', VALIDATION_MESSAGE, $errors);
}

/** Validate a required text field; returns the cleaned value or records an error. */
function check_text(array $in, string $field, string $label, int $min, int $max, array &$errors): string
{
    $raw = $in[$field] ?? '';
    if (!is_string($raw)) {
        $errors[$field] = "$label must be text.";
        return '';
    }
    if (!is_valid_utf8($raw)) {
        $errors[$field] = "$label contains invalid characters.";
        return '';
    }
    $value = clean_text($raw);
    $len   = text_length($value);
    if ($len === 0 && $min > 0) {
        $errors[$field] = "$label is required.";
    } elseif ($len < $min) {
        $errors[$field] = "$label must be at least $min characters.";
    } elseif ($len > $max) {
        $errors[$field] = "$label must be at most $max characters.";
    }
    return $value;
}

function check_email(array $in, array &$errors): string
{
    $raw = $in['email'] ?? '';
    $value = is_string($raw) ? trim($raw) : '';
    if ($value === '') {
        $errors['email'] = 'Email is required.';
    } elseif (strlen($value) > 120 || !filter_var($value, FILTER_VALIDATE_EMAIL)) {
        $errors['email'] = 'Please enter a valid email address, e.g. name@university.edu.';
    }
    return $value;
}

/** Login form. */
function validate_login(array $in): array
{
    $errors   = [];
    $email    = check_email($in, $errors);
    $password = is_string($in['password'] ?? null) ? $in['password'] : '';
    if ($password === '') {
        $errors['password'] = 'Password is required.';
    } elseif (strlen($password) > 200) {
        $errors['password'] = 'Password is too long.';
    }
    if ($errors) {
        fail_validation($errors);
    }
    return ['email' => $email, 'password' => $password];
}

/** Catalogue record (create/update). */
function validate_book(array $in): array
{
    $errors   = [];
    $title    = check_text($in, 'title', 'Title', 2, 80, $errors);
    $author   = check_text($in, 'author', 'Author', 2, 60, $errors);
    $category = is_string($in['category'] ?? null) ? trim($in['category']) : '';
    if ($category === '') {
        $errors['category'] = 'Please choose a category.';
    } elseif (!in_array($category, config('categories'), true)) {
        $errors['category'] = 'Please choose a valid category.';
    }
    if ($errors) {
        fail_validation($errors);
    }
    return ['title' => $title, 'author' => $author, 'category' => $category];
}

function check_student_id(array $in, array &$errors): string
{
    $studentId = is_string($in['studentId'] ?? null) ? trim($in['studentId']) : '';
    if ($studentId === '') {
        $errors['studentId'] = 'Student ID is required.';
    } elseif (!preg_match('/^[A-Za-z]{2,6}-[0-9]{3,6}$/', $studentId)) {
        $errors['studentId'] = 'Letters, a hyphen, then digits - for example CS-12345.';
    }
    return strtoupper($studentId);
}

/** Student sign-up form (self-registration is always for the student role). */
function validate_signup(array $in): array
{
    $errors          = [];
    $name            = check_text($in, 'name', 'Name', 3, 50, $errors);
    $studentId       = check_student_id($in, $errors);
    $email           = check_email($in, $errors);
    $password        = is_string($in['password'] ?? null) ? $in['password'] : '';
    $confirmPassword = is_string($in['confirmPassword'] ?? null) ? $in['confirmPassword'] : '';

    if ($password === '') {
        $errors['password'] = 'Password is required.';
    } elseif (text_length($password) < 8) {
        $errors['password'] = 'Password must be at least 8 characters.';
    } elseif (strlen($password) > 200) {
        $errors['password'] = 'Password is too long.';
    }

    if ($confirmPassword === '') {
        $errors['confirmPassword'] = 'Please confirm your password.';
    } elseif ($confirmPassword !== $password) {
        $errors['confirmPassword'] = 'Passwords do not match.';
    }

    if ($errors) {
        fail_validation($errors);
    }
    return ['name' => $name, 'studentId' => $studentId, 'email' => $email, 'password' => $password];
}

/** Student profile form. */
function validate_profile(array $in): array
{
    $errors    = [];
    $name      = check_text($in, 'name', 'Name', 3, 50, $errors);
    $email     = check_email($in, $errors);
    $studentId = check_student_id($in, $errors);
    if ($errors) {
        fail_validation($errors);
    }
    return ['name' => $name, 'email' => $email, 'studentId' => $studentId];
}

/** "Request a book" form: pick-up date (optional, within 7 days) and note (optional). */
function validate_request_input(array $in): array
{
    $errors = [];
    $pickup = null;
    $rawPickup = $in['pickup'] ?? '';
    if ($rawPickup !== null && $rawPickup !== '') {
        if (!is_string($rawPickup) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $rawPickup)
            || !checkdate((int) substr($rawPickup, 5, 2), (int) substr($rawPickup, 8, 2), (int) substr($rawPickup, 0, 4))) {
            $errors['pickup'] = 'Please enter a valid date.';
        } elseif ($rawPickup < local_date(0)) {
            $errors['pickup'] = 'That date is in the past.';
        } elseif ($rawPickup > local_date(7)) {
            $errors['pickup'] = 'Please choose a date within the next 7 days.';
        } else {
            $pickup = $rawPickup;
        }
    }
    $note = check_text($in, 'note', 'Note', 0, 140, $errors);
    if ($errors) {
        fail_validation($errors);
    }
    return ['pickup' => $pickup, 'note' => $note];
}

/** Reason shown to the student when a request is rejected. */
function validate_reason(array $in): string
{
    $errors = [];
    $reason = check_text($in, 'reason', 'Reason', 5, 140, $errors);
    if ($errors) {
        fail_validation($errors);
    }
    return $reason;
}

/** Search filters from the query string. */
function validate_search(array $query, array $allowedStatuses): array
{
    $errors = [];

    $q = $query['q'] ?? '';
    if (!is_string($q)) {
        $errors['q'] = 'Search text must be text.';
        $q = '';
    }
    $q = clean_text($q);
    if (!is_valid_utf8($q)) {
        $errors['q'] = 'Search text contains invalid characters.';
        $q = '';
    } elseif (text_length($q) > 60) {
        $errors['q'] = 'Search text must be at most 60 characters.';
    } elseif (preg_match('/[<>]/', $q)) {
        $errors['q'] = 'Please avoid the characters < and >.';
    }

    $category = $query['category'] ?? '';
    if (!is_string($category) || ($category !== '' && !in_array($category, config('categories'), true))) {
        $errors['category'] = 'Unknown category.';
        $category = '';
    }

    $status = $query['status'] ?? '';
    if (!is_string($status) || ($status !== '' && !in_array($status, $allowedStatuses, true))) {
        $errors['status'] = 'Unknown status.';
        $status = '';
    }

    if ($errors) {
        fail_validation($errors);
    }
    $terms = array_slice(preg_split('/\s+/u', $q, -1, PREG_SPLIT_NO_EMPTY) ?: [], 0, 6);
    return ['terms' => $terms, 'category' => $category, 'status' => $status];
}
