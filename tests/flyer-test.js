const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function element(value = '') {
    return {
        value, checked: false, disabled: false, hidden: true, textContent: '',
        className: '', dataset: {}, files: [], children: [], parent: null,
        handlers: {},
        classList: { add() {}, remove() {}, toggle() {} },
        addEventListener(event, callback) { this.handlers[event] = callback; },
        setAttribute() {},
        append(...children) { children.forEach(child => { child.parent = this; this.children.push(child); }); },
        appendChild(child) { child.parent = this; this.children.push(child); },
        remove() {
            this.removed = true;
            if (this.parent) this.parent.children = this.parent.children.filter(child => child !== this);
        },
        closest(selector) {
            let current = this;
            while (current) {
                if (selector === '.flyer-image-card' && current.className === 'flyer-image-card') return current;
                current = current.parent;
            }
            return this.card || null;
        },
        querySelector(selector) {
            const matches = child => selector.charAt(0) === '.'
                ? child.className === selector.slice(1)
                : child.tagName && child.tagName.toLowerCase() === selector;
            const find = node => {
                for (const child of node.children) {
                    if (matches(child)) return child;
                    const nested = find(child);
                    if (nested) return nested;
                }
                return null;
            };
            if (selector.charAt(0) === '.') return find(this);
            return null;
        }
    };
}

