<?php
declare(strict_types=1);

/**
 * Automated API tests (command line).
 *
 *   1. Start the app:   php -S localhost:8000 router.php
 *   2. In a 2nd terminal: php tests/api-tests.php            (default http://localhost:8000)
 *                         php tests/api-tests.php http://localhost:8080
 *
 * The script signs in as the demo librarian first and RESETS the demo data so
 * every run starts from the same known state. It needs the default seed data.
 * Uses only PHP streams (no extensions or libraries).
 */
if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit('Run this script from the command line.');
}

$base = rtrim($argv[1] ?? 'http://localhost:8000', '/');

/** A tiny HTTP client that keeps its own cookie jar and CSRF token. */
final class Client
{
    private array $cookies = [];
    public string $csrf = '';

    public function __construct(private string $base) {}

    public function call(string $method, string $path, ?array $body = null, bool $sendCsrf = true): array
    {
        $headers = ['Accept: application/json'];
        if ($this->cookies) {
            $headers[] = 'Cookie: ' . implode('; ', array_map(fn ($k, $v) => "$k=$v", array_keys($this->cookies), $this->cookies));
        }
        if ($method !== 'GET' && $sendCsrf && $this->csrf !== '') {
            $headers[] = 'X-CSRF-Token: ' . $this->csrf;
        }
        $content = '';
        if ($body !== null) {
            $headers[] = 'Content-Type: application/json';
            $content = json_encode($body);
        }
        $context = stream_context_create(['http' => [
            'method' => $method, 'header' => implode("\r\n", $headers), 'content' => $content,
            'ignore_errors' => true, 'timeout' => 15,
        ]]);
        $raw = @file_get_contents($this->base . $path, false, $context);
        if ($raw === false) {
            fwrite(STDERR, "Cannot reach {$this->base}. Is the PHP server running?\n");
            exit(2);
        }
        $status = 0;
        foreach ($http_response_header ?? [] as $line) {
            if (preg_match('#^HTTP/\S+\s+(\d{3})#', $line, $m)) {
                $status = (int) $m[1];
            } elseif (stripos($line, 'Set-Cookie:') === 0 && preg_match('/Set-Cookie:\s*([^=]+)=([^;]*)/i', $line, $m)) {
                if ($m[2] === 'deleted' || $m[2] === '') { unset($this->cookies[$m[1]]); } else { $this->cookies[$m[1]] = $m[2]; }
            }
        }
        return ['status' => $status, 'json' => json_decode($raw, true), 'raw' => $raw];
    }

    public function start(): void
    {
        $r = $this->call('GET', '/api/auth.php');
        $this->csrf = $r['json']['data']['csrfToken'] ?? '';
    }

    public function login(string $email, string $password): array
    {
        $r = $this->call('POST', '/api/auth.php', ['email' => $email, 'password' => $password]);
        if ($r['status'] === 200) {
            $this->csrf = $r['json']['data']['csrfToken'];
        }
        return $r;
    }
}

$passed = 0;
$failed = 0;
function check(string $id, string $name, bool $ok, string $detail = ''): void
{
    global $passed, $failed;
    $ok ? $passed++ : $failed++;
    printf("%s  %-6s %s%s\n", $ok ? 'PASS' : 'FAIL', $id, $name, $ok || $detail === '' ? '' : "   -> $detail");
}
function fresh(string $base): Client { $c = new Client($base); $c->start(); return $c; }
function dataOf(array $r): array { return $r['json']['data'] ?? []; }
function bookId(Client $c, string $code): int
{
    foreach (dataOf($c->call('GET', '/api/books.php'))['books'] as $b) { if ($b['code'] === $code) { return $b['id']; } }
    return 0;
}

echo "Testing $base\n\n";

/* ---- set up: librarian resets the demo data ------------------------------------------------ */
$lib = fresh($base);
$lib->login('staff@example.edu', 'Library@123');
$reset = $lib->call('POST', '/api/librarian.php', ['action' => 'reset']);
if ($reset['status'] !== 200) {
    fwrite(STDERR, "Could not reset the demo data (status {$reset['status']}). Is allow_demo_reset enabled?\n");
    exit(2);
}
$lib = fresh($base);
$lib->login('staff@example.edu', 'Library@123');

$stu = fresh($base);
$stu->login('demo.student@example.edu', 'Student@123');   // user id 1: has B104, B107 (overdue); queued for B108

