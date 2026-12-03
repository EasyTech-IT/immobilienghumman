<?php
require_once __DIR__ . '/_auth_check.php';
require_once __DIR__ . '/../vendor/autoload.php';
require_once __DIR__ . '/../includes/flyer-qr.php';

header('Cache-Control: no-store');
header('Content-Type: application/json; charset=utf-8');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['error' => 'Für den QR-Code ist eine POST-Anfrage erforderlich.']);
    exit;
}

if (!csrf_verify((string)($_POST['csrf_token'] ?? ''))) {
    http_response_code(403);
    echo json_encode(['error' => 'Sitzung abgelaufen. Bitte laden Sie den Flyer-Editor neu.']);
    exit;
}

$url = trim((string)($_POST['url'] ?? ''));
if (!flyer_qr_url_is_valid($url)) {
    http_response_code(422);
    echo json_encode(['error' => 'Bitte geben Sie eine gültige HTTP- oder HTTPS-Adresse ein.']);
    exit;
}

echo json_encode(
    ['dataUri' => flyer_qr_data_uri($url)],
    JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_SLASHES
);
