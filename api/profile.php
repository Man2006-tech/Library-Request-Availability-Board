<?php
declare(strict_types=1);

/**
 * Student details.
 *   PUT { "name": "...", "studentId": "CS-12345", "email": "..." }
 * Students can only change their own record (the id always comes from the session).
 */
require __DIR__ . '/../includes/bootstrap.php';

$user = api_boot(['PUT']);
require_role($user, 'student');

$input = validate_profile(read_json_body());
respond(200, ['user' => update_profile($user, $input)]);