/* ---- A. Invalid / missing input ------------------------------------------------------------ */
$r = fresh($base)->login('', '');
check('TC-01', 'Login with empty fields -> 422 and field errors', $r['status'] === 422 && isset($r['json']['error']['fields']['email']) && isset($r['json']['error']['fields']['password']), (string) $r['status']);

$r = $lib->call('POST', '/api/books.php', ['title' => 'A', 'author' => '', 'category' => 'Nonsense']);
check('TC-02', 'Add book with bad title/author/category -> 422 (server validation)', $r['status'] === 422 && count($r['json']['error']['fields'] ?? []) === 3, (string) $r['status']);

$r = $stu->call('GET', '/api/books.php?q=' . rawurlencode('<script>'));
check('TC-03', 'Search containing < > -> 422', $r['status'] === 422 && isset($r['json']['error']['fields']['q']), (string) $r['status']);

$r = $stu->call('PUT', '/api/profile.php', ['name' => 'Demo Student', 'studentId' => 'bad id', 'email' => 'not-an-email']);
check('TC-04', 'Profile with invalid student ID and email -> 422', $r['status'] === 422 && isset($r['json']['error']['fields']['studentId'], $r['json']['error']['fields']['email']), (string) $r['status']);

/* ---- B. Successful updates ----------------------------------------------------------------- */
$r = $stu->call('PUT', '/api/profile.php', ['name' => 'Demo Student Updated', 'studentId' => 'CS-10001', 'email' => 'demo.student@example.edu']);
check('TC-05', 'Student updates own profile -> 200 and new name saved', $r['status'] === 200 && ($r['json']['data']['user']['name'] ?? '') === 'Demo Student Updated', (string) $r['status']);

$id = bookId($lib, 'B106');
$r = $lib->call('PUT', "/api/books.php?id=$id", ['title' => 'Computer Networks', 'author' => 'Andrew S. Tanenbaum', 'category' => 'Networking']);
check('TC-06', 'Librarian updates a book -> 200 and author changed', $r['status'] === 200 && ($r['json']['data']['book']['author'] ?? '') === 'Andrew S. Tanenbaum', (string) $r['status']);

$loans = dataOf($stu->call('GET', '/api/loans.php'))['loans'];
$b104 = null;
foreach ($loans as $l) { if ($l['code'] === 'B104') { $b104 = $l; } }
$r = $stu->call('POST', '/api/loans.php', ['action' => 'renew', 'loanId' => $b104['id'] ?? 0]);
$extended = isset($r['json']['data']['loan']) && $r['json']['data']['loan']['dueAt'] > ($b104['dueAt'] ?? '') && $r['json']['data']['loan']['renewals'] === 1;
check('TC-07', 'Renew an eligible loan -> 200, due date +7 days, renewals = 1', $r['status'] === 200 && $extended, (string) $r['status']);

/* ---- C. Unauthorized / invalid operations -------------------------------------------------- */
$r = fresh($base)->call('GET', '/api/books.php');
check('TC-08', 'No session -> 401', $r['status'] === 401, (string) $r['status']);

$r = $stu->call('POST', '/api/librarian.php', ['action' => 'approve', 'requestId' => 1]);
check('TC-09', 'Student calls librarian endpoint -> 403', $r['status'] === 403, (string) $r['status']);

$r = $stu->call('POST', '/api/books.php', ['title' => 'Hacked Book', 'author' => 'Nobody', 'category' => 'Systems']);
check('TC-10', 'Student tries to create a book -> 403', $r['status'] === 403, (string) $r['status']);

$r = $stu->call('POST', '/api/requests.php', ['bookId' => bookId($stu, 'B106')], false);   // no CSRF header
check('TC-11', 'State-changing request without CSRF token -> 403', $r['status'] === 403 && ($r['json']['error']['code'] ?? '') === 'csrf_invalid', (string) $r['status']);

$b107 = null;
foreach ($loans as $l) { if ($l['code'] === 'B107') { $b107 = $l; } }
$r = $stu->call('POST', '/api/loans.php', ['action' => 'renew', 'loanId' => $b107['id'] ?? 0]);
check('TC-12', 'Renew an OVERDUE book -> 409', $r['status'] === 409, (string) $r['status']);

$aisha = fresh($base);
$aisha->login('aisha@example.edu', 'Student@123');
$r = $aisha->call('DELETE', '/api/requests.php?id=1');       // request 1 belongs to Bilal
check('TC-13', 'Student cancels ANOTHER student\'s request -> 403 (ownership)', $r['status'] === 403, (string) $r['status']);

