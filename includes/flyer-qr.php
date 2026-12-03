<?php

function flyer_qr_url_is_valid(string $url): bool
{
    if ($url === '' || strlen($url) > 2048 || filter_var($url, FILTER_VALIDATE_URL) === false) {
        return false;
    }

    $scheme = strtolower((string)parse_url($url, PHP_URL_SCHEME));
    $host = parse_url($url, PHP_URL_HOST);

    return in_array($scheme, ['http', 'https'], true) && is_string($host) && $host !== '';
}

function flyer_qr_data_uri(string $url): string
{
    if (!flyer_qr_url_is_valid($url)) {
        throw new InvalidArgumentException('Bitte geben Sie eine gültige HTTP- oder HTTPS-Adresse ein.');
    }

    return (new \chillerlan\QRCode\QRCode(new \chillerlan\QRCode\QROptions([
        'outputType' => \chillerlan\QRCode\QRCode::OUTPUT_MARKUP_SVG,
        'eccLevel' => \chillerlan\QRCode\QRCode::ECC_M,
    ])))->render($url);
}
