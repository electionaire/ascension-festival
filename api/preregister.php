<?php
// preregister.php — ISI 2027 pre-registration (POST /api/preregister.php, from /intro)
//
// Takes name, date of birth, address, email and year of entry to Eindhoven, checks
// them, and appends one row to a CSV OUTSIDE the web root:
//   live:  /home/ascemrde/ascension-data/isi-2027-preregistrations.csv
//   local: <system temp>/ascension-site-data/isi-2027-preregistrations.csv (php -S)
// The file is never served and never in git. On the server it is only a waiting room: every minute the platform's
// cron (platform.ascensionfestival.nl, Sales → Pre-registrations) moves the rows into its database and empties the
// file back to its header row, under the same flock() as below. See them there, not in File Manager.
// Changing the columns? Change Preregistrations::importFile/insert in the platform too.
//
// One row per email address: registering again with the same email changes nothing (the platform keeps the first).
// No IP address is stored; it is only used, hashed, for the rate limit.

declare(strict_types=1);

const PREREG_FILE   = 'isi-2027-preregistrations.csv';
const PREREG_HOSTS  = ['ascensionfestival.nl', 'www.ascensionfestival.nl'];
const PREREG_MIN_AGE = 16;           // Dutch age of consent for personal data (UAVG art. 5)
const PREREG_YEARS  = ['2024 or earlier', '2025', '2026', '2027', '2028 or later'];
const PREREG_CONSENT = 'consent-v1'; // bump when the consent text on /intro changes

function is_dev(): bool
{
    return PHP_SAPI === 'cli-server';
}

function out(int $status, array $body): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('X-Content-Type-Options: nosniff');
    header('Cache-Control: no-store');
    echo json_encode($body, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

/** /home/<user>/ascension-data: next to public_html, outside every web root. */
function data_dir(): string
{
    if (is_dev()) {
        $dir = sys_get_temp_dir() . '/ascension-site-data';
    } else {
        $dir = dirname(__DIR__, 2) . '/ascension-data'; // public_html/api → /home/ascemrde
    }
    if (!is_dir($dir)) {
        @mkdir($dir, 0750, true);
    }
    return $dir;
}

function client_ip(): string
{
    foreach (['HTTP_CF_CONNECTING_IP', 'REMOTE_ADDR'] as $h) {
        $ip = trim((string) ($_SERVER[$h] ?? ''));
        if ($ip !== '' && filter_var($ip, FILTER_VALIDATE_IP)) {
            return $ip;
        }
    }
    return '';
}

/** Fixed-window limit per key, stored in the data dir. */
function rate_limited(string $key, int $max, int $window): bool
{
    $dir = data_dir() . '/site-tmp';
    if (!is_dir($dir)) {
        @mkdir($dir, 0750, true);
    }
    $file = $dir . '/rl-' . substr(hash('sha256', $key), 0, 24);
    $now = time();
    $fh = @fopen($file, 'c+');
    if (!$fh) {
        return false;
    }
    flock($fh, LOCK_EX);
    [$start, $count] = array_map('intval', explode(' ', trim((string) stream_get_contents($fh)) ?: '0 0') + [0, 0]);
    if ($now - $start >= $window) {
        $start = $now;
        $count = 0;
    }
    $count++;
    ftruncate($fh, 0);
    rewind($fh);
    fwrite($fh, "$start $count");
    flock($fh, LOCK_UN);
    fclose($fh);
    return $count > $max;
}

/** Plain one-line text: no control characters, single spaces, trimmed. */
function clean(mixed $v, int $max): string
{
    $s = is_string($v) ? $v : '';
    $s = preg_replace('/[\x00-\x1F\x7F]+/u', ' ', $s) ?? '';
    $s = trim(preg_replace('/\s+/u', ' ', $s) ?? '');
    return mb_substr($s, 0, $max);
}

/** Stop spreadsheet apps from running a cell as a formula. */
function cell(string $s): string
{
    return ($s !== '' && strpbrk($s[0], "=+-@\t\r") !== false) ? "'" . $s : $s;
}

// ── Request checks ───────────────────────────────────────────────────────

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    out(405, ['ok' => false]);
}

$origin = (string) ($_SERVER['HTTP_ORIGIN'] ?? '');
$referer = (string) ($_SERVER['HTTP_REFERER'] ?? '');
$from = parse_url($origin ?: $referer, PHP_URL_HOST) ?: '';
$hosts = is_dev() ? ['127.0.0.1', 'localhost'] : PREREG_HOSTS;
if (!in_array($from, $hosts, true)) {
    out(403, ['ok' => false, 'error' => 'Please register from ascensionfestival.nl/intro.']);
}

