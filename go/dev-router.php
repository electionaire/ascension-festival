<?php
// dev-router.php — mimics .htaccess for the PHP dev server only:
//   php -S 127.0.0.1:8088 -t go go/dev-router.php
// Blocked on the live server (.htaccess).
if (PHP_SAPI !== 'cli-server') {
    http_response_code(404);
    exit;
}
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if (preg_match('#^/api/(e|stock|pretix)$#', $path, $m)) {
    require __DIR__ . '/api/' . $m[1] . '.php';
    return true;
}
if (preg_match('#^/api/lib\.php$|^/config\.|^/dev-router\.php$#', $path)) {
    http_response_code(403);
    return true;
}
return false;