$r = $aisha->call('POST', '/api/loans.php', ['action' => 'return', 'loanId' => $b104['id'] ?? 0]);   // B104 is Demo Student's loan
check('TC-14', 'Student returns ANOTHER student\'s loan -> 403', $r['status'] === 403, (string) $r['status']);

$r = $stu->call('POST', '/api/requests.php', ['bookId' => bookId($stu, 'B102')]);   // B102 is borrowed
check('TC-15', 'Request a book that is not available -> 409', $r['status'] === 409, (string) $r['status']);

$r = $lib->call('DELETE', '/api/books.php?id=' . bookId($lib, 'B102'));
check('TC-16', 'Delete a book that is on loan -> 409', $r['status'] === 409, (string) $r['status']);

$r = $stu->call('GET', '/api/books.php?q=' . rawurlencode("x' OR 1=1 --"));
check('TC-17', 'SQL injection attempt in search is treated as plain text -> 200, no results', $r['status'] === 200 && count($r['json']['data']['books']) === 0, (string) $r['status']);

$r = fresh($base)->login('staff@example.edu', 'wrong-password');
check('TC-18', 'Wrong password -> 401 with a generic message', $r['status'] === 401 && ($r['json']['error']['code'] ?? '') === 'invalid_credentials', (string) $r['status']);

$r = $stu->call('PATCH', '/api/books.php');
check('TC-19', 'Unsupported HTTP method -> 405', $r['status'] === 405, (string) $r['status']);

/* ---- D. Workflow: queue (FIFO) and librarian processing ------------------------------------ */
$b102 = bookId($stu, 'B102');
$r = $stu->call('POST', '/api/queue.php', ['bookId' => $b102]);
check('TC-20', 'Join a hold queue -> 201, position #2 (Bilal is #1)', $r['status'] === 201 && ($r['json']['data']['position'] ?? 0) === 2, (string) $r['status'] . ' ' . json_encode($r['json']['data'] ?? null));

$r = $stu->call('POST', '/api/queue.php', ['bookId' => $b102]);
check('TC-21', 'Join the same queue twice -> 409', $r['status'] === 409, (string) $r['status']);

// Aisha (borrower of B102) returns it -> the FIRST queued student (Bilal) must get a pending request
$aishaLoans = dataOf($aisha->call('GET', '/api/loans.php'))['loans'];
$r = $aisha->call('POST', '/api/loans.php', ['action' => 'return', 'loanId' => $aishaLoans[0]['id'] ?? 0]);
$pending = dataOf($lib->call('GET', '/api/requests.php?status=pending'))['requests'];
$bilalPromoted = false;
foreach ($pending as $p) { if ($p['bookCode'] === 'B102' && $p['studentName'] === 'Bilal Ahmed') { $bilalPromoted = true; } }
check('TC-22', 'Return -> first student in queue (Bilal) gets a pending request (FIFO)', $r['status'] === 200 && $bilalPromoted, (string) $r['status']);

$r = $lib->call('POST', '/api/librarian.php', ['action' => 'reject', 'requestId' => 1, 'reason' => 'no']);
check('TC-23', 'Reject with too-short reason -> 422', $r['status'] === 422, (string) $r['status']);

$r = $lib->call('POST', '/api/librarian.php', ['action' => 'approve', 'requestId' => 1]);
check('TC-24', 'Librarian approves request -> 200 and a due date is set', $r['status'] === 200 && !empty($r['json']['data']['book']['dueAt']), (string) $r['status']);

$r = $lib->call('POST', '/api/librarian.php', ['action' => 'approve', 'requestId' => 1]);
check('TC-25', 'Approve the same request again -> 409', $r['status'] === 409, (string) $r['status']);

/* ---- E. Output encoding -------------------------------------------------------------------- */
$made = $lib->call('POST', '/api/books.php', ['title' => '<img src=x onerror=alert(1)>', 'author' => 'XSS Tester', 'category' => 'Systems']);
$r = $lib->call('GET', '/api/books.php?q=XSS');
$escapedTag = chr(92) . 'u003Cimg';   // JSON writes "<" as backslash + u003C
$encoded = $r['status'] === 200 && !str_contains($r['raw'], '<img') && str_contains($r['raw'], $escapedTag);
check('TC-26', 'HTML in a title is stored as text and JSON-encoded (the < character is escaped in the JSON)', $made['status'] === 201 && $encoded, 'create=' . $made['status'] . ' search=' . $r['status'] . ' ' . substr($r['raw'], 0, 160));