if (rate_limited('prereg:' . client_ip(), 8, 3600)) {
    out(429, ['ok' => false, 'error' => 'Too many tries. Please wait an hour and try again.']);
}

$in = json_decode(file_get_contents('php://input', false, null, 0, 8192) ?: '', true);
if (!is_array($in)) {
    out(400, ['ok' => false, 'error' => 'Something went wrong. Please try again.']);
}

// Bots: the hidden "website" field is filled in, or the form was sent within 3 s of opening.
if (clean($in['website'] ?? '', 200) !== '' || (int) ($in['elapsed'] ?? 0) < 3000) {
    out(200, ['ok' => true]);
}

// ── Fields ───────────────────────────────────────────────────────────────

$f = [
    'name'     => clean($in['name'] ?? '', 100),
    'dob'      => clean($in['dob'] ?? '', 10),
    'street'   => clean($in['street'] ?? '', 120),
    'postcode' => clean($in['postcode'] ?? '', 12),
    'city'     => clean($in['city'] ?? '', 80),
    'country'  => clean($in['country'] ?? '', 60),
    'email'    => mb_strtolower(clean($in['email'] ?? '', 254)),
    'year'     => clean($in['year'] ?? '', 20),
];
$errors = [];

if (mb_strlen($f['name']) < 2 || !preg_match('/\p{L}/u', $f['name'])) {
    $errors['name'] = 'Enter your full name.';
}

$dob = DateTimeImmutable::createFromFormat('!Y-m-d', $f['dob'], new DateTimeZone('Europe/Amsterdam'));
if (!$dob || $dob->format('Y-m-d') !== $f['dob']) {
    $errors['dob'] = 'Enter your date of birth.';
} else {
    $age = $dob->diff(new DateTimeImmutable('today', new DateTimeZone('Europe/Amsterdam')))->y;
    if ($dob > new DateTimeImmutable('today') || $age > 100) {
        $errors['dob'] = 'Check your date of birth.';
    } elseif ($age < PREREG_MIN_AGE) {
        $errors['dob'] = 'You need to be ' . PREREG_MIN_AGE . ' or older to pre-register.';
    }
}

if (mb_strlen($f['street']) < 3)   { $errors['street'] = 'Enter your street and house number.'; }
if (mb_strlen($f['postcode']) < 2) { $errors['postcode'] = 'Enter your postcode.'; }
if (mb_strlen($f['city']) < 2)     { $errors['city'] = 'Enter your city.'; }
if (mb_strlen($f['country']) < 2)  { $errors['country'] = 'Enter your country.'; }

if (!filter_var($f['email'], FILTER_VALIDATE_EMAIL)) {
    $errors['email'] = 'Enter a valid email address.';
}
if (!in_array($f['year'], PREREG_YEARS, true)) {
    $errors['year'] = 'Choose the year you came, or are coming, to Eindhoven.';
}
if (($in['consent'] ?? false) !== true) {
    $errors['consent'] = 'Tick the box so we may keep your details.';
}

if ($errors) {
    out(422, ['ok' => false, 'error' => 'Check the fields marked in red.', 'fields' => $errors]);
}

// ── Store ────────────────────────────────────────────────────────────────

$path = data_dir() . '/' . PREREG_FILE;
$fh = @fopen($path, 'c+');
if (!$fh) {
    out(500, ['ok' => false, 'error' => 'We could not save your registration. Please try again later.']);
}
flock($fh, LOCK_EX);

$header = ['submitted_at', 'name', 'date_of_birth', 'street', 'postcode', 'city', 'country', 'email', 'year_of_entry', 'consent'];
$already = false;
$first = fgetcsv($fh, null, ',', '"', '');
if ($first === false) {
    fputcsv($fh, $header, ',', '"', '');
} else {
    $col = array_search('email', $first, true);
    while (($row = fgetcsv($fh, null, ',', '"', '')) !== false) {
        if ($col !== false && isset($row[$col]) && strcasecmp($row[$col], $f['email']) === 0) {
            $already = true;
            break;
        }
    }
}

if (!$already) {
    fseek($fh, 0, SEEK_END);
    $now = new DateTimeImmutable('now', new DateTimeZone('Europe/Amsterdam'));
    fputcsv($fh, array_map('cell', [
        $now->format('Y-m-d H:i:s'),
        $f['name'], $f['dob'], $f['street'], $f['postcode'], $f['city'], $f['country'],
        $f['email'], $f['year'], PREREG_CONSENT,
    ]), ',', '"', '');
    fflush($fh);
}
flock($fh, LOCK_UN);
fclose($fh);
@chmod($path, 0640);

out(200, ['ok' => true, 'already' => $already]);
