(() => {
  "use strict";
  const configEl = document.getElementById("flyer-config");
  if (!configEl) return;

  const config = JSON.parse(configEl.textContent);
  const canvas = document.getElementById("flyer-canvas");
  const ctx = canvas.getContext("2d");
  const error = document.getElementById("flyer-error");
  const download = document.getElementById("flyer-download");
  const print = document.getElementById("flyer-print");
  const format = document.getElementById("flyer-format");
  const status = document.getElementById("flyer-status");
  const imageCount = document.getElementById("flyer-image-count");
  const reset = document.getElementById("flyer-reset");
  const photoGrid = document.getElementById("flyer-image-grid");
  const uploadInput = document.getElementById("flyer-image-upload");
  const dropzone = document.getElementById("flyer-dropzone");
  const qrStatus = document.getElementById("flyer-qr-status");
  const priceLabel = document.getElementById("flyer-price-label");
  const warmPriceField = document.getElementById("flyer-warm-price-field");
  const featuresCount = document.getElementById("flyer-features-count");

  const fields = [
    "title",
    "subtitle",
    "description",
    "property-type",
    "location",
    "price",
    "warm-price",
    "price-style",
    "rooms",
    "area",
    "bedrooms",
    "bathrooms",
    "plot",
    "year",
    "availability",
    "offer",
    "property-status",
    "features",
    "whatsapp",
    "phone",
    "email",
    "site",
    "qr-url",
    "cta-kicker",
    "cta-title",
    "cta-description",
    "qr-title",
    "qr-hint",
    "qr-caption",
  ];
  const inputs = Object.fromEntries(
    fields.map((name) => [name, document.getElementById("flyer-" + name)]),
  );
  const initialValues = Object.fromEntries(
    fields.map((name) => [name, inputs[name] ? inputs[name].value : ""]),
  );

  const photoItems = [
    ...photoGrid.querySelectorAll('input[name="flyer-image"]'),
  ].map((input, index) => ({
    id: "property-" + index,
    input,
    card: input.closest(".flyer-image-card"),
    src: input.value,
    name: input
      .closest(".flyer-image-card")
      .querySelector("img")
      .alt.replace(/^Originalbild\s*/, ""),
    checked: input.checked,
    initialChecked: input.checked,
    isLocal: false,
  }));
  const initialPhotoItems = photoItems.slice();

  const cache = new Map();
  let revision = 0;
  let ready = false;
  let photoSequence = photoItems.length;
  let draggedPhotoId = "";
  let qrSource = config.qr || "";
  let qrSourceUrl = inputs["qr-url"].value.trim();
  let qrRevision = 0;
  let qrTimer = 0;

  function updateCounters() {
    document.querySelectorAll("[data-count-for]").forEach((el) => {
      const target = document.getElementById(el.dataset.countFor);
      if (!target) return;
      const max = target.getAttribute("maxlength") || "";
      el.textContent = `${target.value.length}${max ? " / " + max : ""}`;
    });
    if (featuresCount && inputs.features) {
      const count = inputs.features.value
        .split(/\r?\n/)
        .filter((s) => s.trim()).length;
      featuresCount.textContent = `${count} / 6 Zeilen`;
      featuresCount.classList.toggle("is-over", count > 6);
    }
  }

  function loadImage(url) {
    if (!cache.has(url)) {
      const promise = new Promise((resolve, reject) => {
        const image = new Image();
        if (/^https?:/i.test(url) || url.charAt(0) === "/")
          image.crossOrigin = "anonymous";
        image.onload = () => resolve(image);
        image.onerror = () =>
          reject(
            new Error(
              "Ein ausgewähltes Bild konnte nicht geladen werden. Bitte wählen Sie ein anderes Bild.",
            ),
          );
        image.src = url;
      });
      cache.set(url, promise);
      promise.catch(() => cache.delete(url));
    }
    return cache.get(url);
  }

  function selectedPhotos() {
    return photoItems.filter((item) => item.input.checked);
  }

  function updateImageCount() {
    const selected = selectedPhotos();
    imageCount.textContent = selected.length + " / 4";
    photoItems.forEach((item, index) => {
      const position = selected.indexOf(item);
      const label = item.card.querySelector(".flyer-image-order");
      label.textContent = item.input.checked
        ? position === 0
          ? "Hauptbild"
          : "Galerie " + position
        : "Nicht aktiv";
      item.card.dataset.photoIndex = String(index);
      item.card.classList.toggle("is-selected", item.input.checked);
    });
    const empty = document.getElementById("flyer-image-empty");
    if (empty) empty.hidden = photoItems.length > 0;
  }

  function movePhoto(item, offset) {
    const from = photoItems.indexOf(item);
    const to = from + offset;
    if (to < 0 || to >= photoItems.length) return;
    photoItems.splice(to, 0, ...photoItems.splice(from, 1));
    photoItems.forEach((photo) => photoGrid.appendChild(photo.card));
    updateImageCount();
    render();
  }

  function removePhoto(item) {
    const index = photoItems.indexOf(item);
    if (index < 0) return;
    photoItems.splice(index, 1);
    if (item.isLocal) {
      cache.delete(item.src);
      URL.revokeObjectURL(item.src);
    }
    item.card.remove();
    updateImageCount();
    render();
  }

  function addPhoto(file) {
    if (!file.type || !/^image\/(jpeg|png|webp)$/i.test(file.type)) {
      error.textContent =
        "Bitte fügen Sie nur JPG-, PNG- oder WebP-Bilder hinzu.";
      error.hidden = false;
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      error.textContent =
        "„" +
        file.name +
        "“ ist größer als 15 MB. Bitte wählen Sie eine kleinere Bilddatei.";
      error.hidden = false;
      return;
    }

    const src = URL.createObjectURL(file);
    const card = document.createElement("article");
    card.className = "flyer-image-card";
    card.draggable = true;

    const label = document.createElement("label");
    label.className = "flyer-image";

    const input = document.createElement("input");
    input.type = "checkbox";
    input.name = "flyer-image";
    input.value = src;
    input.checked = selectedPhotos().length < 4;

    const image = document.createElement("img");
    image.src = src;
    image.alt = "Originalbild " + file.name;
    image.loading = "lazy";

    const order = document.createElement("span");
    order.className = "flyer-image-order";
    label.append(input, image, order);

    const tools = document.createElement("div");
    tools.className = "flyer-image-tools";
    [
      ["up", "Bild nach vorne verschieben", "fa-arrow-left"],
      ["down", "Bild nach hinten verschieben", "fa-arrow-right"],
      ["remove", "Bild aus dem Flyer entfernen", "fa-xmark"],
    ].forEach(([action, title, iconName]) => {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.photoAction = action;
      button.setAttribute("aria-label", title);
      button.title = title;
      const iconElement = document.createElement("i");
      iconElement.className = "fa-solid " + iconName;
      iconElement.setAttribute("aria-hidden", "true");
      button.appendChild(iconElement);
      tools.appendChild(button);
    });

    card.append(label, tools);
    const item = {
      id: "local-" + photoSequence++,
      input,
      card,
      src,
      name: file.name,
      checked: input.checked,
      initialChecked: false,
      isLocal: true,
    };
    photoItems.push(item);
    wirePhotoItem(item);
    photoGrid.appendChild(card);
    updateImageCount();
    render();
  }

  function wirePhotoItem(item) {
    item.input.addEventListener("change", () => {
      if (item.input.checked && selectedPhotos().length > 4) {
        item.input.checked = false;
        error.textContent =
          "Ein Flyer kann maximal vier Bilder gleichzeitig enthalten.";
        error.hidden = false;
        return;
      }
      item.checked = item.input.checked;
      updateImageCount();
      render();
    });
    item.card.addEventListener("click", (event) => {
      const button = event.target.closest("button[data-photo-action]");
      if (!button) return;
      event.preventDefault();
      if (button.dataset.photoAction === "up") movePhoto(item, -1);
      if (button.dataset.photoAction === "down") movePhoto(item, 1);
      if (button.dataset.photoAction === "remove") removePhoto(item);
    });
    item.card.addEventListener("dragstart", (event) => {
      if (event.target.closest("button, input")) {
        event.preventDefault();
        return;
      }
      draggedPhotoId = item.id;
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", item.id);
      item.card.classList.add("is-dragging");
    });
    item.card.addEventListener("dragend", () => {
      draggedPhotoId = "";
      item.card.classList.remove("is-dragging");
    });
    item.card.addEventListener("dragover", (event) => {
      if (draggedPhotoId) event.preventDefault();
    });
    item.card.addEventListener("drop", (event) => {
      const id = event.dataTransfer.getData("text/plain");
      if (!id || id === item.id) return;
      event.preventDefault();
      const dragged = photoItems.find((photo) => photo.id === id);
      if (!dragged) return;
      const fromIndex = photoItems.indexOf(dragged);
      let targetIndex = photoItems.indexOf(item);
      if (fromIndex < 0 || targetIndex < 0) return;
      photoItems.splice(fromIndex, 1);
      if (fromIndex < targetIndex) targetIndex--;
      photoItems.splice(targetIndex, 0, dragged);
      photoItems.forEach((photo) => photoGrid.appendChild(photo.card));
      updateImageCount();
      render();
    });
  }

  function addFiles(fileList) {
    [...fileList].forEach(addPhoto);
    if (uploadInput) uploadInput.value = "";
  }

  function validQrUrl(value) {
    try {
      const url = new URL(value);
      return (
        ["http:", "https:"].includes(url.protocol) &&
        Boolean(url.hostname) &&
        !url.username &&
        !url.password
      );
    } catch {
      return false;
    }
  }

  async function updateQr() {
    const current = ++qrRevision;
    const value = inputs["qr-url"].value.trim();
    qrSource = "";
    qrSourceUrl = value;
    if (!value) {
      qrStatus.textContent =
        "Keine URL – der Flyer erhält einen neutralen Platzhalter.";
      render();
      return;
    }
    if (!validQrUrl(value)) {
      qrStatus.textContent =
        "Bitte geben Sie eine gültige HTTP- oder HTTPS-Adresse ein.";
      render();
      return;
    }
    if (value === config.propertyUrl && config.qr) {
      qrSource = config.qr;
      qrStatus.textContent =
        "QR-Code führt zum ausgewählten Immobilienangebot.";
      render();
      return;
    }

    qrStatus.textContent = "QR-Code wird erstellt …";
    render();
    try {
      const response = await fetch(config.qrEndpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
        },
        body: new URLSearchParams({ url: value, csrf_token: config.csrfToken }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(
          result.error || "Der QR-Code konnte nicht erstellt werden.",
        );
      if (current !== qrRevision) return;
      if (
        typeof result.dataUri !== "string" ||
        !/^data:image\/(png|webp);base64,/i.test(result.dataUri)
      ) {
        throw new Error(
          "Der QR-Code-Dienst hat kein gültiges Bild zurückgegeben.",
        );
      }
      qrSource = result.dataUri;
      qrStatus.textContent = "QR-Code erstellt für " + value;
      render();
    } catch (err) {
      if (current !== qrRevision) return;
      qrStatus.textContent = err.message;
      render();
    }
  }

  function rounded(x, y, w, h, r) {
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") {
      ctx.roundRect(x, y, w, h, r);
    } else {
      const radius = Math.min(r, w / 2, h / 2);
      ctx.moveTo(x + radius, y);
      ctx.arcTo(x + w, y, x + w, y + h, radius);
      ctx.arcTo(x + w, y + h, x, y + h, radius);
      ctx.arcTo(x, y + h, x, y, radius);
      ctx.arcTo(x, y, x + w, y, radius);
      ctx.closePath();
    }
  }

  function imageCover(image, x, y, w, h, focusX = 0.5) {
    const scale = Math.max(w / image.width, h / image.height);
    const sw = w / scale;
    const sh = h / scale;
    const sx = (image.width - sw) * Math.max(0, Math.min(1, focusX));
    ctx.drawImage(image, sx, (image.height - sh) / 2, sw, sh, x, y, w, h);
  }

  function syncPriceFields() {
    const isRent = inputs.offer.value === "Mieten";
    warmPriceField.hidden = !isRent;
    priceLabel.textContent = isRent
      ? "Kaltmiete / Monat"
      : inputs.offer.value === "Kaufen"
        ? "Kaufpreis"
        : "Preis";
  }

  function wrapLines(text, width) {
    const words = text.trim().split(/\s+/).filter(Boolean);
    const output = [];
    let line = "";
    for (const word of words) {
      const candidate = line ? line + " " + word : word;
      if (ctx.measureText(candidate).width > width && line) {
        output.push(line);
        line = word;
      } else {
        line = candidate;
      }
    }
    if (line) output.push(line);
    return output;
  }

  function lines(text, x, y, width, lineHeight, maxLines, label) {
    const output = wrapLines(text, width);
    if (label && output.length > maxLines) {
      throw new Error(
        label + " ist zu lang für den Flyer. Bitte kürzen Sie die Angabe.",
      );
    }
    const visible = output.slice(0, maxLines);
    if (output.length > maxLines) visible[maxLines - 1] += "…";
    visible.forEach((value, i) => {
      if (label && ctx.measureText(value).width > width) {
        throw new Error(
          label + " passt nicht in den Flyer. Bitte kürzen Sie die Angabe.",
        );
      }
      while (ctx.measureText(value).width > width && value.length > 1)
        value = value.slice(0, -2) + "…";
      ctx.fillText(value, x, y + i * lineHeight);
    });
    return visible.length * lineHeight;
  }

  function contactLines(text, x, y, width, maxLines, label, isA4) {
    const value = text.trim();
    const maxSize = isA4 ? 20 : 28;
    const lineHeight = isA4 ? 19 : 29;
    for (let size = maxSize; size >= 16; size--) {
      ctx.font = `600 ${size}px Montserrat, sans-serif`;
      if (ctx.measureText(value).width <= width) {
        if (value) ctx.fillText(value, x, y);
        return;
      }
    }
    const at = label === "E-Mail" ? value.lastIndexOf("@") : -1;
    if (at > 0 && at < value.length - 1 && maxLines >= 2) {
      const parts = [value.slice(0, at + 1), value.slice(at + 1)];
      for (let size = maxSize; size >= 16; size--) {
        ctx.font = `600 ${size}px Montserrat, sans-serif`;
        if (parts.every((part) => ctx.measureText(part).width <= width)) {
          parts.forEach((part, i) => ctx.fillText(part, x, y + i * lineHeight));
          return;
        }
      }
    }
    let output = [];
    for (let size = maxSize; size >= 13; size--) {
      ctx.font = `600 ${size}px Montserrat, sans-serif`;
      output = [];
      let line = "";
      for (const char of value) {
        if (line && ctx.measureText(line + char).width > width) {
          output.push(line);
          line = "";
        }
        line += char;
      }
      if (line) output.push(line);
      if (output.length <= maxLines) {
        output.forEach((val, i) => ctx.fillText(val, x, y + i * lineHeight));
        return;
      }
    }
    throw new Error(
      label + " ist zu lang für den Flyer. Bitte kürzen Sie die Angabe.",
    );
  }

  function icon(type, x, y, color) {
    ctx.save();
    ctx.strokeStyle =
      color ||
      (type === "whatsapp" || type === "check" ? "#38a852" : "#12345b");
    ctx.lineWidth = 2.8;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    if (type === "area") {
      ctx.moveTo(x + 2, y + 12);
      ctx.lineTo(x + 13, y + 3);
      ctx.lineTo(x + 24, y + 12);
      ctx.moveTo(x + 5, y + 11);
      ctx.lineTo(x + 5, y + 22);
      ctx.lineTo(x + 21, y + 22);
      ctx.lineTo(x + 21, y + 11);
      ctx.moveTo(x + 11, y + 22);
      ctx.lineTo(x + 11, y + 15);
      ctx.lineTo(x + 15, y + 15);
      ctx.lineTo(x + 15, y + 22);
    } else if (type === "location") {
      ctx.arc(x + 12, y + 10, 8, Math.PI, 0);
      ctx.lineTo(x + 12, y + 26);
      ctx.lineTo(x + 4, y + 10);
      ctx.moveTo(x + 12, y + 10);
      ctx.arc(x + 12, y + 10, 2, 0, Math.PI * 2);
    } else if (type === "bedrooms" || type === "rooms") {
      ctx.moveTo(x + 3, y + 22);
      ctx.lineTo(x + 3, y + 7);
      ctx.lineTo(x + 20, y + 7);
      ctx.lineTo(x + 23, y + 12);
      ctx.lineTo(x + 23, y + 22);
      ctx.moveTo(x + 3, y + 17);
      ctx.lineTo(x + 23, y + 17);
    } else if (type === "bathrooms") {
      ctx.moveTo(x + 4, y + 13);
      ctx.lineTo(x + 23, y + 13);
      ctx.quadraticCurveTo(x + 21, y + 23, x + 7, y + 23);
      ctx.lineTo(x + 4, y + 13);
      ctx.moveTo(x + 8, y + 13);
      ctx.lineTo(x + 8, y + 5);
      ctx.quadraticCurveTo(x + 8, y + 1, x + 13, y + 3);
    } else if (type === "plot") {
      ctx.moveTo(x + 13, y + 24);
      ctx.lineTo(x + 13, y + 10);
      ctx.moveTo(x + 6, y + 23);
      ctx.lineTo(x + 20, y + 23);
      ctx.moveTo(x + 13, y + 18);
      ctx.quadraticCurveTo(x - 1, y + 14, x + 8, y + 7);
      ctx.quadraticCurveTo(x + 13, y - 2, x + 19, y + 7);
      ctx.quadraticCurveTo(x + 27, y + 14, x + 13, y + 18);
    } else if (type === "availability") {
      ctx.arc(x + 13, y + 13, 10, 0, Math.PI * 2);
      ctx.moveTo(x + 13, y + 7);
      ctx.lineTo(x + 13, y + 13);
      ctx.lineTo(x + 18, y + 16);
    } else if (type === "year") {
      rounded(x + 3, y + 5, 20, 18, 2);
      ctx.moveTo(x + 3, y + 10);
      ctx.lineTo(x + 23, y + 10);
      ctx.moveTo(x + 8, y + 2);
      ctx.lineTo(x + 8, y + 7);
      ctx.moveTo(x + 18, y + 2);
      ctx.lineTo(x + 18, y + 7);
    } else if (type === "phone" || type === "whatsapp") {
      if (type === "whatsapp") {
        ctx.arc(x + 13, y + 12, 10, 0, Math.PI * 2);
        ctx.moveTo(x + 7, y + 20);
        ctx.lineTo(x + 5, y + 25);
        ctx.lineTo(x + 11, y + 22);
      }
      ctx.moveTo(x + 8, y + 7);
      ctx.quadraticCurveTo(x + 6, y + 8, x + 7, y + 11);
      ctx.quadraticCurveTo(x + 9, y + 17, x + 15, y + 20);
      ctx.quadraticCurveTo(x + 18, y + 21, x + 20, y + 18);
      ctx.lineTo(x + 17, y + 15);
      ctx.lineTo(x + 14, y + 17);
      ctx.quadraticCurveTo(x + 11, y + 15, x + 10, y + 12);
      ctx.lineTo(x + 12, y + 10);
      ctx.closePath();
    } else if (type === "email") {
      ctx.rect(x + 3, y + 5, 20, 16);
      ctx.moveTo(x + 3, y + 6);
      ctx.lineTo(x + 13, y + 14);
      ctx.lineTo(x + 23, y + 6);
    } else if (type === "site") {
      ctx.arc(x + 13, y + 13, 10, 0, Math.PI * 2);
      ctx.moveTo(x + 3, y + 13);
      ctx.lineTo(x + 23, y + 13);
      ctx.moveTo(x + 13, y + 3);
      ctx.bezierCurveTo(x + 6, y + 8, x + 6, y + 18, x + 13, y + 23);
      ctx.bezierCurveTo(x + 20, y + 18, x + 20, y + 8, x + 13, y + 3);
    } else if (type === "check") {
      ctx.arc(x + 13, y + 13, 10, 0, Math.PI * 2);
      ctx.moveTo(x + 8, y + 13);
      ctx.lineTo(x + 11, y + 16);
      ctx.lineTo(x + 18, y + 9);
    } else if (type === "sparkles") {
      ctx.moveTo(x + 13, y + 2);
      ctx.lineTo(x + 15.5, y + 9.5);
      ctx.lineTo(x + 23, y + 12);
      ctx.lineTo(x + 15.5, y + 14.5);
      ctx.lineTo(x + 13, y + 22);
      ctx.lineTo(x + 10.5, y + 14.5);
      ctx.lineTo(x + 3, y + 12);
      ctx.lineTo(x + 10.5, y + 9.5);
      ctx.closePath();
      ctx.moveTo(x + 20, y + 2);
      ctx.lineTo(x + 20, y + 7);
      ctx.moveTo(x + 17.5, y + 4.5);
      ctx.lineTo(x + 22.5, y + 4.5);
    } else {
      ctx.rect(x + 4, y + 5, 18, 17);
      ctx.moveTo(x + 8, y + 10);
      ctx.lineTo(x + 18, y + 10);
      ctx.moveTo(x + 8, y + 15);
      ctx.lineTo(x + 18, y + 15);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawCheckBadge(x, y, size) {
    ctx.save();
    ctx.strokeStyle = "#38a852";
    ctx.lineWidth = Math.max(1.7, size * 0.1);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + size * 0.27, y + size * 0.52);
    ctx.lineTo(x + size * 0.44, y + size * 0.68);
    ctx.lineTo(x + size * 0.75, y + size * 0.34);
    ctx.stroke();
    ctx.restore();
  }

  function wrappedText(
    text,
    x,
    y,
    width,
    lineHeight,
    maxLines,
    label,
    centerHeight = 0,
    baselineOffset = 0,
  ) {
    const output = [];
    let line = "";
    for (const char of text.trim().replace(/\s+/g, " ")) {
      if (line && ctx.measureText(line + char).width > width) {
        const breakAt = line.lastIndexOf(" ");
        if (breakAt > 0) {
          output.push(line.slice(0, breakAt));
          line = line.slice(breakAt + 1) + char;
        } else {
          output.push(line);
          line = char;
        }
      } else {
        line += char;
      }
    }
    if (line) output.push(line);
    if (label && output.length > maxLines) {
      throw new Error(
        label + " ist zu lang für den Flyer. Bitte kürzen Sie die Angabe.",
      );
    }
    const visible = output.slice(0, maxLines);
    if (output.length > maxLines) {
      let last = visible[maxLines - 1].replace(/\s+$/, "");
      while (last && ctx.measureText(last + "…").width > width)
        last = last.slice(0, -1);
      visible[maxLines - 1] = last + "…";
    }
    const textY = centerHeight
      ? y + (centerHeight - visible.length * lineHeight) / 2 + baselineOffset
      : y;
    visible.forEach((value, index) =>
      ctx.fillText(value, x, textY + index * lineHeight),
    );
    return visible.length;
  }

  function drawArrow(x, y, width) {
    ctx.save();
    ctx.strokeStyle = "#2877d5";
    ctx.lineWidth = 3.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + width - 8, y);
    ctx.moveTo(x + width - 15, y - 7);
    ctx.lineTo(x + width - 8, y);
    ctx.lineTo(x + width - 15, y + 7);
    ctx.stroke();
    ctx.restore();
  }

  async function render() {
    const current = ++revision;
    ready = false;
    download.disabled = true;
    print.disabled = true;
    status.textContent = "Vorschau wird aktualisiert …";
    error.hidden = true;

    const chosen = selectedPhotos().map((item) => item.src);
    try {
      if (
        inputs.features.value.split(/\r?\n/).filter((s) => s.trim()).length > 6
      ) {
        throw new Error(
          "Bitte geben Sie höchstens sechs Ausstattungsmerkmale ein.",
        );
      }
      const currentQr =
        inputs["qr-url"].value.trim() === qrSourceUrl ? qrSource : "";
      const [loaded] = await Promise.all([
        Promise.all([
          config.logo
            ? loadImage(config.logo).catch(() => null)
            : Promise.resolve(null),
          currentQr ? loadImage(currentQr) : Promise.resolve(null),
          ...chosen.map(loadImage),
        ]),
        document.fonts
          ? Promise.all([
              document.fonts.load("700 24px Montserrat"),
              document.fonts.load("500 20px Montserrat"),
            ])
          : Promise.resolve(),
      ]);
      if (current !== revision) return;

      const isA4 = format.value === "a4";
      canvas.width = isA4 ? 2480 : 1080;
      canvas.height = isA4 ? 3508 : 1920;
      const scale = canvas.width / 1080;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);

      const h = canvas.height / scale;
      const layoutScale = h / 1528;
      const u = (value) => value * layoutScale;
      const fs = (value) => Math.round(value * layoutScale);
      const logo = loaded[0];
      const photos = loaded.slice(2);
      const title = inputs.title.value.trim();
      const subtitle = inputs.subtitle.value.trim();
      const propertyStatus = inputs["property-status"].value;
      const statusLabels = {
        reserved: "RESERVIERT",
        sold: "VERKAUFT",
        rented: "VERMIETET",
        inactive: "NICHT VERFÜGBAR",
      };
      const offerLabel =
        inputs.offer.value === "Mieten"
          ? "ZU VERMIETEN"
          : inputs.offer.value === "Kaufen"
            ? "ZU VERKAUFEN"
            : "";
      const badge =
        propertyStatus === "available"
          ? offerLabel
          : statusLabels[propertyStatus];
      const propertyType = inputs["property-type"].value.trim();
      const location = inputs.location.value.trim();
      const description = inputs.description.value.trim();
      const price = inputs.price.value.trim();
      const warmPrice = inputs["warm-price"].value.trim();
      const priceStyle = inputs["price-style"]
        ? inputs["price-style"].value
        : "pill";
      const features = inputs.features.value
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);
      const extraDetails = [
        inputs.bedrooms.value.trim()
          ? inputs.bedrooms.value.trim() + " Schlafzimmer"
          : "",
        inputs.bathrooms.value.trim()
          ? inputs.bathrooms.value.trim() + " Badezimmer"
          : "",
        inputs.plot.value.trim()
          ? inputs.plot.value.trim() + " m² Grundstück"
          : "",
      ].filter(Boolean);
      const facts = [
        ["area", inputs.area.value.trim(), "Wohnfläche", " m²"],
        ["rooms", inputs.rooms.value.trim(), "Zimmer", ""],
        [
          "availability",
          propertyStatus === "available"
            ? inputs.availability.value.trim()
            : statusLabels[propertyStatus] || "Nicht verfügbar",
          "Verfügbarkeit",
          "",
        ],
        ["year", inputs.year.value.trim(), "Baujahr", ""],
      ];

      // Hintergrund
      const atmosphere = ctx.createLinearGradient(0, 0, 0, h);
      atmosphere.addColorStop(0, "#f7fafd");
      atmosphere.addColorStop(0.55, "#fffcf6");
      atmosphere.addColorStop(1, "#edf3f9");
      ctx.fillStyle = atmosphere;
      ctx.fillRect(0, 0, 1080, h);
      ctx.fillStyle = "rgba(37,99,235,.045)";
      ctx.beginPath();
      ctx.moveTo(740, 0);
      ctx.lineTo(1080, 0);
      ctx.lineTo(1080, u(240));
      ctx.lineTo(890, u(155));
      ctx.closePath();
      ctx.fill();

      // Header
      const headerY = u(20);
      if (logo) {
        const logoH = u(76);
        const logoW = Math.min(132, (logoH * logo.width) / logo.height);
        const logoDrawH = (logoW * logo.height) / logo.width;
        ctx.drawImage(
          logo,
          54,
          headerY + (logoH - logoDrawH) / 2,
          logoW,
          logoDrawH,
        );
      } else {
        ctx.fillStyle = "#eaf3fa";
        rounded(55, headerY, 78, u(68), 12);
        ctx.fill();
        ctx.fillStyle = "#12345b";
        ctx.font = `800 ${fs(27)}px Montserrat, sans-serif`;
        ctx.textAlign = "center";
        ctx.fillText("GI", 94, headerY + u(44));
        ctx.textAlign = "left";
      }
      ctx.strokeStyle = "rgba(167,126,56,.48)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(205, headerY + u(67));
      ctx.lineTo(680, headerY + u(67));
      ctx.stroke();
      ctx.fillStyle = "#173b63";
      const claimText = "VERTRAUEN  ·  ERFAHRUNG  ·  IMMOBILIEN";
      ctx.font = `700 ${fs(12.5)}px Montserrat, sans-serif`;
      const claimW = ctx.measureText(claimText).width + 32;
      const claimH = u(34);
      const claimX = 1024 - claimW;
      const claimY = headerY + (u(76) - claimH) / 2;
      ctx.fillStyle = "#ffffff";
      rounded(claimX, claimY, claimW, claimH, claimH / 2);
      ctx.fill();
      ctx.strokeStyle = "#e4d4ad";
      ctx.lineWidth = 1.2;
      rounded(claimX, claimY, claimW, claimH, claimH / 2);
      ctx.stroke();
      ctx.fillStyle = "#173b63";
      ctx.textAlign = "center";
      ctx.fillText(claimText, claimX + claimW / 2, claimY + u(21.5));
      ctx.textAlign = "left";

      // Hero-Bereich
      const photoY = u(112);
      const photoH = u(405);
      ctx.save();
      rounded(25, photoY, 1030, photoH, 22);
      ctx.clip();
      ctx.fillStyle = "#d4ecfc";
      ctx.fillRect(25, photoY, 1030, photoH);
      if (photos.length) imageCover(photos[0], 25, photoY, 1030, photoH, 0.62);

      const heroWash = ctx.createLinearGradient(25, photoY, 1055, photoY);
      heroWash.addColorStop(0, "rgba(212,236,252,.98)");
      heroWash.addColorStop(0.27, "rgba(212,236,252,.98)");
      heroWash.addColorStop(0.38, "rgba(212,236,252,0)");
      heroWash.addColorStop(1, "rgba(212,236,252,0)");
      ctx.fillStyle = heroWash;
      ctx.fillRect(25, photoY, 1030, photoH);

      ctx.fillStyle = "rgba(37,99,235,.10)";
      ctx.beginPath();
      ctx.moveTo(25, photoY);
      ctx.lineTo(118, photoY);
      ctx.lineTo(25, photoY + u(92));
      ctx.closePath();
      ctx.fill();

      if (badge) {
        ctx.font = `700 ${fs(15)}px Montserrat, sans-serif`;
        const badgeWidth = Math.min(
          245,
          Math.max(150, ctx.measureText(badge).width + 58),
        );
        ctx.fillStyle = "#16a34a";
        rounded(58, photoY + u(30), badgeWidth, u(40), u(20));
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(80, photoY + u(50), u(10), 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#16a34a";
        ctx.lineWidth = 2.4;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(76, photoY + u(50));
        ctx.lineTo(79, photoY + u(53));
        ctx.lineTo(85, photoY + u(47));
        ctx.stroke();
        ctx.fillStyle = "#ffffff";
        ctx.font = `700 ${fs(14)}px Montserrat, sans-serif`;
        ctx.fillText(badge, 101, photoY + u(56));
      }
      if (propertyType) {
        ctx.fillStyle = "#174364";
        ctx.font = `700 ${fs(13)}px Montserrat, sans-serif`;
        lines(
          propertyType.toLocaleUpperCase("de-DE"),
          60,
          photoY + u(112),
          245,
          u(17),
          2,
          "Objektart",
        );
      }

      const heroTextWidth = 420;
      const titleY = photoY + u(150);
      let heroTextLayout = null;
      for (let subtitleSize = fs(14); subtitleSize >= fs(12) && !heroTextLayout; subtitleSize--) {
        ctx.font = `600 ${subtitleSize}px Montserrat, sans-serif`;
        const subtitleLines = wrapLines(subtitle, heroTextWidth);
        const subtitleFits = subtitleLines.length <= 4 &&
          subtitleLines.every((line) => ctx.measureText(line).width <= heroTextWidth);
        if (!subtitleFits) continue;
        const subtitleLineHeight = subtitleSize * 1.35;
        for (let titleSize = fs(38); titleSize >= fs(19); titleSize--) {
          ctx.font = `800 ${titleSize}px Montserrat, sans-serif`;
          const titleLines = wrapLines(title, heroTextWidth);
          const titleLineHeight = titleSize * 1.15;
          const subtitleY = titleLines.length
            ? titleY + (titleLines.length - 1) * titleLineHeight + u(26)
            : titleY;
          const lastY = subtitleLines.length
            ? subtitleY + (subtitleLines.length - 1) * subtitleLineHeight
            : titleLines.length
              ? titleY + (titleLines.length - 1) * titleLineHeight
              : titleY;
          if (titleLines.length <= 6 &&
              titleLines.every((line) => ctx.measureText(line).width <= heroTextWidth) &&
              lastY <= photoY + u(325)) {
            heroTextLayout = { titleSize, titleLineHeight, titleLines, subtitleSize, subtitleLineHeight, subtitleLines, subtitleY };
            break;
          }
        }
      }
      if (!heroTextLayout) {
        throw new Error("Überschrift oder Untertitel ist zu lang für den Flyer. Bitte kürzen Sie die Angabe.");
      }
      ctx.save();
      ctx.strokeStyle = "rgba(212,236,252,.9)";
      ctx.lineWidth = 4;
      ctx.lineJoin = "round";
      ctx.shadowColor = "rgba(212,236,252,.95)";
      ctx.shadowBlur = 8;
      if (title) {
        ctx.fillStyle = "#061d4b";
        ctx.font = `800 ${heroTextLayout.titleSize}px Montserrat, sans-serif`;
        heroTextLayout.titleLines.forEach((line, i) => ctx.strokeText(line, 58, titleY + i * heroTextLayout.titleLineHeight));
        lines(title, 58, titleY, heroTextWidth, heroTextLayout.titleLineHeight, 6, "Überschrift");
      }

      if (subtitle) {
        ctx.fillStyle = "#0c2d55";
        ctx.font = `600 ${heroTextLayout.subtitleSize}px Montserrat, sans-serif`;
        heroTextLayout.subtitleLines.forEach((line, i) => ctx.strokeText(line, 58, heroTextLayout.subtitleY + i * heroTextLayout.subtitleLineHeight));
        lines(subtitle, 58, heroTextLayout.subtitleY, heroTextWidth, heroTextLayout.subtitleLineHeight, 4, "Untertitel");
      }
      ctx.restore();

      const isRent = inputs.offer.value === "Mieten";
      const hasColdPrice = price !== "";
      const hasWarmPrice = isRent && warmPrice !== "";
      const hasAnyPrice = hasColdPrice || hasWarmPrice;
      const hasBothRentPrices = hasColdPrice && hasWarmPrice;

      if (location) {
        icon("location", 58, photoY + photoH - u(59), "#0c2d55");
        ctx.fillStyle = "#0c2d55";
        ctx.font = `600 ${fs(18)}px Montserrat, sans-serif`;
        lines(
          location,
          91,
          photoY + photoH - u(38),
          212,
          u(24),
          2,
          "Ort oder Stadtteil",
        );
      }

      // Preis-Darstellung
      if (hasAnyPrice) {
        if (priceStyle === "pill") {
          const pillY = photoY + photoH - u(58);
          const pillH = u(42);
          let pillText = "";
          if (hasBothRentPrices) {
            pillText = `Kaltmiete ${price}  ·  Warmmiete ${warmPrice}`;
          } else if (isRent) {
            pillText = hasColdPrice
              ? `Kaltmiete ${price} / Monat`
              : `Warmmiete ${warmPrice} / Monat`;
          } else if (inputs.offer.value === "Kaufen") {
            pillText = `Kaufpreis ${price}`;
          } else {
            pillText = `Preis ${price}`;
          }
          const pillMaxW = 430;
          let pillFont = fs(14);
          ctx.font = `700 ${pillFont}px Montserrat, sans-serif`;
          while (
            ctx.measureText(pillText).width > pillMaxW - 34 &&
            pillFont > fs(10)
          ) {
            pillFont--;
            ctx.font = `700 ${pillFont}px Montserrat, sans-serif`;
          }
          const pillW = Math.min(
            pillMaxW,
            Math.max(220, ctx.measureText(pillText).width + 34),
          );
          const pillX = 1055 - pillW;
          ctx.fillStyle = "rgba(14,39,62,.94)";
          rounded(pillX, pillY, pillW, pillH, pillH / 2);
          ctx.fill();
          ctx.fillStyle = "#ffffff";
          ctx.fillText(pillText, pillX + 17, pillY + u(27));
        } else {
          const priceWidth = 332;
          const priceHeight = u(hasBothRentPrices ? 124 : 94);
          const priceX = 698;
          const priceY = photoY + photoH - priceHeight - u(18);
          ctx.shadowColor = "rgba(15,42,71,.16)";
          ctx.shadowBlur = 22;
          ctx.shadowOffsetY = 7;
          ctx.fillStyle = "rgba(245,248,249,.9)";
          rounded(priceX, priceY, priceWidth, priceHeight, 16);
          ctx.fill();
          ctx.shadowColor = "transparent";
          ctx.shadowBlur = 0;
          ctx.shadowOffsetY = 0;
          ctx.save();
          rounded(priceX, priceY, priceWidth, priceHeight, 16);
          ctx.clip();
          if (photos.length) {
            ctx.filter = `blur(${fs(14)}px)`;
            imageCover(photos[0], 25, photoY, 1030, photoH, 0.62);
          } else {
            ctx.fillStyle = "#e7edf0";
            ctx.fillRect(priceX, priceY, priceWidth, priceHeight);
          }
          ctx.filter = "none";
          ctx.fillStyle = "rgba(255,255,255,.9)";
          ctx.fillRect(priceX, priceY, priceWidth, priceHeight);
          ctx.restore();
          ctx.strokeStyle = "rgba(255,255,255,.94)";
          ctx.lineWidth = 1.5;
          rounded(priceX, priceY, priceWidth, priceHeight, 16);
          ctx.stroke();
          ctx.fillStyle = isRent ? "#15803d" : "#2563eb";
          rounded(priceX + 15, priceY + u(16), 4, priceHeight - u(32), 2);
          ctx.fill();

          const drawPriceAmount = (value, baseline, size, availableWidth) => {
            const baseSize = fs(size);
            ctx.font = `800 ${baseSize}px Montserrat, sans-serif`;
            const measuredWidth = ctx.measureText(value).width;
            const fontSize =
              measuredWidth > availableWidth
                ? Math.max(
                    fs(20),
                    Math.floor((baseSize * availableWidth) / measuredWidth),
                  )
                : baseSize;
            ctx.font = `800 ${fontSize}px Montserrat, sans-serif`;
            ctx.textAlign = "right";
            ctx.fillText(value, priceX + priceWidth - 18, baseline);
            ctx.textAlign = "left";
          };
          if (hasBothRentPrices) {
            ctx.fillStyle = "#536a7b";
            ctx.font = `700 ${fs(9)}px Montserrat, sans-serif`;
            ctx.fillText("MIETE PRO MONAT", priceX + 29, priceY + u(20));
            ctx.fillStyle = "#315675";
            ctx.font = `600 ${fs(12)}px Montserrat, sans-serif`;
            ctx.fillText("Kaltmiete", priceX + 29, priceY + u(53));
            drawPriceAmount(price, priceY + u(54), 30, priceWidth - 132);
            ctx.strokeStyle = "rgba(49,86,117,.2)";
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(priceX + 28, priceY + u(64));
            ctx.lineTo(priceX + priceWidth - 16, priceY + u(64));
            ctx.stroke();
            ctx.fillStyle = "#315675";
            ctx.font = `600 ${fs(12)}px Montserrat, sans-serif`;
            ctx.fillText("Warmmiete", priceX + 29, priceY + u(97));
            drawPriceAmount(warmPrice, priceY + u(98), 30, priceWidth - 132);
          } else {
            const singleLabel = isRent
              ? hasColdPrice
                ? "KALTMIETE / MONAT"
                : "WARMMIETE / MONAT"
              : inputs.offer.value === "Kaufen"
                ? "KAUFPREIS"
                : "PREIS";
            ctx.fillStyle = "#536a7b";
            ctx.font = `700 ${fs(11)}px Montserrat, sans-serif`;
            ctx.fillText(singleLabel, priceX + 29, priceY + u(28));
            drawPriceAmount(
              hasColdPrice ? price : warmPrice,
              priceY + u(69),
              38,
              priceWidth - 32,
            );
          }
        }
      }
      ctx.restore();

      // Kennzahlen-Leiste
      const visibleFacts = facts.filter((fact) => fact[1]);
      const factY = photoY + photoH + u(22);
      const factHeight = visibleFacts.length ? u(134) : 0;
      const cardGap = 14;
      const factCardWidth =
        (1030 - cardGap * Math.max(visibleFacts.length - 1, 0)) /
        Math.max(visibleFacts.length, 1);
      visibleFacts.forEach((fact, i) => {
        const x = 25 + i * (factCardWidth + cardGap);
        ctx.save();
        ctx.shadowColor = "rgba(18,52,91,.08)";
        ctx.shadowBlur = 16;
        ctx.shadowOffsetY = 4;
        rounded(x, factY, factCardWidth, factHeight, 18);
        ctx.fillStyle = "#ffffff";
        ctx.fill();
        ctx.restore();
        ctx.strokeStyle = "#d2e2f3";
        ctx.lineWidth = 1.2;
        rounded(x, factY, factCardWidth, factHeight, 18);
        ctx.stroke();

        const center = x + factCardWidth / 2;
        const iconY = factY + u(31);
        ctx.fillStyle =
          fact[0] === "availability" && propertyStatus === "available"
            ? "#ecfdf3"
            : "#ebf3fc";
        ctx.beginPath();
        ctx.arc(center, iconY, u(19), 0, Math.PI * 2);
        ctx.fill();
        icon(
          fact[0],
          center - 12,
          iconY - 12,
          fact[0] === "availability" && propertyStatus === "available"
            ? "#15803d"
            : "#12345b",
        );

        ctx.textAlign = "center";
        const factValue = fact[1] + fact[3];
        if (fact[0] === "availability" && propertyStatus === "available") {
          ctx.font = `800 ${fs(20)}px Montserrat, sans-serif`;
          const pillWidth = Math.min(
            factCardWidth - 20,
            ctx.measureText(factValue).width + 28,
          );
          ctx.fillStyle = "#ecfdf3";
          rounded(
            center - pillWidth / 2,
            factY + u(60),
            pillWidth,
            u(34),
            u(17),
          );
          ctx.fill();
          ctx.strokeStyle = "#bbf7d0";
          ctx.lineWidth = 1;
          rounded(
            center - pillWidth / 2,
            factY + u(60),
            pillWidth,
            u(34),
            u(17),
          );
          ctx.stroke();
          ctx.fillStyle = "#15803d";
          lines(
            factValue,
            center,
            factY + u(83),
            pillWidth - 14,
            u(26),
            1,
            "Verfügbarkeit",
          );
        } else {
          ctx.fillStyle = "#0b223d";
          ctx.font = `800 ${fs(25)}px Montserrat, sans-serif`;
          lines(
            factValue,
            center,
            factY + u(85),
            factCardWidth - 22,
            u(28),
            1,
            fact[2],
          );
        }
        ctx.fillStyle = "#475569";
        ctx.font = `600 ${fs(14)}px Montserrat, sans-serif`;
        ctx.fillText(fact[2], center, factY + u(115));
        ctx.textAlign = "left";
      });

      // Fotogalerie
      const galleryTitleY = factY + factHeight + u(42);
      ctx.fillStyle = "#2563eb";
      rounded(25, galleryTitleY - u(18), 42, u(4), 2);
      ctx.fill();
      ctx.fillStyle = "#12345b";
      ctx.font = `800 ${fs(27)}px Montserrat, sans-serif`;
      ctx.fillText("Einblicke in die Immobilie", 82, galleryTitleY);
      const gallery = photos.slice(1, 4);
      const galleryY = galleryTitleY + u(22);
      const galleryH = u(186);
      if (gallery.length) {
        gallery.forEach((photo, i) => {
          const width = (1030 - 18 * (gallery.length - 1)) / gallery.length;
          const x = 25 + i * (width + 18);
          ctx.save();
          rounded(x, galleryY, width, galleryH, 12);
          ctx.clip();
          imageCover(photo, x, galleryY, width, galleryH);
          ctx.restore();
          ctx.strokeStyle = "rgba(16,42,67,.12)";
          ctx.lineWidth = 1;
          rounded(x, galleryY, width, galleryH, 12);
          ctx.stroke();
        });
      } else {
        ctx.fillStyle = "rgba(255,255,255,.56)";
        rounded(25, galleryY, 1030, galleryH, 12);
        ctx.fill();
        ctx.fillStyle = "#536a7b";
        ctx.font = `500 ${fs(16)}px Montserrat, sans-serif`;
        ctx.fillText(
          "Weitere Objektbilder können im Editor hinzugefügt werden.",
          50,
          galleryY + u(45),
        );
      }

      // Lage & Ausstattung
      const detailsY = galleryY + galleryH + u(30);
      const leftX = 25,
        leftW = 505,
        rightX = 550,
        rightW = 505;
      const detailsHeight = u(238);
      const cardPad = 24;
      [leftX, rightX].forEach((x, index) => {
        const width = index === 0 ? leftW : rightW;
        ctx.save();
        ctx.shadowColor = "rgba(18,52,91,.07)";
        ctx.shadowBlur = 16;
        ctx.shadowOffsetY = 4;
        rounded(x, detailsY, width, detailsHeight, 18);
        ctx.fillStyle = "#ffffff";
        ctx.fill();
        ctx.restore();
        ctx.strokeStyle = "#d2e2f3";
        ctx.lineWidth = 1.2;
        rounded(x, detailsY, width, detailsHeight, 18);
        ctx.stroke();
      });

      ctx.fillStyle = "#12345b";
      ctx.font = `800 ${fs(27)}px Montserrat, sans-serif`;
      icon("location", leftX + cardPad, detailsY + u(18), "#2563eb");
      ctx.fillText(
        "Lage & Objekt",
        leftX + cardPad + 38,
        detailsY + u(42),
      );
      ctx.fillStyle = "#173f66";
      ctx.font = `700 ${fs(17)}px Montserrat, sans-serif`;
      let detailY = detailsY + u(76);
      if (location) {
        const locationLines = wrappedText(
          location,
          leftX + cardPad,
          detailY,
          leftW - cardPad * 2,
          u(23),
          2,
          "Ort oder Stadtteil",
        );
        detailY += locationLines * u(24) + u(4);
      }
      if (extraDetails.length) {
        ctx.fillStyle = "#2563eb";
        ctx.font = `600 ${fs(14)}px Montserrat, sans-serif`;
        const extraLines = wrappedText(
          extraDetails.join("  ·  "),
          leftX + cardPad,
          detailY,
          leftW - cardPad * 2,
          u(20),
          2,
          "Objektdetails",
        );
        detailY += extraLines * u(22) + u(6);
      }
      if (description) {
        ctx.fillStyle = "#475569";
        ctx.font = `500 ${fs(14)}px Montserrat, sans-serif`;
        wrappedText(
          description,
          leftX + cardPad,
          detailY,
          leftW - cardPad * 2,
          u(20),
          3,
          "Lagebeschreibung",
        );
      }

      icon("sparkles", rightX + cardPad, detailsY + u(18), "#15803d");
      ctx.fillStyle = "#12345b";
      ctx.font = `800 ${fs(22)}px Montserrat, sans-serif`;
      ctx.fillText(
        "Ausstattung & Highlights",
        rightX + cardPad + 38,
        detailsY + u(42),
      );

      const chipAreaX = rightX + cardPad;
      const chipAreaW = rightW - cardPad * 2;
      const chipGapX = 10;
      const chipGapY = u(8);
      const chipW = (chipAreaW - chipGapX) / 2;
      const chipH = u(44);
      const chipStartY = detailsY + u(62);
      const chipTextLineHeight = u(14);
      features.forEach((feature, index) => {
        const column = index % 2;
        const row = Math.floor(index / 2);
        const chipX = chipAreaX + column * (chipW + chipGapX);
        const chipY = chipStartY + row * (chipH + chipGapY);
        ctx.fillStyle = "#ecfdf3";
        rounded(chipX, chipY, chipW, chipH, 11);
        ctx.fill();
        ctx.strokeStyle = "#bbf7d0";
        ctx.lineWidth = 1;
        rounded(chipX, chipY, chipW, chipH, 11);
        ctx.stroke();
        drawCheckBadge(chipX + 12, chipY + (chipH - u(18)) / 2, u(18));
        ctx.fillStyle = "#14532d";
        ctx.font = `600 ${fs(11.5)}px Montserrat, sans-serif`;
        const textX = chipX + 38;
        const textWidth = chipW - 48;
        wrappedText(
          feature,
          textX,
          chipY,
          textWidth,
          chipTextLineHeight,
          2,
          "Ausstattungspunkt",
          chipH,
          u(11),
        );
      });

      // QR-CTA Box
      const footerY = h - u(106);
      const ctaY = footerY - u(215);
      const ctaH = u(190);
      const ctaGradient = ctx.createLinearGradient(25, ctaY, 1055, ctaY + ctaH);
      ctaGradient.addColorStop(0, "#fff8e9");
      ctaGradient.addColorStop(0.5, "#e8f4f6");
      ctaGradient.addColorStop(1, "#c8e5f6");
      ctx.fillStyle = ctaGradient;
      rounded(25, ctaY, 1030, ctaH, 19);
      ctx.fill();
      ctx.strokeStyle = "#b2d8ed";
      ctx.lineWidth = 1;
      rounded(25, ctaY, 1030, ctaH, 19);
      ctx.stroke();
      const ctaPadX = 58;
      ctx.fillStyle = "#20577e";
      ctx.font = `700 ${fs(12)}px Montserrat, sans-serif`;
      lines(
        inputs["cta-kicker"].value,
        ctaPadX,
        ctaY + u(42),
        550,
        u(18),
        1,
        "Kontakt-Hinweis",
      );
      ctx.fillStyle = "#103554";
      ctx.font = `800 ${fs(22)}px Montserrat, sans-serif`;
      const ctaTitleHeight = lines(
        inputs["cta-title"].value,
        ctaPadX,
        ctaY + u(78),
        550,
        u(32),
        2,
        "Kontaktüberschrift",
      );
      ctx.fillStyle = "#204967";
      ctx.font = `500 ${fs(15)}px Montserrat, sans-serif`;
      lines(
        inputs["cta-description"].value,
        ctaPadX,
        ctaY + u(78) + ctaTitleHeight,
        560,
        u(22),
        2,
        "Kontakttext",
      );

      const divX = 640;
      ctx.strokeStyle = "#a3cbe3";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(divX, ctaY + u(26));
      ctx.lineTo(divX, ctaY + ctaH - u(26));
      ctx.stroke();
      ctx.fillStyle = "#103554";
      ctx.font = `700 ${fs(14)}px Montserrat, sans-serif`;
      lines(
        inputs["qr-title"].value,
        divX + 26,
        ctaY + u(57),
        190,
        u(20),
        2,
        "QR-Überschrift",
      );
      ctx.fillStyle = "#20577e";
      ctx.font = `500 ${fs(13)}px Montserrat, sans-serif`;
      lines(
        inputs["qr-hint"].value,
        divX + 26,
        ctaY + u(105),
        190,
        u(18),
        2,
        "QR-Hinweis",
      );

      const qrSize = u(102);
      const qrCardW = qrSize + 24;
      const qrCardH = qrSize + u(38);
      const qrCardX = 25 + 1030 - qrCardW - 26;
      const arrowWidth = u(42);
      drawArrow(
        qrCardX - u(10) - arrowWidth,
        ctaY + u(151),
        arrowWidth,
      );
      const qrCardY = ctaY + (ctaH - qrCardH) / 2;
      ctx.fillStyle = "#ffffff";
      ctx.shadowColor = "rgba(15,42,71,.10)";
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 3;
      rounded(qrCardX, qrCardY, qrCardW, qrCardH, 12);
      ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      const qrX = qrCardX + 12;
      const qrY = qrCardY + 10;
      if (loaded[1]) {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(loaded[1], qrX, qrY, qrSize, qrSize);
        ctx.imageSmoothingEnabled = true;
      } else {
        ctx.strokeStyle = "#94a3b8";
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 4]);
        ctx.strokeRect(qrX, qrY, qrSize, qrSize);
        ctx.setLineDash([]);
        ctx.fillStyle = "#475569";
        ctx.textAlign = "center";
        ctx.font = `600 ${fs(12)}px Montserrat, sans-serif`;
        ctx.fillText("QR-Code", qrX + qrSize / 2, qrY + qrSize / 2);
      }
      ctx.fillStyle = "#0b223d";
      ctx.textAlign = "center";
      ctx.font = `800 ${fs(11)}px Montserrat, sans-serif`;
      lines(
        inputs["qr-caption"].value,
        qrCardX + qrCardW / 2,
        qrY + qrSize + u(21),
        qrCardW - 12,
        u(14),
        1,
        "QR-Beschriftung",
      );
      ctx.textAlign = "left";

      // Footer
      const footerGradient = ctx.createLinearGradient(0, footerY, 1080, footerY);
      footerGradient.addColorStop(0, "#f9f0dc");
      footerGradient.addColorStop(0.55, "#e7f2f4");
      footerGradient.addColorStop(1, "#d4eaf8");
      ctx.fillStyle = footerGradient;
      ctx.fillRect(0, footerY, 1080, h - footerY);
      ctx.fillStyle = "#c8a05b";
      ctx.beginPath();
      ctx.moveTo(1015, footerY);
      ctx.lineTo(1080, footerY);
      ctx.lineTo(1080, h);
      ctx.lineTo(1050, h);
      ctx.closePath();
      ctx.fill();

      const whatsapp = inputs.whatsapp.value.trim();
      const phone = inputs.phone.value.trim();
      const samePhoneNumber =
        whatsapp &&
        phone &&
        whatsapp.replace(/[^\d+]/g, "") === phone.replace(/[^\d+]/g, "");
      const footerContacts = [["email", inputs.email.value.trim(), "E-Mail"]];
      if (samePhoneNumber) {
        footerContacts.push(["phone-whatsapp", phone, "Telefon und WhatsApp"]);
      } else {
        if (whatsapp) footerContacts.push(["whatsapp", whatsapp, "WhatsApp"]);
        if (phone) footerContacts.push(["phone", phone, "Telefon"]);
      }
      footerContacts.push(["site", inputs.site.value.trim(), "Website"]);
      const visibleFooterContacts = footerContacts.filter(
        (contact) => contact[1],
      );
      const footerWidth = 970 / Math.max(visibleFooterContacts.length, 1);
      visibleFooterContacts.forEach(([type, value, label], index) => {
        const x = 45 + index * footerWidth;
        if (index > 0) {
          ctx.strokeStyle = "#a6cde3";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x - 16, footerY + u(20));
          ctx.lineTo(x - 16, footerY + u(87));
          ctx.stroke();
        }
        ctx.save();
        const iconScale = type === "phone" || type === "phone-whatsapp" ? 1.55 : 1.15;
        ctx.translate(x, footerY + u(35));
        ctx.scale(iconScale, iconScale);
        icon(type === "phone-whatsapp" ? "phone" : type, 0, 0, "#184e77");
        ctx.restore();
        ctx.fillStyle = "#315d7a";
        ctx.font = `700 ${fs(10)}px Montserrat, sans-serif`;
        ctx.fillText(label.toLocaleUpperCase("de-DE"), x + 40, footerY + u(43));
        ctx.fillStyle = "#103554";
        ctx.font = `600 ${fs(13)}px Montserrat, sans-serif`;
        contactLines(
          value,
          x + 40,
          footerY + u(68),
          footerWidth - 60,
          2,
          label,
          isA4,
        );
      });

      ready = true;
      download.disabled = false;
      print.disabled = false;
      status.textContent = "Aktuell · Änderungen werden live angezeigt";
    } catch (err) {
      if (current !== revision) return;
      error.textContent = err.message;
      error.hidden = false;
      status.textContent = "Bitte Eingabe prüfen";
    }
  }

  photoItems.forEach(wirePhotoItem);
  updateImageCount();
  syncPriceFields();
  updateCounters();

  Object.entries(inputs)
    .filter(([name]) => name !== "qr-url" && name !== "offer")
    .forEach(([, input]) => {
      if (!input) return;
      const eventName = input.tagName === "SELECT" ? "change" : "input";
      input.addEventListener(eventName, () => {
        updateCounters();
        render();
      });
    });

  inputs.offer.addEventListener("change", () => {
    syncPriceFields();
    render();
  });
  format.addEventListener("change", render);

  inputs["qr-url"].addEventListener("input", () => {
    window.clearTimeout(qrTimer);
    qrSource = "";
    qrRevision++;
    qrStatus.textContent = "QR-Code wird aktualisiert …";
    render();
    qrTimer = window.setTimeout(updateQr, 350);
  });

  if (uploadInput)
    uploadInput.addEventListener("change", () =>
      addFiles(uploadInput.files || []),
    );
  dropzone.addEventListener("dragover", (event) => {
    event.preventDefault();
    dropzone.classList.add("is-drag-over");
  });
  dropzone.addEventListener("dragleave", (event) => {
    if (!dropzone.contains(event.relatedTarget))
      dropzone.classList.remove("is-drag-over");
  });
  dropzone.addEventListener("drop", (event) => {
    event.preventDefault();
    dropzone.classList.remove("is-drag-over");
    addFiles(event.dataTransfer.files || []);
  });

  reset.addEventListener("click", () => {
    if (!window.confirm("Alle Änderungen an diesem Flyer zurücksetzen?"))
      return;
    fields.forEach((name) => {
      if (inputs[name]) inputs[name].value = initialValues[name];
    });
    syncPriceFields();
    updateCounters();
    photoItems
      .filter((item) => item.isLocal)
      .forEach((item) => {
        cache.delete(item.src);
        URL.revokeObjectURL(item.src);
        item.card.remove();
      });
    photoItems.splice(0, photoItems.length, ...initialPhotoItems);
    photoItems.forEach((item) => {
      item.input.checked = item.initialChecked;
      item.checked = item.initialChecked;
      photoGrid.appendChild(item.card);
    });
    updateImageCount();
    error.hidden = true;
    updateQr();
  });

  download.addEventListener("click", () => {
    if (!ready) return;
    try {
      canvas.toBlob((blob) => {
        if (!blob) {
          error.textContent = "Der Flyer konnte nicht heruntergeladen werden.";
          error.hidden = false;
          return;
        }
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = "immobilien-flyer-" + format.value + ".png";
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      }, "image/png");
    } catch {
      error.textContent =
        "Der Download ist nicht möglich. Prüfen Sie, ob alle ausgewählten Bilder vom selben Server stammen.";
      error.hidden = false;
    }
  });

  print.addEventListener("click", async () => {
    if (format.value !== "a4") {
      format.value = "a4";
      await render();
    }
    if (ready) window.print();
  });

  render();
})();
