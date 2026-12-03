const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function element(value = '') {
    return {
        value, checked: false, disabled: false, hidden: true, textContent: '',
        handlers: {},
        addEventListener(event, callback) { this.handlers[event] = callback; }
    };
}

async function main() {
    const ids = {};
    for (const name of ['title', 'description', 'location', 'price', 'rooms', 'area', 'bedrooms', 'bathrooms', 'plot', 'year', 'availability', 'offer', 'property-status', 'features', 'whatsapp', 'phone', 'email', 'site', 'error', 'download', 'print', 'format', 'status', 'image-count', 'reset']) {
        ids['flyer-' + name] = element();
    }
    ids['flyer-format'].value = 'status';
    ids['flyer-offer'].value = 'Kaufen';
    ids['flyer-property-status'].value = 'available';
    ids['flyer-config'] = { textContent: JSON.stringify({ logo: '/logo.png', qr: '/qr.svg', propertyUrl: 'https://example.test/immobilie/test' }) };
    const drawnText = [];
    const context2d = new Proxy({ measureText: text => ({ width: text.length * 10 }), fillText: text => drawnText.push(text) }, {
        get(target, prop) { return prop in target ? target[prop] : () => {}; },
        set(target, prop, value) { target[prop] = value; return true; }
    });
    const canvas = ids['flyer-canvas'] = { getContext: () => context2d };
    const images = Array.from({ length: 5 }, (_, i) => Object.assign(element('/image' + i), { checked: i < 4 }));
    class Image {
        constructor() { this.width = 100; this.height = 100; }
        set src(url) { queueMicrotask(() => url === '/broken' ? this.onerror() : this.onload()); }
    }
    const document = {
        getElementById: id => ids[id],
        querySelectorAll: () => images
    };
    let confirmReset = false;
    const window = { print() {}, confirm: () => confirmReset };
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'admin', 'flyer.js'), 'utf8'), {
        document, Image, setTimeout, URL, window
    });
    const flush = () => new Promise(resolve => setImmediate(resolve));
    await flush();
    assert.deepStrictEqual([canvas.width, canvas.height], [1080, 1920]);
    assert.strictEqual(ids['flyer-download'].disabled, false);

    images[4].checked = true;
    images[4].handlers.change();
    assert.strictEqual(images[4].checked, false);
    assert.match(ids['flyer-error'].textContent, /höchstens vier/);

    images[0].checked = false;
    images[0].handlers.change();
    assert.strictEqual(ids['flyer-image-count'].textContent, '3 / 4 ausgewählt');
    images[4].value = '/broken';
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
    ids['flyer-email'].value = 'info@example.test';
    ids['flyer-site'].value = 'example.test';
    drawnText.length = 0;
    ids['flyer-features'].handlers.input();
    await flush();
    assert.strictEqual(ids['flyer-download'].disabled, false);
    for (const text of ['Sechs', '1998', 'Sofort', 'info@example.test', 'example.test', 'Exposé ansehen']) {
        assert.ok(drawnText.includes(text), text + ' fehlt im Flyer');
    }

    ids['flyer-property-status'].value = 'sold';
    drawnText.length = 0;
    ids['flyer-property-status'].handlers.input();
    await flush();
    assert.ok(drawnText.includes('VERKAUFT'));
    assert.ok(!drawnText.includes('ZU VERKAUFEN'));

    ids['flyer-site'].value = 'x'.repeat(80);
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
    confirmReset = true;
    ids['flyer-reset'].handlers.click();
    await flush();
    assert.strictEqual(ids['flyer-title'].value, '');
    assert.strictEqual(ids['flyer-image-count'].textContent, '4 / 4 ausgewählt');
    assert.strictEqual(ids['flyer-status'].textContent, 'Aktuell · Änderungen werden direkt angezeigt');

    ids['flyer-config'].textContent = JSON.stringify({ logo: '/logo.png', qr: '', propertyUrl: '' });
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'admin', 'flyer.js'), 'utf8'), {
        document, Image, setTimeout, URL, window
    });
    await flush();
    assert.strictEqual(ids['flyer-download'].disabled, true);
    assert.match(ids['flyer-error'].textContent, /öffentliche Link/);
    console.log('Flyer tests passed.');
}

main().catch(error => { console.error(error); process.exitCode = 1; });
