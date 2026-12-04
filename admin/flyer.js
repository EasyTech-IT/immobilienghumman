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

  function lines(text, x, y, width, lineHeight, maxLines, label) {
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
      ctx.moveTo(x + 9, y + 7);
      ctx.quadraticCurveTo(x + 8, y + 15, x + 17, y + 18);
      ctx.lineTo(x + 19, y + 15);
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

  function wrappedText(text, x, y, width, lineHeight, maxLines, label) {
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
    visible.forEach((value, index) =>
      ctx.fillText(value, x, y + index * lineHeight),
    );
  }

  function drawArrow(x, y, width) {
    ctx.save();
    ctx.strokeStyle = "#2877d5";
    ctx.lineWidth = 3.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(x, y + 22);
    ctx.bezierCurveTo(
      x + width * 0.35,
      y + 2,
      x + width * 0.62,
      y + 5,
      x + width,
      y + 8,
    );
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + width - 12, y - 1);
    ctx.lineTo(x + width, y + 8);
    ctx.lineTo(x + width - 12, y + 17);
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
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, 1080, h);
      ctx.fillStyle = "#f3f8ff";
      ctx.beginPath();
      ctx.moveTo(820, 0);
      ctx.lineTo(1080, 0);
      ctx.lineTo(1080, u(230));
      ctx.lineTo(930, u(160));
      ctx.closePath();
      ctx.fill();

      // Header
      const headerY = u(20);
      if (logo) {
        const logoH = u(76);
        const logoW = Math.min(115, (logoH * logo.width) / logo.height);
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
      ctx.fillStyle = "#173b63";
      ctx.font = `600 ${fs(13)}px Montserrat, sans-serif`;
      ctx.textAlign = "right";
      ctx.fillText(
        "VERTRAUEN  ·  ERFAHRUNG  ·  IMMOBILIEN",
        1024,
        headerY + u(45),
      );
      ctx.textAlign = "left";

      // Hero-Bereich
      const photoY = u(112);
      const photoH = u(405);
      ctx.save();
      rounded(25, photoY, 1030, photoH, 26);
      ctx.clip();
      ctx.fillStyle = "#eaf2fa";
      ctx.fillRect(25, photoY, 1030, photoH);
      if (photos.length) imageCover(photos[0], 25, photoY, 1030, photoH, 0.62);

      const heroWash = ctx.createLinearGradient(25, photoY, 740, photoY);
      heroWash.addColorStop(0, "rgba(239,246,255,.98)");
      heroWash.addColorStop(0.5, "rgba(239,246,255,.94)");
      heroWash.addColorStop(0.78, "rgba(239,246,255,.70)");
      heroWash.addColorStop(0.92, "rgba(239,246,255,.28)");
      heroWash.addColorStop(1, "rgba(239,246,255,0)");
      ctx.fillStyle = heroWash;
      ctx.fillRect(25, photoY, 1030, photoH);

      ctx.fillStyle = "rgba(65,139,220,.08)";
      ctx.beginPath();
      ctx.moveTo(25, photoY);
      ctx.lineTo(225, photoY);
      ctx.lineTo(25, photoY + u(210));
      ctx.closePath();
      ctx.fill();

      if (badge) {
        ctx.font = `700 ${fs(15)}px Montserrat, sans-serif`;
        const badgeWidth = Math.min(
          290,
          Math.max(150, ctx.measureText(badge).width + 58),
        );
        ctx.fillStyle = "#2f984b";
        rounded(58, photoY + u(34), badgeWidth, u(42), u(21));
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(80, photoY + u(55), u(11.5), 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#2f984b";
        ctx.lineWidth = 2.8;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(74, photoY + u(55));
        ctx.lineTo(79, photoY + u(60));
        ctx.lineTo(87, photoY + u(50));
        ctx.stroke();
        ctx.fillStyle = "#ffffff";
        ctx.font = `700 ${fs(14)}px Montserrat, sans-serif`;
        ctx.fillText(badge, 100, photoY + u(60));
      }
      if (propertyType) {
        ctx.fillStyle = "#315675";
        ctx.font = `700 ${fs(14)}px Montserrat, sans-serif`;
        ctx.fillText(
          propertyType.toLocaleUpperCase("de-DE"),
          60,
          photoY + u(112),
        );
      }
      if (title) {
        ctx.fillStyle = "#12345b";
        ctx.font = `800 ${fs(42)}px Montserrat, sans-serif`;
        lines(title, 58, photoY + u(164), 565, u(49), 3, "Überschrift");
      }

      const isRent = inputs.offer.value === "Mieten";
      const hasColdPrice = price !== "";
      const hasWarmPrice = isRent && warmPrice !== "";
      const hasAnyPrice = hasColdPrice || hasWarmPrice;
      const hasBothRentPrices = hasColdPrice && hasWarmPrice;

      if (location) {
        const locY =
          hasAnyPrice && priceStyle === "pill"
            ? photoY + photoH - u(78)
            : photoY + photoH - u(45);
        ctx.fillStyle = "#183d63";
        ctx.font = `600 ${fs(20)}px Montserrat, sans-serif`;
        const locationHeight = lines(
          location,
          60,
          locY,
          550,
          u(25),
          2,
          "Ort oder Stadtteil",
        );
        const accentY = locY + locationHeight - u(16);
        ctx.fillStyle = "#2877d5";
        rounded(60, accentY, 64, u(4.5), 2.5);
        ctx.fill();
      }

      // Preis-Darstellung
      if (hasAnyPrice) {
        if (priceStyle === "pill") {
          // Dezente Preis-Pill links unten unter dem Ort – das Foto rechts bleibt vollständig sichtbar
          const pillY = photoY + photoH - u(52);
          const pillH = u(36);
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
          ctx.font = `700 ${fs(15)}px Montserrat, sans-serif`;
          const pillW = Math.min(560, ctx.measureText(pillText).width + 36);
          ctx.fillStyle = "#12345b";
          rounded(58, pillY, pillW, pillH, pillH / 2);
          ctx.fill();
          ctx.fillStyle = "#ffffff";
          ctx.fillText(pillText, 76, pillY + u(23.5));
        } else {
          // Optionale Karte unten rechts
          const priceWidth = 330;
          const priceHeight = u(hasBothRentPrices ? 98 : 74);
          const priceX = 695;
          const priceY = photoY + photoH - priceHeight - u(20);
          ctx.shadowColor = "rgba(15,42,71,.16)";
          ctx.shadowBlur = 16;
          ctx.shadowOffsetY = 4;
          ctx.fillStyle = "rgba(255,255,255,.94)";
          rounded(priceX, priceY, priceWidth, priceHeight, 16);
          ctx.fill();
          ctx.shadowColor = "transparent";
          ctx.shadowBlur = 0;
          ctx.shadowOffsetY = 0;
          ctx.save();
          rounded(priceX, priceY, priceWidth, priceHeight, 16);
          ctx.clip();
          if (photos.length) {
            ctx.filter = `blur(${fs(8)}px)`;
            imageCover(photos[0], 25, photoY, 1030, photoH, 0.62);
          } else {
            ctx.fillStyle = "#eaf2fa";
            ctx.fillRect(priceX, priceY, priceWidth, priceHeight);
          }
          ctx.filter = "none";
          ctx.fillStyle = "rgba(255,255,255,.76)";
          ctx.fillRect(priceX, priceY, priceWidth, priceHeight);
          ctx.restore();
          ctx.strokeStyle = "#dce7f2";
          ctx.lineWidth = 1.5;
          rounded(priceX, priceY, priceWidth, priceHeight, 16);
          ctx.stroke();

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
            ctx.fillStyle = "#526e86";
            ctx.font = `700 ${fs(9)}px Montserrat, sans-serif`;
            ctx.fillText("MIETE PRO MONAT", priceX + 16, priceY + u(17));
            ctx.fillStyle = "#315675";
            ctx.font = `600 ${fs(12)}px Montserrat, sans-serif`;
            ctx.fillText("Kaltmiete", priceX + 16, priceY + u(43));
            drawPriceAmount(price, priceY + u(44), 28, priceWidth - 120);
            ctx.strokeStyle = "rgba(49,86,117,.2)";
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(priceX + 15, priceY + u(52));
            ctx.lineTo(priceX + priceWidth - 15, priceY + u(52));
            ctx.stroke();
            ctx.fillStyle = "#315675";
            ctx.font = `600 ${fs(12)}px Montserrat, sans-serif`;
            ctx.fillText("Warmmiete", priceX + 16, priceY + u(82));
            drawPriceAmount(warmPrice, priceY + u(83), 28, priceWidth - 120);
          } else {
            const singleLabel = isRent
              ? hasColdPrice
                ? "KALTMIETE / MONAT"
                : "WARMMIETE / MONAT"
              : inputs.offer.value === "Kaufen"
                ? "KAUFPREIS"
                : "PREIS";
            ctx.fillStyle = "#526e86";
            ctx.font = `700 ${fs(11)}px Montserrat, sans-serif`;
            ctx.fillText(singleLabel, priceX + 16, priceY + u(23));
            drawPriceAmount(
              hasColdPrice ? price : warmPrice,
              priceY + u(57),
              33,
              priceWidth - 32,
            );
          }
        }
      }
      ctx.restore();

      // Kennzahlen-Leiste
      const factY = photoY + photoH + u(22);
      const factHeight = u(132);
      ctx.fillStyle = "#f0f6ff";
      rounded(25, factY, 1030, factHeight, 22);
      ctx.fill();
      facts.forEach((fact, i) => {
        const width = 1030 / 4;
        const x = 25 + i * width;
        if (i > 0) {
          ctx.strokeStyle = "#a8bfd5";
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(x, factY + u(22));
          ctx.lineTo(x, factY + factHeight - u(22));
          ctx.stroke();
        }
        if (!fact[1]) return;
        const center = x + width / 2;
        icon(fact[0], center - 13, factY + u(17), "#164a83");
        ctx.textAlign = "center";
        ctx.font = `800 ${fs(26)}px Montserrat, sans-serif`;
        const factValue = fact[1] + fact[3];
        if (fact[0] === "availability" && propertyStatus === "available") {
          const pillWidth = Math.min(
            width - 18,
            ctx.measureText(factValue).width + u(30),
          );
          ctx.fillStyle = "#dff1e3";
          rounded(
            center - pillWidth / 2,
            factY + u(67),
            pillWidth,
            u(34),
            u(17),
          );
          ctx.fill();
          ctx.fillStyle = "#214b3a";
          lines(
            factValue,
            center,
            factY + u(90),
            pillWidth - u(18),
            u(29),
            1,
            "Verfügbarkeit",
          );
        } else {
          ctx.fillStyle = "#12345b";
          lines(
            factValue,
            center,
            factY + u(77),
            width - 28,
            u(29),
            1,
            fact[2],
          );
        }
        ctx.fillStyle = "#294b6b";
        ctx.font = `500 ${fs(16)}px Montserrat, sans-serif`;
        ctx.fillText(fact[2], center, factY + u(108));
        ctx.textAlign = "left";
      });

      // Fotogalerie
      const galleryTitleY = factY + factHeight + u(42);
      ctx.fillStyle = "#2877d5";
      rounded(25, galleryTitleY - u(18), 42, u(6), 3);
      ctx.fill();
      ctx.fillStyle = "#12345b";
      ctx.font = `800 ${fs(26)}px Montserrat, sans-serif`;
      ctx.fillText("Einblicke in die Immobilie", 82, galleryTitleY);
      const gallery = photos.slice(1, 4);
      const galleryY = galleryTitleY + u(22);
      const galleryH = u(205);
      if (gallery.length) {
        gallery.forEach((photo, i) => {
          const width = (1030 - 18 * (gallery.length - 1)) / gallery.length;
          const x = 25 + i * (width + 18);
          ctx.save();
          rounded(x, galleryY, width, galleryH, 14);
          ctx.clip();
          imageCover(photo, x, galleryY, width, galleryH);
          ctx.restore();
        });
      } else {
        ctx.fillStyle = "#f0f6fb";
        rounded(25, galleryY, 1030, galleryH, 14);
        ctx.fill();
        ctx.fillStyle = "#6b8296";
        ctx.font = `500 ${fs(16)}px Montserrat, sans-serif`;
        ctx.fillText(
          "Weitere Objektbilder können im Editor hinzugefügt werden.",
          50,
          galleryY + u(45),
        );
      }

      // Lage & Ausstattung
      const detailsY = galleryY + galleryH + u(35);
      const leftX = 25,
        leftW = 465,
        rightX = 520,
        rightW = 535;
      ctx.fillStyle = "#12345b";
      ctx.font = `800 ${fs(27)}px Montserrat, sans-serif`;
      icon("location", leftX, detailsY - u(2), "#164a83");
      ctx.fillText("Lage & Objekt", leftX + 43, detailsY + u(24));
      ctx.fillStyle = "#173f66";
      ctx.font = `700 ${fs(19)}px Montserrat, sans-serif`;
      let detailY = detailsY + u(62);
      if (location) {
        wrappedText(
          location,
          leftX,
          detailY,
          leftW,
          u(25),
          2,
          "Ort oder Stadtteil",
        );
        detailY += u(35);
      }
      if (extraDetails.length) {
        ctx.fillStyle = "#526e86";
        ctx.font = `500 ${fs(15)}px Montserrat, sans-serif`;
        wrappedText(
          extraDetails.join("  ·  "),
          leftX,
          detailY,
          leftW,
          u(22),
          2,
          "Objektdetails",
        );
        detailY += u(35);
      }
      if (description) {
        ctx.fillStyle = "#294b6b";
        ctx.font = `500 ${fs(16)}px Montserrat, sans-serif`;
        wrappedText(
          description,
          leftX,
          detailY,
          leftW,
          u(23),
          3,
          "Lagebeschreibung",
        );
      }

      ctx.strokeStyle = "#c2d2e0";
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(505, detailsY - u(8));
      ctx.lineTo(505, detailsY + u(190));
      ctx.stroke();
      icon("check", rightX, detailsY - u(2), "#2f984b");
      ctx.fillStyle = "#12345b";
      ctx.font = `800 ${fs(25)}px Montserrat, sans-serif`;
      ctx.fillText("Ausstattung & Highlights", rightX + 43, detailsY + u(24));

      let chipX = rightX,
        chipY = detailsY + u(48);
      const chipGap = 9,
        chipH = u(58),
        maxChipX = rightX + rightW;
      features.forEach((feature) => {
        ctx.font = `600 ${fs(13)}px Montserrat, sans-serif`;
        const chipW = Math.min(
          rightW,
          Math.max(115, ctx.measureText(feature).width + 52),
        );
        if (chipX + chipW > maxChipX) {
          chipX = rightX;
          chipY += chipH + u(9);
        }
        ctx.fillStyle = "#e6f4e9";
        rounded(chipX, chipY, chipW, chipH, chipH / 2);
        ctx.fill();
        drawCheckBadge(chipX + 11, chipY + (chipH - u(20)) / 2, u(20));
        ctx.fillStyle = "#214b3a";
        ctx.font = `600 ${fs(13)}px Montserrat, sans-serif`;
        wrappedText(
          feature,
          chipX + 39,
          chipY + u(22),
          chipW - 48,
          u(16),
          2,
          "Ausstattungspunkt",
        );
        chipX += chipW + chipGap;
      });

      // QR-CTA Box
      const footerY = h - u(98);
      const ctaY = footerY - u(205);
      const ctaH = u(182);
      ctx.fillStyle = "#e8f2ff";
      rounded(25, ctaY, 1030, ctaH, 22);
      ctx.fill();
      ctx.fillStyle = "rgba(65,139,220,.12)";
      ctx.beginPath();
      ctx.moveTo(25, ctaY + ctaH);
      ctx.lineTo(25, ctaY + ctaH - u(40));
      ctx.lineTo(80, ctaY + ctaH);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "#12345b";
      ctx.font = `800 ${fs(24)}px Montserrat, sans-serif`;
      lines(
        "Alle Details auf einen Blick",
        60,
        ctaY + u(43),
        400,
        u(29),
        2,
        "Kontaktüberschrift",
      );
      ctx.fillStyle = "#294b6b";
      ctx.font = `500 ${fs(15)}px Montserrat, sans-serif`;
      lines(
        "Weitere Fotos, Grundrisse und das vollständige Exposé finden Sie direkt online.",
        60,
        ctaY + u(80),
        395,
        u(22),
        3,
        "Kontakttext",
      );

      ctx.strokeStyle = "#8ba9c7";
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(490, ctaY + u(24));
      ctx.lineTo(490, ctaY + ctaH - u(24));
      ctx.stroke();
      ctx.fillStyle = "#12345b";
      ctx.font = `800 ${fs(15)}px Montserrat, sans-serif`;
      ctx.fillText("INTERESSE AN DIESER IMMOBILIE?", 520, ctaY + u(65));
      ctx.fillStyle = "#294b6b";
      ctx.font = `500 ${fs(13)}px Montserrat, sans-serif`;
      lines(
        "Jetzt QR-Code scannen & Besichtigung anfragen.",
        520,
        ctaY + u(96),
        300,
        u(19),
        2,
        "QR-Hinweis",
      );

      const qrSize = u(104),
        qrX = 900,
        qrY = ctaY + u(33);
      drawArrow(850, ctaY + u(65), 32);
      ctx.fillStyle = "#ffffff";
      ctx.shadowColor = "rgba(15,42,71,.10)";
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 3;
      rounded(qrX - 10, qrY - 10, qrSize + 20, qrSize + u(43), 12);
      ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      if (loaded[1]) {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(loaded[1], qrX, qrY, qrSize, qrSize);
        ctx.imageSmoothingEnabled = true;
        ctx.fillStyle = "#12345b";
        ctx.textAlign = "center";
        ctx.font = `800 ${fs(12)}px Montserrat, sans-serif`;
        ctx.fillText("Exposé ansehen", qrX + qrSize / 2, qrY + qrSize + u(24));
      } else {
        ctx.strokeStyle = "#b7c8d6";
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 4]);
        ctx.strokeRect(qrX, qrY, qrSize, qrSize);
        ctx.setLineDash([]);
        ctx.fillStyle = "#526e86";
        ctx.textAlign = "center";
        ctx.font = `600 ${fs(12)}px Montserrat, sans-serif`;
        ctx.fillText("QR-Code", qrX + qrSize / 2, qrY + qrSize / 2);
        ctx.fillText("URL fehlt", qrX + qrSize / 2, qrY + qrSize / 2 + u(18));
        ctx.fillText("Exposé ansehen", qrX + qrSize / 2, qrY + qrSize + u(24));
      }
      ctx.textAlign = "left";

      // Footer
      ctx.fillStyle = "#12345b";
      ctx.fillRect(0, footerY, 1080, h - footerY);
      ctx.fillStyle = "#2877d5";
      ctx.beginPath();
      ctx.moveTo(1000, footerY);
      ctx.lineTo(1080, footerY);
      ctx.lineTo(1080, h);
      ctx.lineTo(1030, h);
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
          ctx.strokeStyle = "rgba(255,255,255,.42)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x - 16, footerY + u(25));
          ctx.lineTo(x - 16, footerY + u(72));
          ctx.stroke();
        }
        if (type === "phone-whatsapp") {
          icon("whatsapp", x, footerY + u(30), "#38a852");
        } else {
          icon(
            type,
            x,
            footerY + u(30),
            type === "whatsapp" ? "#38a852" : "#ffffff",
          );
        }
        ctx.fillStyle = "#ffffff";
        ctx.font = `600 ${fs(13)}px Montserrat, sans-serif`;
        contactLines(
          value,
          x + 36,
          footerY + u(52),
          footerWidth - 48,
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
