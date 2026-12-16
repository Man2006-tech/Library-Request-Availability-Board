<?php
declare(strict_types=1);

/**
 * Application settings. No secrets are stored here.
 * The business rules below are the single source of truth: the browser
 * receives them from api/auth.php and never hard-codes its own copy.
 */
return [
    // Due dates end at 23:59 in this time zone.
    'timezone'             => 'Asia/Karachi',

    // Library rules (same values as Assignment 1)
    'loan_days'            => 14,   // length of a loan
    'renew_days'           => 7,    // extension per renewal
    'max_renewals'         => 2,    // renewals allowed per loan
    'max_active'           => 3,    // loans + pending requests per student

    // Sessions
    'session_name'         => 'LRAB_SESSID',
    'session_idle_seconds' => 3600, // sign out after 1 hour without activity

    // Login throttling (per e-mail + IP address)
    'login_max_attempts'   => 5,
    'login_window_seconds' => 300,

    // The footer "Reset sample data" button (librarian only). Set to false in production.
    'allow_demo_reset'     => getenv('LRAB_ALLOW_RESET') !== '0',

    // Show technical error details in JSON 500 responses (development only).
    'debug'                => getenv('LRAB_DEBUG') === '1',

    // Allowed book categories (validated on the server)
    'categories'           => [
        'Algorithms', 'Artificial Intelligence', 'Databases', 'Mathematics',
        'Networking', 'Programming', 'Software Engineering', 'Systems', 'Web Development',
    ],
];