async function main() {
    const ids = {};
    for (const name of ['title', 'subtitle', 'description', 'property-type', 'location', 'price', 'price-label', 'warm-price', 'warm-price-field', 'price-style', 'rooms', 'area', 'bedrooms', 'bathrooms', 'plot', 'year', 'availability', 'offer', 'property-status', 'features', 'whatsapp', 'phone', 'email', 'site', 'qr-url', 'cta-kicker', 'cta-title', 'cta-description', 'qr-title', 'qr-hint', 'qr-caption', 'qr-status', 'error', 'download', 'print', 'format', 'status', 'image-count', 'reset', 'image-upload', 'dropzone']) {
        ids['flyer-' + name] = element();
    }
    ids['flyer-cta-kicker'].value = 'JETZT BESICHTIGUNG ANFRAGEN';
    ids['flyer-cta-title'].value = 'Interesse an dieser Immobilie?';
    ids['flyer-cta-description'].value = 'Scannen Sie den QR-Code für weitere Bilder, Grundrisse und das vollständige Online-Exposé.';
    ids['flyer-qr-title'].value = 'Kamera öffnen';
    ids['flyer-qr-hint'].value = 'QR-Code scannen';
    ids['flyer-qr-caption'].value = 'Exposé ansehen';
    ids['flyer-format'].value = 'status';
    ids['flyer-offer'].value = 'Kaufen';
    ids['flyer-property-status'].value = 'available';
    ids['flyer-price-style'].value = 'card';
    ids['flyer-qr-url'].value = 'https://example.test/immobilie/test';
    ids['flyer-config'] = { textContent: JSON.stringify({ logo: '/logo.png', qr: 'data:image/svg+xml;base64,PHN2Zy8+', propertyUrl: 'https://example.test/immobilie/test', qrEndpoint: '/admin/flyer-qr.php', csrfToken: 'test-token' }) };
    const drawnText = [];
    const drawnTextStyles = [];
    const drawnTextPositions = [];
    const outlinedText = [];
    const drawnImages = [];
    const drawImageFilters = [];
    const strokedPaths = [];
    const gradients = [];
    let currentPath = [];
    const context2d = new Proxy({
        measureText: text => ({ width: text.length * 7 }),
        createLinearGradient: (...coordinates) => {
            const gradient = { coordinates, stops: [], addColorStop(offset, color) { this.stops.push({ offset, color }); } };
            gradients.push(gradient);
            return gradient;
        },
        fillText: (text, x, y) => {
            drawnText.push(text);
            drawnTextStyles.push({ text, font: context2d.font, color: context2d.fillStyle });
            drawnTextPositions.push({ text, x, y });
        },
        strokeText: text => outlinedText.push({ text, color: context2d.strokeStyle }),
        drawImage: (...args) => {
            drawnImages.push(args);
            drawImageFilters.push(context2d.filter);
        },
        beginPath: () => { currentPath = []; },
        moveTo: (...args) => currentPath.push({ method: 'moveTo', args }),
        lineTo: (...args) => currentPath.push({ method: 'lineTo', args }),
        arc: (...args) => currentPath.push({ method: 'arc', args }),
        quadraticCurveTo: (...args) => currentPath.push({ method: 'quadraticCurveTo', args }),
        bezierCurveTo: (...args) => currentPath.push({ method: 'bezierCurveTo', args }),
        rect: (...args) => currentPath.push({ method: 'rect', args }),
        roundRect: (...args) => currentPath.push({ method: 'roundRect', args }),
        stroke: () => strokedPaths.push({ color: context2d.strokeStyle, path: currentPath.slice() })
    }, {
        get(target, prop) { return prop in target ? target[prop] : () => {}; },
        set(target, prop, value) { target[prop] = value; return true; }
    });
    context2d.filter = 'none';
    const canvas = ids['flyer-canvas'] = { getContext: () => context2d };
    const images = Array.from({ length: 5 }, (_, i) => {
        const input = Object.assign(element(i === 4 ? '/broken' : '/image' + i), { checked: i < 4 });
        const card = element();
        const image = Object.assign(element(), { alt: 'Originalbild ' + (i + 1) });
        const order = element();
        card.querySelector = selector => selector === 'img' ? image : selector === '.flyer-image-order' ? order : null;
        input.card = card;
        return input;
    });
    const photoGrid = Object.assign(element(), {
        children: images.map(input => input.card),
        querySelectorAll: () => images,
        appendChild(child) {
            if (child.parent) child.parent.children = child.parent.children.filter(item => item !== child);
            child.parent = this;
            this.children.push(child);
        },
        contains: () => false
    });
    images.forEach(input => { input.card.parent = photoGrid; });
    ids['flyer-image-grid'] = photoGrid;
    ids['flyer-image-empty'] = null;
    class Image {
        constructor() { this.width = 100; this.height = 100; }
        set src(url) {
            this.url = url;
            if (url === '/image0') { this.width = 300; this.height = 100; }
            queueMicrotask(() => url === '/broken' ? this.onerror() : this.onload());
        }
    }
    const document = {
        getElementById: id => ids[id],
        querySelectorAll: () => images,
        createElement: tag => Object.assign(element(), { tagName: tag.toUpperCase() })
    };
    let confirmReset = false;
    const window = { print() {}, confirm: () => confirmReset, setTimeout, clearTimeout };
    const requests = [];
    const revokedUrls = [];
    function TestURL(...args) { return new URL(...args); }
    TestURL.createObjectURL = () => 'blob:flyer-test';
    TestURL.revokeObjectURL = url => revokedUrls.push(url);
    const fetch = async (endpoint, options) => {
        requests.push({ endpoint, options });
        return { ok: true, json: async () => ({ dataUri: 'data:image/svg+xml;base64,PHN2Zy8+' }) };
    };
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'admin', 'flyer.js'), 'utf8'), {
        document, Image, setTimeout, URL: TestURL, URLSearchParams, window, fetch
    });
    const flush = () => new Promise(resolve => setImmediate(resolve));
    await flush();
    assert.deepStrictEqual([canvas.width, canvas.height], [1080, 1920]);
    assert.strictEqual(ids['flyer-download'].disabled, false);
    assert.ok(!drawnText.includes('Auf Anfrage'));
    assert.ok(!drawnText.includes('Immobilienangebot'));
    const qrCardX = 25 + 1030 - (102 * 1920 / 1528 + 24) - 26;
    const qrArrow = strokedPaths.find(({ color, path }) => color === '#2877d5' && path.length === 5);
    assert.ok(qrArrow);
    assert.ok(qrArrow.path[1].args[0] < qrCardX, 'Pfeil darf nicht unter dem QR-Kasten verschwinden');
    for (const emptyFact of ['Wohnfläche', 'Zimmer', 'Verfügbarkeit', 'Baujahr']) {
        assert.ok(!drawnText.includes(emptyFact), emptyFact + ' darf ohne Wert nicht erscheinen');
    }
    const heroImage = drawnImages.find(args => args.length === 9 && args[0].url === '/image0');
    assert.ok(heroImage);
    assert.ok(heroImage[1] > (heroImage[0].width - heroImage[3]) / 2, 'Hauptbild soll den Bildausschnitt nach rechts verschieben');
    const heroGradient = gradients.find(gradient => gradient.coordinates[0] === 25 && gradient.coordinates[2] === 1055 && gradient.coordinates[1] === gradient.coordinates[3]);
    assert.ok(heroGradient);
    assert.ok(heroGradient.stops.some(stop => stop.offset === 0.27 && stop.color.endsWith('.98)')));
    assert.ok(heroGradient.stops.some(stop => stop.offset === 0.44 && stop.color.endsWith('.8)')), 'Textbereich soll auch ohne Schatten lesbar bleiben');
    assert.ok(heroGradient.stops.some(stop => Math.abs(stop.offset - 0.58) < 0.001 && stop.color.endsWith(',0)')), 'Bild muss rechts nach dem Übergang vollständig sichtbar sein');

    images[4].checked = true;
    images[4].handlers.change();
    assert.strictEqual(images[4].checked, false);
    assert.match(ids['flyer-error'].textContent, /maximal vier/);

    images[0].checked = false;
    images[0].handlers.change();
    assert.strictEqual(ids['flyer-image-count'].textContent, '3 / 4');
    images[4].checked = true;
    images[4].handlers.change();
    await flush();
    assert.strictEqual(ids['flyer-download'].disabled, true);
    assert.match(ids['flyer-error'].textContent, /nicht geladen/);
    images[4].checked = false;
    images[4].handlers.change();
    ids['flyer-format'].value = 'a4';
    ids['flyer-format'].handlers.change();
    await flush();
    assert.deepStrictEqual([canvas.width, canvas.height], [2480, 3508]);
    assert.strictEqual(ids['flyer-download'].disabled, false);
    assert.strictEqual(ids['flyer-error'].hidden, true);

    ids['flyer-features'].value = 'Eins\nZwei\nDrei\nVier\nFünf\nSechs\nSieben';
    ids['flyer-features'].handlers.input();
    await flush();
    assert.strictEqual(ids['flyer-download'].disabled, true);
    assert.match(ids['flyer-error'].textContent, /höchstens sechs Ausstattungsmerkmale/);
    ids['flyer-features'].value = 'Eins\nZwei\nDrei\nVier\nFünf\nSechs';
    ids['flyer-year'].value = '1998';
    ids['flyer-availability'].value = 'Sofort';
    ids['flyer-bedrooms'].value = '3';
    ids['flyer-bathrooms'].value = '2';
    ids['flyer-plot'].value = '520';
    ids['flyer-description'].value = 'Moderne, helle Wohnung mit großem Balkon in ruhiger Lage.';
    ids['flyer-email'].value = 'info@example.test';
    ids['flyer-whatsapp'].value = '+49 160 5551234';
    ids['flyer-phone'].value = '0160 98787878';
    ids['flyer-site'].value = 'example.test';
    ids['flyer-property-type'].value = 'Einfamilienhaus';
    ids['flyer-price'].value = '450.000 €';
    drawnText.length = 0;
    drawnTextStyles.length = 0;
    ids['flyer-features'].handlers.input();
    await flush();
    assert.strictEqual(ids['flyer-download'].disabled, false);
    for (const text of ['Sechs', '1998', 'Sofort', 'info@example.test', '+49 160 5551234', '0160 98787878', 'example.test', 'Exposé ansehen', '450.000 €', 'JETZT BESICHTIGUNG ANFRAGEN', 'Interesse an dieser Immobilie?', 'Kamera öffnen', 'QR-Code scannen']) {
        assert.ok(drawnText.includes(text), text + ' fehlt im Flyer');
    }
    const featurePositions = new Map(drawnTextPositions.map(position => [position.text, position]));
    for (const [left, right] of [['Eins', 'Zwei'], ['Drei', 'Vier'], ['Fünf', 'Sechs']]) {
        assert.ok(featurePositions.get(left).x < featurePositions.get(right).x);
        assert.strictEqual(featurePositions.get(left).y, featurePositions.get(right).y);
    }
    ids['flyer-features'].value = 'Eins\nZwei\nDrei\nVier\nFünf';
    drawnTextPositions.length = 0;
    ids['flyer-features'].handlers.input();
    await flush();
    const oddFeatures = new Map(drawnTextPositions.map(position => [position.text, position]));
    assert.strictEqual(oddFeatures.get('Fünf').x, (oddFeatures.get('Eins').x + oddFeatures.get('Zwei').x) / 2, 'Einzelnes Merkmal soll mittig stehen');
    ids['flyer-features'].value = 'Eins\nZwei\nDrei\nVier\nFünf\nSechs';
    drawnText.length = 0;
    ids['flyer-features'].handlers.input();
    await flush();
    const descriptionPosition = drawnTextPositions.find(position => position.text.indexOf('Moderne, helle Wohnung') === 0);
    assert.ok(descriptionPosition && Number.isFinite(descriptionPosition.y), 'Lagebeschreibung muss unter den Objektdetails gerendert werden');
    assert.ok(drawnText.join(' ').includes('Scannen Sie den QR-Code für weitere Bilder'));
    for (const detail of ['3 Schlafzimmer', '2 Badezimmer', '520 m² Grundstück', 'Moderne, helle Wohnung']) {
        assert.ok(drawnText.join(' ').includes(detail), detail + ' fehlt im Objektbereich');
    }
    assert.strictEqual(drawnText.filter(text => text === 'info@example.test').length, 1);
    assert.strictEqual(drawnText.filter(text => text === '0160 98787878').length, 1);
    assert.strictEqual(drawnText.filter(text => text === 'example.test').length, 1);
    assert.strictEqual(drawnText.filter(text => text === '+49 160 5551234').length, 1);
    for (const label of ['E-MAIL', 'TELEFON', 'WHATSAPP', 'WEBSITE']) {
        assert.ok(drawnText.includes(label), label + ' fehlt im Kontakt-Footer');
    }
    assert.strictEqual(ids['flyer-warm-price-field'].hidden, true);
    const purchasePriceFont = drawnTextStyles.find(entry => entry.text === '450.000 €').font;
    assert.ok(parseInt(purchasePriceFont.match(/(\d+)px/)[1], 10) >= 33);
    assert.ok(drawImageFilters.some(filter => typeof filter === 'string' && filter.indexOf('blur(') === 0), 'Preisfläche soll den Bildhintergrund weichzeichnen');
    assert.ok(!drawnText.includes('Ghumman'));

    ids['flyer-title'].value = 'Ein schöner Ort';
    ids['flyer-subtitle'].value = 'Wohnen mit Ausblick';
    ids['flyer-cta-kicker'].value = 'JETZT ANFRAGEN';
    ids['flyer-cta-title'].value = 'Termin vereinbaren';
    ids['flyer-cta-description'].value = 'Alle Bilder online entdecken.';
    ids['flyer-qr-title'].value = 'Jetzt ansehen';
    ids['flyer-qr-hint'].value = 'Code öffnen';
    ids['flyer-qr-caption'].value = 'Mehr erfahren';
    drawnText.length = 0;
    drawnTextStyles.length = 0;
    drawnTextPositions.length = 0;
    ids['flyer-subtitle'].handlers.input();
    await flush();
    for (const text of ['Ein schöner Ort', 'Wohnen mit Ausblick', 'JETZT ANFRAGEN', 'Termin vereinbaren', 'Alle Bilder online entdecken.', 'Jetzt ansehen', 'Code öffnen', 'Mehr erfahren']) {
        assert.ok(drawnText.includes(text), text + ' fehlt nach Bearbeitung');
    }
    const titlePosition = drawnTextPositions.find(entry => entry.text === 'Ein schöner Ort');
    const subtitlePosition = drawnTextPositions.find(entry => entry.text === 'Wohnen mit Ausblick');
    assert.ok(subtitlePosition.y > titlePosition.y, 'Untertitel muss unter der Überschrift stehen');
    assert.ok(titlePosition.x + 7 * titlePosition.text.length <= 628, 'Überschrift bleibt im Textbereich');
    assert.ok(subtitlePosition.x + 7 * subtitlePosition.text.length <= 478, 'Untertitel bleibt im Textbereich');
    assert.strictEqual(drawnTextStyles.find(entry => entry.text === 'Ein schöner Ort').color, '#061d4b');
    assert.strictEqual(drawnTextStyles.find(entry => entry.text === 'Wohnen mit Ausblick').color, '#0c2d55');
    ids['flyer-title'].value = 'Neues Lebensgefühl: Erstbezug in Altenstadt mit großem Garten und viel Platz';
    ids['flyer-subtitle'].value = 'Moderne Wohnung mit großem Balkon und weitem Ausblick';
    drawnText.length = 0;
    drawnTextPositions.length = 0;
    outlinedText.length = 0;
    ids['flyer-subtitle'].handlers.input();
    await flush();
    assert.strictEqual(ids['flyer-download'].disabled, false);
    const wrappedTitle = drawnTextPositions.filter(entry => entry.text === ids['flyer-title'].value);
    const wrappedSubtitle = drawnTextPositions.find(entry => entry.text === 'Moderne Wohnung mit großem Balkon und weitem Ausblick');
    assert.strictEqual(wrappedTitle.length, 1, 'Breite Überschrift soll unnötige Umbrüche vermeiden');
    assert.ok(wrappedSubtitle);
    assert.ok(wrappedTitle.some(entry => entry.x + 7 * entry.text.length > 478), 'Überschrift soll über den bisherigen Textbereich reichen');
    assert.ok(wrappedSubtitle.x + 7 * wrappedSubtitle.text.length > 416, 'Untertitel soll über den blauen Übergang ins Bild reichen');
    assert.ok(!outlinedText.some(entry => wrappedTitle.some(title => title.text === entry.text) || entry.text === wrappedSubtitle.text), 'Hero-Texte dürfen keine Kontur erhalten');
    assert.ok(wrappedSubtitle.y > Math.max(...wrappedTitle.map(entry => entry.y)), 'Untertitel darf den mehrzeiligen Titel nicht überlappen');
    const originalMeasureText = context2d.measureText;
    context2d.measureText = text => ({ width: text.length * parseFloat(context2d.font.match(/([\d.]+)px/)[1]) * 0.52 });
    ids['flyer-title'].value = Array(26).fill('Haus').join(' ');
    for (const format of ['a4', 'status']) {
        ids['flyer-format'].value = format;
        drawnTextStyles.length = 0;
        gradients.length = 0;
        ids['flyer-format'].handlers.change();
        await flush();
        assert.strictEqual(ids['flyer-download'].disabled, false);
        const titleLines = drawnTextStyles.filter(entry => entry.color === '#061d4b');
        assert.ok(titleLines.length >= 2 && titleLines.length <= 3, format + ': maximal drei Titelzeilen');
        assert.strictEqual(titleLines.map(entry => entry.text).join(' '), ids['flyer-title'].value);
        const fontSize = parseFloat(titleLines[0].font.match(/([\d.]+)px/)[1]);
        assert.ok(fontSize < (format === 'a4' ? 38 : 48), format + ': lange Überschrift wird verkleinert');
        const titleRight = 58 + Math.max(...titleLines.map(entry => entry.text.length * fontSize * 0.52));
        const gradient = gradients.find(item => item.coordinates[0] === 25 && item.coordinates[2] === 1055 && item.coordinates[1] === item.coordinates[3]);
        const readableStop = gradient.stops.find(stop => stop.color.endsWith('.8)'));
        assert.ok(25 + 1030 * readableStop.offset >= titleRight - 0.001, format + ': Übergang schützt die gesamte Überschrift');
    }
    context2d.measureText = originalMeasureText;
    ids['flyer-format'].value = 'a4';
    ids['flyer-title'].value = Array(280).fill('Haus').join(' ');
    ids['flyer-format'].handlers.change();
    await flush();
    assert.strictEqual(ids['flyer-download'].disabled, true, 'Mehr als drei Titelzeilen müssen abgelehnt werden');
    assert.match(ids['flyer-error'].textContent, /Überschrift oder Untertitel/);
    ids['flyer-title'].value = 'W'.repeat(100);
    ids['flyer-title'].handlers.input();
    await flush();
    assert.strictEqual(ids['flyer-download'].disabled, true);
    assert.match(ids['flyer-error'].textContent, /Überschrift oder Untertitel/);
    ids['flyer-title'].value = 'Ein schöner Ort';
    ids['flyer-subtitle'].value = 'Wohnen mit Ausblick';
    ids['flyer-qr-title'].value = 'x'.repeat(40);
    ids['flyer-qr-title'].handlers.input();
    await flush();
    assert.strictEqual(ids['flyer-download'].disabled, true);
    assert.match(ids['flyer-error'].textContent, /QR-Überschrift/);
    ids['flyer-qr-title'].value = 'Jetzt ansehen';
    ids['flyer-qr-title'].handlers.input();
    await flush();
    ids['flyer-qr-hint'].value = '';
    drawnText.length = 0;
    ids['flyer-qr-hint'].handlers.input();
    await flush();
    assert.ok(!drawnText.includes('QR-Code scannen'), 'Leerer QR-Hinweis darf nicht durch den Standardtext ersetzt werden');
    ids['flyer-qr-hint'].value = 'Code öffnen';
    ids['flyer-qr-hint'].handlers.input();
    await flush();

    ids['flyer-offer'].value = 'Mieten';
    ids['flyer-price'].value = '950 €';
    ids['flyer-warm-price'].value = '1.250 €';
    drawnText.length = 0;
    drawnTextStyles.length = 0;
    ids['flyer-offer'].handlers.change();
    await flush();
    assert.strictEqual(ids['flyer-price-label'].textContent, 'Kaltmiete / Monat');
    assert.strictEqual(ids['flyer-warm-price-field'].hidden, false);
    for (const text of ['MIETE PRO MONAT', 'Kaltmiete', 'Warmmiete', '950 €', '1.250 €']) {
        assert.ok(drawnText.includes(text), text + ' fehlt bei der Mietpreis-Anzeige');
    }
    const rentPriceFont = drawnTextStyles.find(entry => entry.text === '950 €').font;
    assert.ok(parseInt(rentPriceFont.match(/(\d+)px/)[1], 10) >= 28);

    ids['flyer-price-style'].value = 'pill';
    drawnText.length = 0;
    ids['flyer-price-style'].handlers.input();
    await flush();
    assert.ok(drawnText.includes('Kaltmiete 950 €  ·  Warmmiete 1.250 €'));
    ids['flyer-price-style'].value = 'card';
    ids['flyer-price-style'].handlers.input();
    await flush();

    ids['flyer-price'].value = '';
    drawnText.length = 0;
    ids['flyer-price'].handlers.input();
    await flush();
    assert.ok(drawnText.includes('WARMMIETE / MONAT'));
    assert.ok(!drawnText.includes('KALTMIETE / MONAT'));

    ids['flyer-offer'].value = 'Kaufen';
    drawnText.length = 0;
    ids['flyer-offer'].handlers.change();
    await flush();
    assert.strictEqual(ids['flyer-warm-price-field'].hidden, true);
    assert.ok(!drawnText.includes('WARMMIETE / MONAT'));

    ids['flyer-whatsapp'].value = '0160-98787878';
    drawnText.length = 0;
    strokedPaths.length = 0;
    ids['flyer-whatsapp'].handlers.input();
    await flush();
    assert.strictEqual(drawnText.filter(text => text === '0160 98787878').length, 1);
    const duplicateFooterPhoneIcons = strokedPaths.filter(({ path }) => path.some(segment =>
        segment.method === 'quadraticCurveTo' &&
        segment.args[2] > 400 && segment.args[2] < 430 &&
        segment.args[3] > 1400
    ));
    assert.strictEqual(duplicateFooterPhoneIcons.length, 0);
    assert.ok(strokedPaths.some(({ color, path }) =>
        color === '#184e77' &&
        path.some(segment => segment.method === 'moveTo' && segment.args[0] === 8 && segment.args[1] === 7) &&
        !path.some(segment => segment.method === 'arc')
    ), 'Die gemeinsame Kontaktzeile muss ein Telefon-Icon anzeigen');
    ids['flyer-whatsapp'].value = '+49 160 5551234';
    strokedPaths.length = 0;
    ids['flyer-whatsapp'].handlers.input();
    await flush();
    assert.strictEqual(strokedPaths.filter(({ color, path }) =>
        color === '#184e77' &&
        path.some(segment => segment.method === 'moveTo' && segment.args[0] === 8 && segment.args[1] === 7) &&
        !path.some(segment => segment.method === 'arc')
    ).length, 2, 'Telefon und WhatsApp sollen je ein Telefon-Icon anzeigen');

    ids['flyer-property-status'].value = 'sold';
    drawnText.length = 0;
    ids['flyer-property-status'].handlers.input();
    await flush();
    assert.ok(drawnText.includes('VERKAUFT'));
    assert.ok(!drawnText.includes('ZU VERKAUFEN'));

    ids['flyer-site'].value = 'x'.repeat(150);
    ids['flyer-site'].handlers.input();
    await flush();
    assert.strictEqual(ids['flyer-download'].disabled, true);
    assert.match(ids['flyer-error'].textContent, /Website ist zu lang/);
    ids['flyer-site'].value = 'example.test';
    ids['flyer-site'].handlers.input();
    await flush();
    assert.strictEqual(ids['flyer-download'].disabled, false);

    ids['flyer-title'].value = 'Geändert';
    ids['flyer-reset'].handlers.click();
    assert.strictEqual(ids['flyer-title'].value, 'Geändert');
    const initialCards = photoGrid.children.slice();
    ids['flyer-image-upload'].files = [{ name: 'uploaded.jpg', type: 'image/jpeg', size: 1024 }];
    ids['flyer-image-upload'].handlers.change();
    await flush();
    const localCard = photoGrid.children.find(card => !initialCards.includes(card));
    assert.ok(localCard);
    assert.strictEqual(photoGrid.children.length, 6);
    confirmReset = true;
    ids['flyer-reset'].handlers.click();
    await flush();
    assert.strictEqual(ids['flyer-title'].value, '');
    assert.strictEqual(ids['flyer-subtitle'].value, '');
    assert.strictEqual(ids['flyer-cta-title'].value, 'Interesse an dieser Immobilie?');
    assert.strictEqual(ids['flyer-qr-hint'].value, 'QR-Code scannen');
    assert.strictEqual(ids['flyer-image-count'].textContent, '4 / 4');
    assert.strictEqual(ids['flyer-status'].textContent, 'Aktuell · Änderungen werden live angezeigt');
    assert.strictEqual(localCard.removed, true);
    assert.strictEqual(photoGrid.children.length, 5);
    assert.deepStrictEqual(revokedUrls, ['blob:flyer-test']);

    ids['flyer-qr-url'].value = 'https://example.test/neues-expose';
    ids['flyer-qr-url'].handlers.input();
    await new Promise(resolve => setTimeout(resolve, 400));
    await flush();
    assert.strictEqual(requests.length, 1);
    assert.match(requests[0].options.body.toString(), /csrf_token=test-token/);
    assert.strictEqual(ids['flyer-download'].disabled, false);

    ids['flyer-qr-url'].value = '';
    ids['flyer-qr-url'].handlers.input();
    await new Promise(resolve => setTimeout(resolve, 400));
    await flush();
    assert.strictEqual(ids['flyer-qr-status'].textContent, 'Keine URL – der Flyer erhält einen neutralen Platzhalter.');
    assert.ok(drawnText.includes('QR-Code'));
    assert.strictEqual(ids['flyer-download'].disabled, false);

    ids['flyer-config'].textContent = JSON.stringify({ logo: '/logo.png', qr: '', propertyUrl: '', qrEndpoint: '/admin/flyer-qr.php', csrfToken: 'test-token' });
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'admin', 'flyer.js'), 'utf8'), {
        document, Image, setTimeout, URL: TestURL, URLSearchParams, window, fetch
    });
    await flush();
    assert.strictEqual(ids['flyer-download'].disabled, false);
    assert.strictEqual(ids['flyer-qr-status'].textContent, 'Keine URL – der Flyer erhält einen neutralen Platzhalter.');
    console.log('Flyer tests passed.');
}

main().catch(error => { console.error(error); process.exitCode = 1; });
