<?php
declare(strict_types=1);

/**
 * JSON request/response helpers and the API exception type.
 *
 * Success:  { "data": { ... } }
 * Failure:  { "error": { "code": "...", "message": "...", "fields": { "name": "..." } } }
 */

/** Thrown anywhere in the backend; turned into a JSON error response. */
class ApiException extends RuntimeException
{
    public function __construct(
        public readonly int $status,
        public readonly string $errorCode,
        string $message,
        public readonly array $fields = []
    ) {
        parent::__construct($message, $status);
    }
}

/** Send a JSON body and stop. */
function respond(int $status, mixed $data): never
{
    send_json($status, ['data' => $data]);
}

/** Throw an API error (convenience wrapper). */
function api_error(int $status, string $code, string $message, array $fields = []): never
{
    throw new ApiException($status, $code, $message, $fields);
}

function send_json(int $status, array $payload): never
{
    http_response_code($status);
    // HEX flags turn < > & ' " into \uXXXX, so the JSON is safe even if it is ever embedded in HTML.
    echo json_encode(
        $payload,
        JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES
        | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT
        | JSON_INVALID_UTF8_SUBSTITUTE
    );
    exit;
}

function api_headers(): void
{
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    header('X-Frame-Options: DENY');
    header('Referrer-Policy: same-origin');
}

function request_method(): string
{
    return strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'));
}

/** Decode the JSON request body into an array (400 if it is not valid JSON). */
function read_json_body(): array
{
    $length = (int) ($_SERVER['CONTENT_LENGTH'] ?? 0);
    if ($length > 20000) {
        api_error(413, 'payload_too_large', 'The request body is too large.');
    }
    $raw = file_get_contents('php://input', false, null, 0, 20001);
    if ($raw === false || trim($raw) === '') {
        return [];
    }
    if (strlen($raw) > 20000) {
        api_error(413, 'payload_too_large', 'The request body is too large.');
    }
    try {
        $data = json_decode($raw, true, 8, JSON_THROW_ON_ERROR);
    } catch (JsonException $e) {
        api_error(400, 'invalid_json', 'The request body is not valid JSON.');
    }
    if (!is_array($data) || array_is_list($data) && $data !== []) {
        api_error(400, 'invalid_json', 'The request body must be a JSON object.');
    }
    return $data;
}

/** Read a positive integer from the query string (400 if it is present but invalid). */
function query_int(string $name, bool $required = true): ?int
{
    $raw = $_GET[$name] ?? null;
    if ($raw === null || $raw === '') {
        if ($required) {
            api_error(400, 'bad_request', "Missing parameter: $name.");
        }
        return null;
    }
    $int = is_string($raw) ? filter_var($raw, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]) : false;
    if ($int === false) {
        api_error(400, 'bad_request', "Parameter $name must be a positive whole number.");
    }
    return $int;
}

/** Read a positive integer from the JSON body. */
function body_int(array $body, string $name): int
{
    $raw = $body[$name] ?? null;
    if (is_int($raw) && $raw >= 1) {
        return $raw;
    }
    if (is_string($raw) && ctype_digit($raw) && (int) $raw >= 1) {
        return (int) $raw;
    }
    api_error(422, 'validation_failed', 'Please correct the highlighted fields.', [$name => 'A valid id is required.']);
}

/** Turn any uncaught problem into a JSON error (never leak internals unless debug is on). */
function register_error_handlers(): void
{
    set_error_handler(static function (int $severity, string $message, string $file, int $line): bool {
        if (!(error_reporting() & $severity)) {
            return false;
        }
        throw new ErrorException($message, 0, $severity, $file, $line);
    });

    set_exception_handler(static function (Throwable $e): void {
        if (!headers_sent()) {
            api_headers();
        }
        if ($e instanceof ApiException) {
            $error = ['code' => $e->errorCode, 'message' => $e->getMessage()];
            if ($e->fields) {
                $error['fields'] = $e->fields;
            }
            send_json($e->status, ['error' => $error]);
        }
        if ($e instanceof PDOException && ($e->errorInfo[0] ?? '') === '23000') {
            // A database constraint (unique/foreign key/check) stopped an invalid change.
            send_json(409, ['error' => ['code' => 'conflict', 'message' => 'That change conflicts with existing data.']]);
        }

        error_log('[LRAB] ' . get_class($e) . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
        $error = ['code' => 'server_error', 'message' => 'Something went wrong on the server. Please try again.'];
        if (!is_file((string) (require __DIR__ . '/../config/database.php')['path']) && $e instanceof PDOException) {
            $error['message'] = 'The database is not available. Run "php database/setup.php" and try again.';
        }
        if (config('debug')) {
            $error['detail'] = $e->getMessage();
        }
        send_json(500, ['error' => $error]);
    });
}
