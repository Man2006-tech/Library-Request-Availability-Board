<?php
declare(strict_types=1);

/**
 * Student registration endpoint.
 *   POST { "name": "...", "studentId": "CS-12345", "email": "...", "password": "...", "confirmPassword": "..." }
 *   Creates a student account (role is always 'student'), starts a session, and returns 201.
 */
require __DIR__ . '/../includes/bootstrap.php';

api_boot(['POST'], login: false);

$input = validate_signup(read_json_body());
$user  = register_student($input);
respond(201, session_payload($user));
