(() => {
    'use strict';
    const config = JSON.parse(document.getElementById('flyer-config').textContent);
    const canvas = document.getElementById('flyer-canvas');
    const ctx = canvas.getContext('2d');
    const error = document.getElementById('flyer-error');
    const download = document.getElementById('flyer-download');
    const print = document.getElementById('flyer-print');
    const format = document.getElementById('flyer-format');
    const status = document.getElementById('flyer-status');
    const imageCount = document.getElementById('flyer-image-count');
    const reset = document.getElementById('flyer-reset');
    const fields = ['title', 'description', 'location', 'price', 'rooms', 'area', 'bedrooms', 'bathrooms', 'plot', 'year', 'availability', 'offer', 'property-status', 'features', 'whatsapp', 'phone', 'email', 'site'];
    const inputs = Object.fromEntries(fields.map(name => [name, document.getElementById('flyer-' + name)]));
    const pictures = [...document.querySelectorAll('input[name="flyer-image"]')];
    const initialValues = Object.fromEntries(fields.map(name => [name, inputs[name].value]));
    const initialPictures = pictures.map(input => input.checked);
    const cache = new Map();
    let revision = 0;
    let ready = false;

    function loadImage(url) {
        if (!cache.has(url)) {
            const promise = new Promise((resolve, reject) => {
                const image = new Image();
                image.crossOrigin = 'anonymous';
                image.onload = () => resolve(image);
                image.onerror = () => reject(new Error('Ein ausgewähltes Bild konnte nicht geladen werden. Bitte wählen Sie ein anderes Bild oder prüfen Sie die Verbindung.'));
                image.src = url;
            });
            cache.set(url, promise);
            promise.catch(() => cache.delete(url));
        }
        return cache.get(url);
    }

    function rounded(x, y, w, h, r) {
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, r);
    }

    function imageCover(image, x, y, w, h) {
        const scale = Math.max(w / image.width, h / image.height);
        const sw = w / scale, sh = h / scale;
        ctx.drawImage(image, (image.width - sw) / 2, (image.height - sh) / 2, sw, sh, x, y, w, h);
    }

    function lines(text, x, y, width, lineHeight, maxLines) {
        const words = text.trim().split(/\s+/).filter(Boolean);
        const output = [];
        let line = '';
        for (const word of words) {
            const candidate = line ? line + ' ' + word : word;
            if (ctx.measureText(candidate).width > width && line) {
                output.push(line);
                line = word;
            } else {
                line = candidate;
            }
        }
        if (line) output.push(line);
        const visible = output.slice(0, maxLines);
        if (output.length > maxLines) visible[maxLines - 1] += '…';
        visible.forEach((value, i) => {
            while (ctx.measureText(value).width > width && value.length > 1) value = value.slice(0, -2) + '…';
            ctx.fillText(value, x, y + i * lineHeight);
        });
        return visible.length * lineHeight;
    }

    function contactLines(text, x, y, width, maxLines, label, isA4) {
        const value = text.trim();
        const maxSize = isA4 ? 20 : 24;
        const lineHeight = isA4 ? 19 : 23;
        for (let size = maxSize; size >= 16; size--) {
            ctx.font = `600 ${size}px Montserrat, sans-serif`;
            if (ctx.measureText(value).width <= width) {
                if (value) ctx.fillText(value, x, y);
                return;
            }
        }
        const at = label === 'E-Mail' ? value.lastIndexOf('@') : -1;
        if (at > 0 && at < value.length - 1 && maxLines >= 2) {
            const parts = [value.slice(0, at + 1), value.slice(at + 1)];
            for (let size = maxSize; size >= 16; size--) {
                ctx.font = `600 ${size}px Montserrat, sans-serif`;
                if (parts.every(part => ctx.measureText(part).width <= width)) {
                    parts.forEach((part, i) => ctx.fillText(part, x, y + i * lineHeight));
                    return;
                }
            }
        }
        let output = [];
        for (let size = maxSize; size >= 13; size--) {
            ctx.font = `600 ${size}px Montserrat, sans-serif`;
            output = [];
            let line = '';
            for (const char of value) {
                if (line && ctx.measureText(line + char).width > width) {
                    output.push(line);
                    line = '';
                }
                line += char;
            }
            if (line) output.push(line);
            if (output.length <= maxLines) {
                output.forEach((value, i) => ctx.fillText(value, x, y + i * lineHeight));
                return;
            }
        }
        throw new Error(label + ' ist zu lang für den Flyer. Bitte kürzen Sie die Angabe.');
    }

    function icon(type, x, y) {
        ctx.save();
        ctx.strokeStyle = type === 'whatsapp' || type === 'check' ? '#238251' : '#103558';
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        if (type === 'location') {
            ctx.arc(x + 12, y + 10, 8, Math.PI, 0);
            ctx.lineTo(x + 12, y + 26);
            ctx.lineTo(x + 4, y + 10);
            ctx.moveTo(x + 12, y + 10);
            ctx.arc(x + 12, y + 10, 2, 0, Math.PI * 2);
        } else if (type === 'area') {
            ctx.rect(x + 3, y + 3, 20, 20);
            ctx.moveTo(x + 7, y + 19); ctx.lineTo(x + 19, y + 7);
        } else if (type === 'bedrooms') {
            ctx.moveTo(x + 3, y + 22); ctx.lineTo(x + 3, y + 7);
            ctx.lineTo(x + 20, y + 7); ctx.lineTo(x + 23, y + 12);
            ctx.lineTo(x + 23, y + 22); ctx.moveTo(x + 3, y + 17); ctx.lineTo(x + 23, y + 17);
        } else if (type === 'bathrooms') {
            ctx.moveTo(x + 4, y + 13); ctx.lineTo(x + 23, y + 13);
            ctx.quadraticCurveTo(x + 21, y + 23, x + 7, y + 23);
            ctx.lineTo(x + 4, y + 13); ctx.moveTo(x + 8, y + 13);
            ctx.lineTo(x + 8, y + 5); ctx.quadraticCurveTo(x + 8, y + 1, x + 13, y + 3);
        } else if (type === 'plot') {
            ctx.moveTo(x + 13, y + 24); ctx.lineTo(x + 13, y + 10);
            ctx.moveTo(x + 6, y + 23); ctx.lineTo(x + 20, y + 23);
            ctx.moveTo(x + 13, y + 18); ctx.quadraticCurveTo(x - 1, y + 14, x + 8, y + 7);
            ctx.quadraticCurveTo(x + 13, y - 2, x + 19, y + 7);
            ctx.quadraticCurveTo(x + 27, y + 14, x + 13, y + 18);
        } else if (type === 'rooms') {
            ctx.rect(x + 3, y + 3, 20, 20);
            ctx.moveTo(x + 13, y + 3); ctx.lineTo(x + 13, y + 12);
            ctx.lineTo(x + 23, y + 12); ctx.moveTo(x + 3, y + 16); ctx.lineTo(x + 13, y + 16);
        } else if (type === 'year' || type === 'availability') {
            ctx.roundRect(x + 3, y + 5, 20, 18, 2);
            ctx.moveTo(x + 3, y + 10); ctx.lineTo(x + 23, y + 10);
            ctx.moveTo(x + 8, y + 2); ctx.lineTo(x + 8, y + 7);
            ctx.moveTo(x + 18, y + 2); ctx.lineTo(x + 18, y + 7);
        } else if (type === 'phone' || type === 'whatsapp') {
            if (type === 'whatsapp') {
                ctx.arc(x + 13, y + 12, 10, 0, Math.PI * 2);
                ctx.moveTo(x + 7, y + 20); ctx.lineTo(x + 5, y + 25); ctx.lineTo(x + 11, y + 22);
            }
            ctx.moveTo(x + 9, y + 7); ctx.quadraticCurveTo(x + 8, y + 15, x + 17, y + 18);
            ctx.lineTo(x + 19, y + 15);
        } else if (type === 'email') {
            ctx.rect(x + 3, y + 5, 20, 16);
            ctx.moveTo(x + 3, y + 6); ctx.lineTo(x + 13, y + 14); ctx.lineTo(x + 23, y + 6);
        } else if (type === 'site') {
            ctx.arc(x + 13, y + 13, 10, 0, Math.PI * 2);
            ctx.moveTo(x + 3, y + 13); ctx.lineTo(x + 23, y + 13);
            ctx.moveTo(x + 13, y + 3); ctx.bezierCurveTo(x + 6, y + 8, x + 6, y + 18, x + 13, y + 23);
            ctx.bezierCurveTo(x + 20, y + 18, x + 20, y + 8, x + 13, y + 3);
        } else if (type === 'check') {
            ctx.arc(x + 13, y + 13, 10, 0, Math.PI * 2);
            ctx.moveTo(x + 8, y + 13); ctx.lineTo(x + 11, y + 16); ctx.lineTo(x + 18, y + 9);
        } else {
            ctx.rect(x + 5, y + 2, 15, 23);
            ctx.moveTo(x + 16, y + 14); ctx.lineTo(x + 16, y + 14);
        }
        ctx.stroke();
        ctx.restore();
    }

    async function render() {
        const current = ++revision;
        ready = false;
        download.disabled = true;
        print.disabled = true;
        status.textContent = 'Vorschau wird aktualisiert …';
        error.hidden = true;
        const chosen = pictures.filter(input => input.checked).map(input => input.value);
        try {
            if (!config.qr || !config.propertyUrl) {
                throw new Error('Der QR-Code kann nicht erstellt werden, weil der öffentliche Link zur Immobilie fehlt.');
            }
            if (inputs.features.value.split(/\r?\n/).filter(s => s.trim()).length > 6) {
                throw new Error('Bitte geben Sie höchstens sechs Ausstattungsmerkmale ein.');
            }
            const [loaded] = await Promise.all([
                Promise.all([loadImage(config.logo), loadImage(config.qr), ...chosen.map(loadImage)]),
                document.fonts ? Promise.all([
                    document.fonts.load('700 24px Montserrat'),
                    document.fonts.load('500 20px Montserrat')
                ]) : Promise.resolve()
            ]);
            if (current !== revision) return;
            const isA4 = format.value === 'a4';
            canvas.width = isA4 ? 2480 : 1080;
            canvas.height = isA4 ? 3508 : 1920;
            const scale = canvas.width / 1080;
            ctx.scale(scale, scale);
            const h = canvas.height / scale;
            ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 1080, h);
            const logo = loaded[0];
            ctx.drawImage(logo, 55, 14, 135, 135 * logo.height / logo.width);
            ctx.textAlign = 'right'; ctx.fillStyle = '#526d82'; ctx.font = '600 20px Montserrat, sans-serif';
            ctx.fillText('IMMOBILIEN · EXPOSÉ', 1025, 65); ctx.textAlign = 'left';
            ctx.fillStyle = '#dce7ee'; ctx.fillRect(55, 105, 970, 2);

            const propertyStatus = inputs['property-status'].value;
            const statusLabels = { reserved: 'RESERVIERT', sold: 'VERKAUFT', rented: 'VERMIETET', inactive: 'NICHT VERFÜGBAR' };
            const offerLabel = inputs.offer.value === 'Mieten' ? 'ZU VERMIETEN' : (inputs.offer.value === 'Kaufen' ? 'ZU VERKAUFEN' : '');
            const badge = propertyStatus === 'available' ? offerLabel : statusLabels[propertyStatus];
            if (badge) {
                const unavailable = propertyStatus !== 'available' && propertyStatus !== 'inactive';
                ctx.fillStyle = unavailable ? '#faeded' : (propertyStatus === 'inactive' ? '#edf3f6' : '#e9f4ed');
                rounded(55, 125, 205, 34, 8); ctx.fill();
                ctx.fillStyle = unavailable ? '#a23535' : (propertyStatus === 'inactive' ? '#526d82' : '#237348');
                ctx.font = '700 17px Montserrat, sans-serif';
                ctx.fillText(badge, 68, 148);
            }
            ctx.fillStyle = '#103558'; ctx.font = '700 42px Montserrat, sans-serif';
            lines(inputs.title.value || 'Immobilienangebot', 55, 195, 610, 46, 3);
            ctx.fillStyle = '#61788a'; ctx.font = '600 17px Montserrat, sans-serif';
            ctx.fillText('PREIS', 730, 165);
            ctx.fillStyle = '#103558'; ctx.font = '700 34px Montserrat, sans-serif';
            lines(inputs.price.value || 'Auf Anfrage', 730, 205, 295, 40, 2);

            const photos = loaded.slice(2);
            const facts = [
                ['area', inputs.area.value.trim(), 'Wohnfläche', ' m²'],
                ['rooms', inputs.rooms.value.trim(), 'Zimmer', ''],
                ['bedrooms', inputs.bedrooms.value.trim(), 'Schlafzimmer', ''],
                ['bathrooms', inputs.bathrooms.value.trim(), 'Badezimmer', ''],
                ['plot', inputs.plot.value.trim(), 'Grundstück', ' m²'],
                ['year', inputs.year.value.trim(), 'Baujahr', ''],
                ['availability', propertyStatus === 'available' ? inputs.availability.value.trim() : '', 'Verfügbarkeit', '']
            ].filter(fact => fact[1]);
            const factColumns = isA4 ? 4 : 3;
            const factHeight = Math.ceil(facts.length / factColumns) * 85;
            const photoY = 315;
            const photoZone = (isA4 ? 515 : 815) + 170 - factHeight;
            const gallery = photos.slice(1);
            const galleryH = gallery.length ? (isA4 ? 145 : 215) : 0;
            const photoH = photoZone - (gallery.length ? galleryH + 14 : 0);
            ctx.save(); rounded(55, photoY, 970, photoH, 14); ctx.clip();
            ctx.fillStyle = '#edf3f6'; ctx.fillRect(55, photoY, 970, photoH);
            if (photos.length) {
                imageCover(photos[0], 55, photoY, 970, photoH);
            } else {
                ctx.fillStyle = '#526d82'; ctx.textAlign = 'center';
                ctx.font = '600 24px Montserrat, sans-serif';
                ctx.fillText('Kein Bild ausgewählt', 540, photoY + photoH / 2);
                ctx.textAlign = 'left';
            }
            ctx.restore();
            gallery.forEach((photo, i) => {
                const width = (970 - 14 * (gallery.length - 1)) / gallery.length;
                const x = 55 + i * (width + 14);
                ctx.save(); rounded(x, photoY + photoH + 14, width, galleryH, 10); ctx.clip();
                imageCover(photo, x, photoY + photoH + 14, width, galleryH); ctx.restore();
            });
            const factY = photoY + photoZone + 20;
            if (facts.length) { ctx.fillStyle = '#f1f6f9'; rounded(55, factY, 970, factHeight, 12); ctx.fill(); }
            facts.forEach((fact, i) => {
                const width = 970 / factColumns;
                const x = 55 + (i % factColumns) * width, y = factY + Math.floor(i / factColumns) * 85;
                icon(fact[0], x + 15, y + 24);
                ctx.fillStyle = '#103558'; ctx.font = `700 ${isA4 ? 20 : 25}px Montserrat, sans-serif`;
                lines(fact[1] + fact[3], x + 52, y + 35, width - 65, 26, 1);
                ctx.fillStyle = '#526d82'; ctx.font = `500 ${isA4 ? 16 : 20}px Montserrat, sans-serif`;
                ctx.fillText(fact[2], x + 52, y + 59);
            });
            const detailsY = factY + factHeight + 28;
            ctx.fillStyle = '#103558'; ctx.font = `700 ${isA4 ? 25 : 30}px Montserrat, sans-serif`;
            ctx.fillText('Lage', 55, detailsY + 24);
            ctx.fillStyle = '#31516d'; ctx.font = `600 ${isA4 ? 21 : 26}px Montserrat, sans-serif`;
            let detailY = detailsY + 55;
            if (inputs.location.value.trim()) detailY += lines(inputs.location.value, 55, detailY, 490, isA4 ? 24 : 30, 1);
            ctx.font = `${isA4 ? 19 : 24}px Montserrat, sans-serif`;
            if (inputs.description.value.trim()) detailY += lines(inputs.description.value, 55, detailY, 490, isA4 ? 23 : 28, 2);
            const features = inputs.features.value.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
            if (features.length) {
                ctx.fillStyle = '#103558'; ctx.font = `700 ${isA4 ? 23 : 28}px Montserrat, sans-serif`;
                ctx.fillText('Ausstattung', 55, detailY + 18); detailY += isA4 ? 39 : 44;
                features.forEach(feature => {
                    icon('check', 55, detailY - 19);
                    ctx.fillStyle = '#31516d'; ctx.font = `${isA4 ? 19 : 24}px Montserrat, sans-serif`;
                    lines(feature, 90, detailY, 455, 28, 1); detailY += isA4 ? 29 : 34;
                });
            }

            const contactY = detailsY;
            ctx.fillStyle = '#f1f6f9'; rounded(575, contactY, 450, isA4 ? 320 : 355, 14); ctx.fill();
            ctx.fillStyle = '#103558'; ctx.font = `700 ${isA4 ? 25 : 30}px Montserrat, sans-serif`;
            ctx.fillText('Kontakt', 595, contactY + 32);
            const contacts = [
                ['whatsapp', 'WhatsApp', inputs.whatsapp.value, 2, isA4 ? 48 : 55],
                ['phone', 'Telefon', inputs.phone.value, 2, isA4 ? 48 : 55],
                ['email', 'E-Mail', inputs.email.value, 3, isA4 ? 70 : 80],
                ['site', 'Website', inputs.site.value, 3, isA4 ? 70 : 80]
            ];
            let contactRow = contactY + 53;
            contacts.forEach(([type, label, value, maxLines, rowHeight]) => {
                icon(type, 595, contactRow + 3);
                ctx.fillStyle = '#526d82'; ctx.font = `600 ${isA4 ? 14 : 17}px Montserrat, sans-serif`;
                ctx.fillText(label, 630, contactRow + 11);
                ctx.fillStyle = '#103558';
                contactLines(value, 630, contactRow + 33, 215, maxLines, label, isA4);
                contactRow += rowHeight;
            });
            ctx.fillStyle = '#fff'; rounded(862, contactY + 70, 145, 145, 8); ctx.fill();
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(loaded[1], 862, contactY + 70, 145, 145);
            ctx.imageSmoothingEnabled = true;
            ctx.fillStyle = '#103558'; ctx.textAlign = 'center'; ctx.font = '700 16px Montserrat, sans-serif';
            ctx.fillText('Exposé ansehen', 934.5, contactY + 238); ctx.textAlign = 'left';

            const footerY = h - 95;
            ctx.fillStyle = '#103558'; ctx.fillRect(0, footerY, 1080, 95);
            ctx.fillStyle = '#57a76b'; ctx.fillRect(55, footerY, 115, 4);
            ctx.fillStyle = '#fff'; ctx.font = '700 20px Montserrat, sans-serif';
            lines('Ghumman Immobilien', 55, footerY + 57, 300, 24, 1);
            ctx.font = '19px Montserrat, sans-serif';
            lines(inputs.phone.value ? 'Telefon: ' + inputs.phone.value : '', 345, footerY + 57, 320, 24, 1);
            lines(inputs.site.value, 690, footerY + 57, 335, 24, 1);
            ready = true; download.disabled = false; print.disabled = false;
            status.textContent = 'Aktuell · Änderungen werden direkt angezeigt';
        } catch (err) {
            if (current !== revision) return;
            error.textContent = err.message;
            error.hidden = false;
            status.textContent = 'Vorschau konnte nicht aktualisiert werden';
        }
    }

    function updateImageCount() {
        imageCount.textContent = pictures.filter(input => input.checked).length + ' / 4 ausgewählt';
    }

    Object.values(inputs).forEach(input => input.addEventListener('input', render));
    format.addEventListener('change', render);
    pictures.forEach(input => input.addEventListener('change', () => {
        if (pictures.filter(item => item.checked).length > 4) {
            input.checked = false;
            error.textContent = 'Bitte wählen Sie höchstens vier Bilder aus.';
            error.hidden = false;
            return;
        }
        updateImageCount();
        render();
    }));
    reset.addEventListener('click', () => {
        if (!window.confirm('Alle Änderungen an diesem Flyer zurücksetzen?')) return;
        fields.forEach(name => { inputs[name].value = initialValues[name]; });
        pictures.forEach((input, i) => { input.checked = initialPictures[i]; });
        updateImageCount();
        render();
    });
    download.addEventListener('click', () => {
        if (!ready) return;
        try {
            canvas.toBlob(blob => {
                if (!blob) { error.textContent = 'Der Flyer konnte nicht heruntergeladen werden.'; error.hidden = false; return; }
                const url = URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = url; link.download = 'immobilien-flyer-' + format.value + '.png'; link.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
            }, 'image/png');
        } catch (err) {
            error.textContent = 'Der Download ist nicht möglich. Prüfen Sie, ob die ausgewählten Bilder für die Verwendung im Browser freigegeben sind.';
            error.hidden = false;
        }
    });
    print.addEventListener('click', async () => {
        if (format.value !== 'a4') { format.value = 'a4'; await render(); }
        if (ready) window.print();
    });
    render();
})();
