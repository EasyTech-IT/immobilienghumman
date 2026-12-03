<?php
require_once __DIR__ . '/../vendor/autoload.php';
require_once __DIR__ . '/../includes/flyer-qr.php';

$valid = 'https://www.immobilienghumman.de/immobilie/test';
if (!flyer_qr_url_is_valid($valid)) {
    throw new RuntimeException('Eine gültige HTTPS-Adresse wurde abgelehnt.');
}

$dataUri = flyer_qr_data_uri($valid);
if (strpos($dataUri, 'data:image/svg+xml;base64,') !== 0) {
    throw new RuntimeException('Für die gültige Adresse wurde kein SVG-QR-Code erzeugt.');
}
$svg = base64_decode(substr($dataUri, strpos($dataUri, ',') + 1), true);
if (!is_string($svg) || strpos($svg, '<svg') === false || strpos($svg, '<path') === false) {
    throw new RuntimeException('Der SVG-QR-Code enthält keine Bilddaten.');
}

foreach (['', '/relative/path', 'javascript:alert(1)', 'ftp://example.test/file'] as $invalid) {
    if (flyer_qr_url_is_valid($invalid)) {
        throw new RuntimeException('Ungültige QR-Adresse wurde akzeptiert: ' . $invalid);
    }
}

if (flyer_qr_url_is_valid('https://example.test/' . str_repeat('x', 2050))) {
    throw new RuntimeException('Eine QR-Adresse über dem Größenlimit wurde akzeptiert.');
}

echo "Flyer QR tests passed.\n";
