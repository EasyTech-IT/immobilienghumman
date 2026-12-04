<?php

/**
 * Datenbankverbindung (PDO / MySQLi)
 * ====================================
 * Gibt ein PDO-Objekt zurück (Singleton-Muster).
 */
require_once __DIR__ . '/config.php';

class DatabaseUnavailableException extends RuntimeException
{
}

function db(): PDO
{
    static $pdo = null;
    if ($pdo === null) {
        $port = defined('DB_PORT') ? DB_PORT : 3306;
        $dsn = 'mysql:host=' . DB_HOST . ';port=' . $port . ';dbname=' . DB_NAME . ';charset=' . DB_CHARSET;
        $options = [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
        ];
        try {
            $pdo = new PDO($dsn, DB_USER, DB_PASS, $options);
        } catch (PDOException $e) {
            error_log('Database connection failed: ' . $e->getMessage());
            http_response_code(503);
            throw new DatabaseUnavailableException('Die Datenbank ist derzeit nicht verfügbar.');
        }
    }
    return $pdo;
}