$page = @file_get_contents($base . '/%3Cscript%3Ealert(1)%3C/script%3E', false, stream_context_create(['http' => ['ignore_errors' => true]]));
check('TC-27', 'Router 404 page HTML-encodes the requested path (htmlspecialchars)', $page !== false && !str_contains($page, '<script>') && str_contains($page, '&lt;script&gt;'), '');

$r = @file_get_contents($base . '/database/library.sqlite', false, stream_context_create(['http' => ['ignore_errors' => true]]));
$code = 0;
foreach ($http_response_header ?? [] as $line) { if (preg_match('#^HTTP/\S+\s+(\d{3})#', $line, $m)) { $code = (int) $m[1]; } }
check('TC-28', 'The SQLite file cannot be downloaded -> 403', $code === 403, (string) $code);

/* ---- F. Student sign-up -------------------------------------------------------------------- */
$anon = fresh($base);
$r = $anon->call('POST', '/api/signup.php', [
    'name' => 'A', 'studentId' => 'bad', 'email' => 'nope', 'password' => 'short', 'confirmPassword' => 'different',
]);
check(
    'TC-29',
    'Signup with invalid fields and mismatched password -> 422 with field errors',
    $r['status'] === 422 && count($r['json']['error']['fields'] ?? []) === 5,
    (string) $r['status']
);

$r = $anon->call('POST', '/api/signup.php', [
    'name' => 'Another Student', 'studentId' => 'CS-99901', 'email' => 'demo.student@example.edu',
    'password' => 'StrongPass@1', 'confirmPassword' => 'StrongPass@1',
]);
check('TC-30', 'Signup with duplicate email -> 409', $r['status'] === 409 && isset($r['json']['error']['fields']['email']), (string) $r['status']);

$r = $anon->call('POST', '/api/signup.php', [
    'name' => 'Another Student', 'studentId' => 'CS-10001', 'email' => 'new.id.test@example.edu',
    'password' => 'StrongPass@1', 'confirmPassword' => 'StrongPass@1',
]);
check('TC-31', 'Signup with duplicate student ID -> 409', $r['status'] === 409 && isset($r['json']['error']['fields']['studentId']), (string) $r['status']);

$r = $anon->call('POST', '/api/signup.php', [
    'name' => 'Zainab Tariq', 'studentId' => 'cs-54321', 'email' => 'zainab@example.edu',
    'password' => 'StrongPass@1', 'confirmPassword' => 'StrongPass@1', 'role' => 'librarian',
], false);
check('TC-32', 'Signup without CSRF token -> 403 csrf_invalid', $r['status'] === 403 && ($r['json']['error']['code'] ?? '') === 'csrf_invalid', (string) $r['status']);

$newStu = fresh($base);
$r = $newStu->call('POST', '/api/signup.php', [
    'name' => 'Zainab Tariq', 'studentId' => 'cs-54321', 'email' => 'zainab@example.edu',
    'password' => 'StrongPass@1', 'confirmPassword' => 'StrongPass@1', 'role' => 'librarian',
]);
if ($r['status'] === 201) {
    $newStu->csrf = $r['json']['data']['csrfToken'] ?? '';
}
$libCheck = $newStu->call('POST', '/api/librarian.php', ['action' => 'reset']);
check(
    'TC-33',
    'Valid signup forces student role -> 201, uppercase studentId, and librarian action returns 403',
    $r['status'] === 201
        && ($r['json']['data']['user']['role'] ?? '') === 'student'
        && ($r['json']['data']['user']['studentId'] ?? '') === 'CS-54321'
        && $libCheck['status'] === 403,
    (string) $r['status'] . '/' . $libCheck['status']
);

$reqRes = $newStu->call('POST', '/api/requests.php', ['bookId' => bookId($newStu, 'B103')]);
$newStu->call('DELETE', '/api/auth.php');
$relogin = fresh($base)->login('zainab@example.edu', 'StrongPass@1');
check(
    'TC-34',
    'Newly signed-up student can request a book (201) and sign back in (200)',
    $reqRes['status'] === 201 && $relogin['status'] === 200 && ($relogin['json']['data']['user']['email'] ?? '') === 'zainab@example.edu',
    $reqRes['status'] . '/' . $relogin['status']
);

// leave the database tidy for the next person
$lib->call('POST', '/api/librarian.php', ['action' => 'reset']);

echo "\n$passed passed, $failed failed\n";
exit($failed > 0 ? 1 : 0);
