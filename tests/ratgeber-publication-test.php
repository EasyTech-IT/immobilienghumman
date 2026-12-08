<?php

require_once __DIR__ . '/../includes/ratgeber-publication.php';

function expect_ratgeber(bool $condition, string $message): void
{
    if (!$condition) throw new RuntimeException($message);
}

$winter = ['reviewed' => true, 'publish_on' => '2027-01-15'];
expect_ratgeber(!ratgeber_is_published($winter, new DateTimeImmutable('2027-01-15 07:59:59 UTC')), 'Winter: zu früh sichtbar.');
expect_ratgeber(ratgeber_is_published($winter, new DateTimeImmutable('2027-01-15 08:00:00 UTC')), 'Winter: nicht um 09:00 sichtbar.');
$summer = ['reviewed' => true, 'publish_on' => '2027-07-15'];
expect_ratgeber(!ratgeber_is_published($summer, new DateTimeImmutable('2027-07-15 06:59:59 UTC')), 'Sommer: zu früh sichtbar.');
expect_ratgeber(ratgeber_is_published($summer, new DateTimeImmutable('2027-07-15 07:00:00 UTC')), 'Sommer: nicht um 09:00 sichtbar.');
expect_ratgeber(!ratgeber_is_published(['reviewed' => false, 'publish_on' => '2020-01-01']), 'Entwurf veröffentlicht.');
expect_ratgeber(!ratgeber_is_published(['reviewed' => true, 'publish_on' => '2027-02-30']), 'Ungültiges Datum akzeptiert.');
expect_ratgeber(!ratgeber_is_published([]), 'Neuer Artikel ohne Freigabe veröffentlicht.');
expect_ratgeber(ratgeber_is_published([], null, true), 'Alter Artikel nicht mehr sichtbar.');
expect_ratgeber(ratgeber_load_published('../config') === null, 'Ungültiger Slug akzeptiert.');
expect_ratgeber(ratgeber_load_published('unterlagen-hausverkauf') === null, 'Ungeprüfter Entwurf sichtbar.');
expect_ratgeber(ratgeber_load_published('immobilie-kaufen') !== null, 'Bestehender Artikel fehlt.');

$directory = sys_get_temp_dir() . '/ratgeber-test-' . bin2hex(random_bytes(8));
if (!mkdir($directory, 0700)) throw new RuntimeException('Testverzeichnis konnte nicht erstellt werden.');
$first = $directory . '/eins.php';
$second = $directory . '/zwei.php';
try {
    file_put_contents($first, "<?php return ['reviewed' => true, 'publish_on' => '2027-01-15'];");
    file_put_contents($second, "<?php return ['reviewed' => true, 'publish_on' => '2027-01-15'];");
    $now = new DateTimeImmutable('2027-01-15 08:00:00 UTC');
    expect_ratgeber(ratgeber_load_published('eins', $now, $directory) === null, 'Doppelter Termin veröffentlicht.');
    expect_ratgeber(ratgeber_load_published('zwei', $now, $directory) === null, 'Zweiter doppelter Termin veröffentlicht.');
    file_put_contents($second, "<?php return ['reviewed' => false, 'publish_on' => '2027-01-15'];");
    expect_ratgeber(ratgeber_load_published('eins', $now, $directory) !== null, 'Ungeprüfter Entwurf blockiert Termin.');
} finally {
    if (is_file($first)) unlink($first);
    if (is_file($second)) unlink($second);
    rmdir($directory);
}

ob_start();
require __DIR__ . '/../ratgeber.php';
$overview = ob_get_clean();
$document = new DOMDocument();
expect_ratgeber($document->loadHTML('<?xml encoding="UTF-8">' . $overview, LIBXML_NONET | LIBXML_NOERROR | LIBXML_NOWARNING), 'Ratgeberübersicht nicht lesbar.');
$xpath = new DOMXPath($document);
$cards = $xpath->query('//article[contains(concat(" ", normalize-space(@class), " "), " ratgeber-card ")]');
expect_ratgeber($cards !== false && $cards->length >= 9, 'Bestehende Ratgeberkarten fehlen.');
foreach ($cards as $card) {
    $heading = $xpath->query('./div/h2', $card);
    $links = $xpath->query('.//a[contains(concat(" ", normalize-space(@class), " "), " service-card-link ")]', $card);
    expect_ratgeber($heading !== false && $heading->length === 1 && $links !== false && $links->length === 1, 'Ratgeberkarte ohne Titel oder Artikellink.');
    expect_ratgeber(strpos($links->item(0)->getAttribute('aria-label'), $heading->item(0)->textContent) !== false, 'Artikellink nennt seinen Ratgeber nicht.');
    expect_ratgeber(strpos($links->item(0)->getAttribute('href'), 'unterlagen-hausverkauf') === false, 'Ungeprüfter Entwurf in der Übersicht verlinkt.');
}

echo "Ratgeber-Veröffentlichung: OK\n";
