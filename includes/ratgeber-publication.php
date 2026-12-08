<?php

function ratgeber_is_published(array $article, ?DateTimeImmutable $now = null, bool $legacy = false): bool
{
    if (!array_key_exists('publish_on', $article) && !array_key_exists('reviewed', $article)) {
        if (!$legacy) {
            error_log('Ratgeber: Freigabe und Veröffentlichungsdatum fehlen.');
        }
        return $legacy;
    }

    if (($article['reviewed'] ?? false) !== true) {
        return false;
    }

    $date = $article['publish_on'] ?? null;
    if (!is_string($date)) {
        error_log('Ratgeber: Freigabedatum fehlt.');
        return false;
    }
    $berlin = new DateTimeZone('Europe/Berlin');
    $publishedAt = DateTimeImmutable::createFromFormat('!Y-m-d H:i', $date . ' 09:00', $berlin);
    if ($publishedAt === false || $publishedAt->format('Y-m-d H:i') !== $date . ' 09:00') {
        error_log('Ratgeber: Ungültiges Freigabedatum.');
        return false;
    }

    return ($now ?? new DateTimeImmutable('now')) >= $publishedAt;
}

function ratgeber_load_published(string $slug, ?DateTimeImmutable $now = null, ?string $directory = null): ?array
{
    if (!preg_match('/^[a-z0-9-]+$/', $slug)) {
        return null;
    }
    $directory = $directory ?? __DIR__ . '/ratgeber-articles';
    $file = $directory . '/' . $slug . '.php';
    if (!is_file($file)) {
        return null;
    }
    $article = require $file;
    if (!is_array($article)) {
        throw new RuntimeException('Ungültiger Ratgeber: ' . $slug);
    }
    $legacySlugs = [
        'baufinanzierung', 'erstimmokaeufer', 'hausverwaltung', 'immobilie-kaufen',
        'immobilie-verkaufen', 'immobilien-steuer', 'immobilienmarkt-rhein-main',
        'kapitalanlage-tipps', 'mietrecht',
    ];
    if (!ratgeber_is_published($article, $now, in_array($slug, $legacySlugs, true))) {
        return null;
    }
    if (isset($article['publish_on'])) {
        foreach (glob($directory . '/*.php') ?: [] as $otherFile) {
            if ($otherFile === $file) {
                continue;
            }
            $other = require $otherFile;
            if (!is_array($other)) {
                throw new RuntimeException('Ungültiger Ratgeber: ' . basename($otherFile));
            }
            if (($other['reviewed'] ?? false) === true && ($other['publish_on'] ?? null) === $article['publish_on']) {
                error_log('Ratgeber: Veröffentlichungsdatum mehrfach vergeben: ' . $article['publish_on']);
                return null;
            }
        }
    }
    return $article;
}
