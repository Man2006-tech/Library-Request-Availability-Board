<?php
declare(strict_types=1);

/**
 * Dashboard numbers: total/available/borrowed/reserved books,
 * pending requests and students waiting in hold queues.
 *   GET
 */
require __DIR__ . '/../includes/bootstrap.php';

api_boot(['GET']);
respond(200, ['stats' => dashboard_stats()]);
