<?php
require_once __DIR__ . '/_auth_check.php';
require_once __DIR__ . '/../vendor/autoload.php';
require_once __DIR__ . '/../includes/flyer-qr.php';

header('Cache-Control: no-store');
$properties = db()->query("SELECT id, title, location, status FROM properties ORDER BY created_at DESC")->fetchAll();
$rawId = $_GET['id'] ?? null;
$id = filter_var($rawId, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
$hasId = $rawId !== null && $rawId !== '';
$property = null;
if ($hasId && $id === false) {
    http_response_code(400);
}
if ($id !== false && $id !== null && $id > 0) {
    $stmt = db()->prepare('SELECT id, title, slug, type, location, offer_type, price, warm_rent, area, rooms, bathrooms, available_from, features, extra_data, main_image, images, status FROM properties WHERE id = ?');
    $stmt->execute([$id]);
    $property = $stmt->fetch() ?: null;
    if (!$property) {
        http_response_code(404);
    }
}

$images = [];
$qrCode = '';
$propertyUrl = '';
$extra = [];
$features = [];
if ($property) {
    $extra = json_decode((string)($property['extra_data'] ?? ''), true);
    $extra = is_array($extra) ? $extra : [];
    $features = json_decode((string)($property['features'] ?? ''), true);
    $features = is_array($features) ? array_slice(array_filter($features, 'is_string'), 0, 6) : [];
    $slug = trim((string)($property['slug'] ?? ''));
    if ($slug !== '') {
        $propertyUrl = rtrim(SITE_URL, '/') . BASE . '/immobilie/' . rawurlencode($slug);
        $qrCode = flyer_qr_data_uri($propertyUrl);
    }
    $allImages = json_decode((string)($property['images'] ?? ''), true);
    $allImages = is_array($allImages) ? $allImages : [];
    array_unshift($allImages, $property['main_image'] ?? '');
    foreach ($allImages as $image) {
        $url = trim((string)(is_array($image) ? ($image['url'] ?? '') : $image));
        if ($url !== '' && !in_array($url, $images, true)) {
            $images[] = $url;
        }
    }
}
$e = static function ($value): string {
    if (is_array($value) || is_object($value)) {
        $value = '';
    }
    return htmlspecialchars((string)$value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
};
$flyerMoney = static function ($value): string {
    $amount = (float)$value;
    $decimals = $amount === floor($amount) ? 0 : 2;
    return number_format($amount, $decimals, ',', '.') . ' €';
};
$assetVersion = static function (string $path): int {
    return is_file($path) ? (int)filemtime($path) : 1;
};
$activePage = 'flyer';
?>
<!DOCTYPE html>
<html lang="de">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex, nofollow">
    <title>Immobilien-Flyer – Admin</title>
    <link rel="stylesheet" href="<?= $e(BASE) ?>/Montserrat.css">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.2/css/all.min.css" crossorigin="anonymous">
    <link rel="stylesheet" href="<?= $e(BASE) ?>/admin/flyer.css?v=<?= $assetVersion(__DIR__ . '/flyer.css') ?>">
</head>
<body>
<?php require __DIR__ . '/_sidebar.php'; ?>
<main class="main">
    <header class="topbar flyer-topbar"><div class="topbar-title">Immobilien-Flyer</div><a class="btn btn-outline btn-sm" href="<?= $e(BASE) ?>/admin/properties.php">Zu den Immobilien</a></header>
    <div class="content flyer-content">
        <div class="flyer-intro"><div><h1>Ihr Immobilien-Flyer</h1><p>Aus einem Angebot wird ein Flyer für WhatsApp und den Druck. Daten und Bilder können Sie direkt anpassen.</p></div><span class="flyer-intro-badge"><i class="fa fa-wand-magic-sparkles" aria-hidden="true"></i> Flyer-Studio</span></div>
        <form method="get" class="flyer-select">
            <div class="flyer-select-heading"><span class="flyer-select-icon"><i class="fa fa-house" aria-hidden="true"></i></span><div><label for="property">Immobilie auswählen</label><p>Die Angaben werden aus Ihrem Angebot übernommen.</p></div></div>
            <div class="flyer-select-row">
                <select id="property" name="id" required>
                    <option value="">Bitte auswählen</option>
                    <?php foreach ($properties as $item): ?>
                    <option value="<?= (int)$item['id'] ?>" <?= (int)$id === (int)$item['id'] ? 'selected' : '' ?>><?= $e($item['title'] . ' – ' . $item['location'] . ' (' . $item['status'] . ')') ?></option>
                    <?php endforeach; ?>
                </select>
                <button class="btn btn-primary" type="submit">Angebot laden <i class="fa fa-arrow-right" aria-hidden="true"></i></button>
            </div>
        </form>
        <?php if ($hasId && $id === false): ?>
        <p class="flyer-message" role="alert">Die übergebene Immobilien-ID ist ungültig. Bitte wählen Sie ein Angebot aus der Liste.</p>
        <?php elseif ($id && !$property): ?>
        <p class="flyer-message" role="alert">Diese Immobilie wurde nicht gefunden. Bitte wählen Sie ein anderes Angebot.</p>
        <?php elseif (!$properties): ?>
        <p class="flyer-message">Es sind noch keine Immobilien vorhanden.</p>
        <?php elseif ($property): ?>
        <?php if (($property['status'] ?? '') !== 'available'): ?>
        <p class="flyer-message">Dieses Angebot ist derzeit nicht verfügbar. Der QR-Code führt möglicherweise nicht zu einem öffentlich sichtbaren Angebot. Prüfen Sie dies vor der Veröffentlichung.</p>
        <?php endif; ?>
        <?php if (!$qrCode): ?>
        <p class="flyer-message" role="alert">Für diese Immobilie fehlt ein öffentlicher Link. Bitte speichern Sie das Angebot zuerst mit einem gültigen Link.</p>
        <?php endif; ?>
        <div class="flyer-workspace">
            <section class="flyer-editor" aria-labelledby="edit-title">
                <div class="flyer-editor-heading"><div><h2 id="edit-title">Flyer bearbeiten</h2><p>Ihre Änderungen erscheinen direkt in der Vorschau.</p></div><a class="flyer-preview-link" href="#flyer-preview">Zur Vorschau <i class="fa fa-arrow-down" aria-hidden="true"></i></a></div>
                <div class="flyer-section-heading"><h3>Das Angebot</h3><span>Angaben aus der Immobilie</span></div>
                <label for="flyer-title">Überschrift</label>
                <input id="flyer-title" type="text" maxlength="80" value="<?= $e($property['title']) ?>">
                <label for="flyer-description">Kurze Lagebeschreibung <span class="flyer-field-hint">(ohne Straße und Hausnummer)</span></label>
                <textarea id="flyer-description" maxlength="120" rows="3"></textarea>
                <div class="form-row">
                    <div><label for="flyer-property-type">Objektart</label><input id="flyer-property-type" type="text" maxlength="40" value="<?= $e($property['type'] ?? '') ?>"></div>
                    <div><label for="flyer-location">Ort oder Stadtteil</label><input id="flyer-location" type="text" maxlength="50" value="<?= $e($property['location'] ?? '') ?>"></div>
                    <div><label id="flyer-price-label" for="flyer-price"><?= $property['offer_type'] === 'miete' ? 'Kaltmiete / Monat' : ($property['offer_type'] === 'kauf' ? 'Kaufpreis' : 'Preis') ?></label><input id="flyer-price" type="text" maxlength="35" value="<?= $e((float)$property['price'] > 0 ? $flyerMoney($property['price']) : '') ?>"></div>
                    <div id="flyer-warm-price-field" <?= $property['offer_type'] === 'miete' ? '' : 'hidden' ?>><label for="flyer-warm-price">Warmmiete / Monat (optional)</label><input id="flyer-warm-price" type="text" maxlength="35" value="<?= $e((float)($property['warm_rent'] ?? 0) > 0 ? $flyerMoney($property['warm_rent']) : '') ?>"></div>
                    <div><label for="flyer-rooms">Zimmer</label><input id="flyer-rooms" type="text" maxlength="20" value="<?= $e((float)$property['rooms'] > 0 ? rtrim(rtrim(number_format((float)$property['rooms'], 1, ',', ''), '0'), ',') : '') ?>"></div>
                    <div><label for="flyer-area">Fläche in m²</label><input id="flyer-area" type="text" maxlength="20" value="<?= $e((float)$property['area'] > 0 ? rtrim(rtrim(number_format((float)$property['area'], 1, ',', ''), '0'), ',') : '') ?>"></div>
                    <div><label for="flyer-bedrooms">Schlafzimmer</label><input id="flyer-bedrooms" type="text" maxlength="10" value="<?= $e($extra['bedrooms'] ?? '') ?>"></div>
                    <div><label for="flyer-bathrooms">Badezimmer</label><input id="flyer-bathrooms" type="text" maxlength="10" value="<?= $e($property['bathrooms'] ?? '') ?>"></div>
                    <div><label for="flyer-plot">Grundstück in m²</label><input id="flyer-plot" type="text" maxlength="20" value="<?= $e($extra['plot_area'] ?? '') ?>"></div>
                    <div><label for="flyer-year">Baujahr</label><input id="flyer-year" type="text" maxlength="10" value="<?= $e($extra['building_year'] ?? '') ?>"></div>
                    <div><label for="flyer-availability">Verfügbarkeit</label><input id="flyer-availability" type="text" maxlength="35" value="<?= $e($property['available_from'] ?? '') ?>"></div>
                </div>
                <label for="flyer-offer">Angebotsart</label>
                <select id="flyer-offer"><option value="">Keine Angabe</option><option value="Kaufen" <?= $property['offer_type'] === 'kauf' ? 'selected' : '' ?>>Kaufen</option><option value="Mieten" <?= $property['offer_type'] === 'miete' ? 'selected' : '' ?>>Mieten</option></select>
                <label for="flyer-property-status">Status</label>
                <select id="flyer-property-status">
                    <option value="available" <?= $property['status'] === 'available' ? 'selected' : '' ?>>Verfügbar</option>
                    <option value="reserved">Reserviert</option>
                    <option value="sold" <?= $property['status'] === 'sold' ? 'selected' : '' ?>>Verkauft</option>
                    <option value="rented" <?= $property['status'] === 'rented' ? 'selected' : '' ?>>Vermietet</option>
                    <option value="inactive" <?= !in_array($property['status'], ['available', 'sold', 'rented'], true) ? 'selected' : '' ?>>Nicht verfügbar</option>
                </select>
                <label for="flyer-features">Ausstattung <span class="flyer-field-hint">(bis zu sechs Zeilen)</span></label>
                <textarea id="flyer-features" maxlength="300" rows="6"><?= $e(implode("\n", $features)) ?></textarea>
                <fieldset class="flyer-images">
                    <legend>Einblicke in die Immobilie</legend>
                    <div class="flyer-images-heading"><p>Erstes ausgewähltes Bild = Titelbild · bis zu drei Galeriebilder</p><span id="flyer-image-count" aria-live="polite"><?= min(count($images), 4) ?> / 4 ausgewählt</span></div>
                    <div class="flyer-dropzone" id="flyer-dropzone">
                        <i class="fa fa-images" aria-hidden="true"></i>
                        <div><strong>Bilder hier ablegen</strong><span>oder Originaldateien vom Gerät auswählen · JPG, PNG, WebP</span></div>
                        <label class="btn btn-outline btn-sm" for="flyer-image-upload">Dateien auswählen</label>
                        <input id="flyer-image-upload" type="file" accept="image/jpeg,image/png,image/webp" multiple>
                    </div>
                    <p class="flyer-image-note">Bilder werden nur in diesem Flyer verwendet und nicht in der Immobilie gespeichert oder verändert.</p>
                    <?php if (!$images): ?><p class="flyer-image-empty" id="flyer-image-empty">Noch keine Bilder ausgewählt. Fügen Sie Originalbilder hinzu oder lassen Sie den Bildbereich leer.</p><?php endif; ?>
                    <div class="flyer-image-grid" id="flyer-image-grid">
                    <?php foreach ($images as $i => $url): ?>
                        <article class="flyer-image-card" draggable="true">
                            <label class="flyer-image">
                                <input type="checkbox" name="flyer-image" value="<?= $e($url) ?>" <?= $i < 4 ? 'checked' : '' ?>>
                                <img src="<?= $e($url) ?>" alt="Originalbild <?= $i + 1 ?>" loading="lazy">
                                <span class="flyer-image-order">Bild <?= $i + 1 ?></span>
                            </label>
                            <div class="flyer-image-tools">
                                <button type="button" data-photo-action="up" aria-label="Bild nach vorne verschieben" title="Nach vorne"><i class="fa fa-arrow-left" aria-hidden="true"></i></button>
                                <button type="button" data-photo-action="down" aria-label="Bild nach hinten verschieben" title="Nach hinten"><i class="fa fa-arrow-right" aria-hidden="true"></i></button>
                                <button type="button" data-photo-action="remove" aria-label="Bild aus dem Flyer entfernen" title="Aus Flyer entfernen"><i class="fa fa-xmark" aria-hidden="true"></i></button>
                            </div>
                        </article>
                    <?php endforeach; ?>
                    </div>
                </fieldset>
                <div class="flyer-section-heading"><h3>Kontakt &amp; QR-Code</h3><span>Für Interessenten</span></div>
                <div class="form-row">
                    <div><label for="flyer-whatsapp">WhatsApp</label><input id="flyer-whatsapp" type="text" maxlength="30" value="<?= $e(SITE_PHONE) ?>"></div>
                    <div><label for="flyer-phone">Telefon</label><input id="flyer-phone" type="text" maxlength="30" value="<?= $e(SITE_PHONE) ?>"></div>
                    <div><label for="flyer-email">E-Mail</label><input id="flyer-email" type="email" maxlength="60" value="<?= $e(SITE_EMAIL) ?>"></div>
                </div>
                <label for="flyer-site">Webseite</label>
                <input id="flyer-site" type="text" maxlength="80" value="<?= $e(preg_replace('~^https?://~', '', SITE_URL)) ?>">
                <label for="flyer-qr-url">QR-Code-Ziel</label>
                <input id="flyer-qr-url" type="url" maxlength="2048" placeholder="https://beispiel.de/expose" value="<?= $e($propertyUrl) ?>">
                <p class="flyer-qr-note" id="flyer-qr-status" role="status"><?= $propertyUrl ? 'QR-Code führt zum ausgewählten Immobilienangebot.' : 'Ohne URL erscheint ein neutraler QR-Platzhalter.' ?></p>
                <div class="flyer-editor-footer"><p>Änderungen gelten nur für diesen Flyer. Lange Texte werden bei Platzmangel gekürzt.</p><button class="btn btn-outline btn-sm" id="flyer-reset" type="button">Änderungen zurücksetzen</button></div>
            </section>
            <section class="flyer-preview" id="flyer-preview" aria-labelledby="preview-title">
                <div class="flyer-preview-head"><div><h2 id="preview-title">Live-Vorschau</h2><p id="flyer-status" role="status">Vorschau wird erstellt …</p></div>
                    <label for="flyer-format">Format</label>
                    <select id="flyer-format"><option value="a4">Druck · A4</option><option value="status">WhatsApp-Status · 9:16</option></select>
                </div>
                <p id="flyer-error" class="flyer-error" role="alert" hidden></p>
                <div class="flyer-canvas-wrap"><canvas id="flyer-canvas" aria-label="Vorschau des Immobilien-Flyers"></canvas></div>
                <div class="flyer-actions">
                    <button class="btn btn-primary" id="flyer-download" type="button"><i class="fa fa-download" aria-hidden="true"></i> PNG herunterladen</button>
                    <button class="btn btn-outline" id="flyer-print" type="button"><i class="fa fa-print" aria-hidden="true"></i> Drucken / als PDF speichern</button>
                </div>
                <p class="flyer-help">Für A4 „Drucken / als PDF speichern“ wählen. Im Druckdialog können Sie auch „Als PDF speichern“ auswählen.</p>
            </section>
        </div>
        <script id="flyer-config" type="application/json"><?= json_encode(['logo' => BASE . '/assets/expose-logo.png', 'qr' => $qrCode, 'propertyUrl' => $propertyUrl, 'qrEndpoint' => BASE . '/admin/flyer-qr.php', 'csrfToken' => CSRF_TOKEN], JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?></script>
        <script src="<?= $e(BASE) ?>/admin/flyer.js?v=<?= $assetVersion(__DIR__ . '/flyer.js') ?>" defer></script>
        <?php else: ?>
        <div class="flyer-empty"><div class="flyer-empty-icon"><i class="fa fa-image" aria-hidden="true"></i></div><div><h2>Starten Sie mit einem Angebot.</h2><p>Wählen Sie oben eine Immobilie aus. Danach können Sie Bilder und Angaben bearbeiten, die Vorschau prüfen und Ihren Flyer herunterladen.</p><div class="flyer-empty-steps"><span>Immobilie auswählen</span><span>Flyer anpassen</span><span>Herunterladen oder drucken</span></div></div></div>
        <?php endif; ?>
    </div>
</main>
</body>
</html>
