(() => {
  "use strict";

  const config = JSON.parse(
    document.getElementById("flyer-config").textContent,
  );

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

  const fields = [
    "title",
    "description",
    "property-type",
    "location",
    "price",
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
    fields.map((name) => [name, inputs[name].value]),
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

  // --------------------------------------------------
  // BILDER LADEN UND CACHEN
  // --------------------------------------------------

  function loadImage(url) {
    if (!cache.has(url)) {
      const promise = new Promise((resolve, reject) => {
        const image = new Image();

        if (/^https?:/i.test(url) || url.charAt(0) === "/") {
          image.crossOrigin = "anonymous";
        }

        image.onload = () => resolve(image);

        image.onerror = () =>
          reject(
            new Error(
              "Ein ausgewähltes Bild konnte nicht geladen werden. " +
                "Bitte wählen Sie ein anderes Bild oder prüfen Sie die Verbindung.",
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

  // --------------------------------------------------
  // BILDER AUSWÄHLEN UND ANZEIGEN
  // --------------------------------------------------

  function updateImageCount() {
    const selected = selectedPhotos();

    imageCount.textContent = selected.length + " / 4 ausgewählt";

    photoItems.forEach((item, index) => {
      const position = selected.indexOf(item);

      const label = item.card.querySelector(".flyer-image-order");

      label.textContent = item.input.checked
        ? position === 0
          ? "Hauptbild"
          : "Galeriebild " + position
        : "Nicht ausgewählt";

      item.card.dataset.photoIndex = String(index);

      item.card.classList.toggle("is-selected", item.input.checked);
    });

    const empty = document.getElementById("flyer-image-empty");

    if (empty) {
      empty.hidden = photoItems.length > 0;
    }
  }

  function movePhoto(item, offset) {
    const from = photoItems.indexOf(item);
    const to = from + offset;

    if (to < 0 || to >= photoItems.length) {
      return;
    }

    photoItems.splice(to, 0, ...photoItems.splice(from, 1));

    photoItems.forEach((photo) => {
      photoGrid.appendChild(photo.card);
    });

    updateImageCount();
    render();
  }

  function removePhoto(item) {
    const index = photoItems.indexOf(item);

    if (index < 0) {
      return;
    }

    photoItems.splice(index, 1);

    if (item.isLocal) {
      cache.delete(item.src);
      URL.revokeObjectURL(item.src);
    }

    item.card.remove();

    updateImageCount();
    render();
  }

  // --------------------------------------------------
  // NEUE BILDER HINZUFÜGEN
  // --------------------------------------------------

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

      iconElement.className = "fa " + iconName;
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

  // --------------------------------------------------
  // BILDER-INTERAKTIONEN
  // --------------------------------------------------

  function wirePhotoItem(item) {
    item.input.addEventListener("change", () => {
      if (item.input.checked && selectedPhotos().length > 4) {
        item.input.checked = false;

        error.textContent = "Ein Flyer kann bis zu vier Bilder enthalten.";

        error.hidden = false;
        return;
      }

      item.checked = item.input.checked;

      updateImageCount();
      render();
    });

    item.card.addEventListener("click", (event) => {
      const button = event.target.closest("button[data-photo-action]");

      if (!button) {
        return;
      }

      event.preventDefault();

      if (button.dataset.photoAction === "up") {
        movePhoto(item, -1);
      }

      if (button.dataset.photoAction === "down") {
        movePhoto(item, 1);
      }

      if (button.dataset.photoAction === "remove") {
        removePhoto(item);
      }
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
      if (draggedPhotoId) {
        event.preventDefault();
      }
    });

    item.card.addEventListener("drop", (event) => {
      const id = event.dataTransfer.getData("text/plain");

      if (!id || id === item.id) {
        return;
      }

      event.preventDefault();

      const dragged = photoItems.find((photo) => photo.id === id);

      if (!dragged) {
        return;
      }

      const fromIndex = photoItems.indexOf(dragged);
      let targetIndex = photoItems.indexOf(item);

      if (fromIndex < 0 || targetIndex < 0) {
        return;
      }

      photoItems.splice(fromIndex, 1);

      if (fromIndex < targetIndex) {
        targetIndex--;
      }

      photoItems.splice(targetIndex, 0, dragged);

      photoItems.forEach((photo) => {
        photoGrid.appendChild(photo.card);
      });

      updateImageCount();
      render();
    });
  }

  function addFiles(fileList) {
    const files = [...fileList];

    files.forEach(addPhoto);

    if (uploadInput) {
      uploadInput.value = "";
    }
  }

  // --------------------------------------------------
  // QR-CODE VALIDIERUNG
  // --------------------------------------------------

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
  // --------------------------------------------------
  // QR-CODE ERSTELLEN
  // --------------------------------------------------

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

        body: new URLSearchParams({
          url: value,
          csrf_token: config.csrfToken,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Der QR-Code konnte nicht erstellt werden.",
        );
      }

      if (current !== qrRevision) {
        return;
      }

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
      if (current !== qrRevision) {
        return;
      }

      qrStatus.textContent = err.message;

      render();
    }
  }

  // --------------------------------------------------
  // CANVAS HILFSFUNKTIONEN
  // --------------------------------------------------

  function rounded(x, y, w, h, r) {
    ctx.beginPath();

    ctx.roundRect(x, y, w, h, r);
  }

  function imageCover(image, x, y, w, h) {
    const scale = Math.max(w / image.width, h / image.height);

    const sw = w / scale;
    const sh = h / scale;

    ctx.drawImage(
      image,
      (image.width - sw) / 2,
      (image.height - sh) / 2,
      sw,
      sh,
      x,
      y,
      w,
      h,
    );
  }

  function lines(text, x, y, width, lineHeight, maxLines) {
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

    if (line) {
      output.push(line);
    }

    const visible = output.slice(0, maxLines);

    if (output.length > maxLines) {
      visible[maxLines - 1] += "…";
    }

    visible.forEach((value, i) => {
      while (ctx.measureText(value).width > width && value.length > 1) {
        value = value.slice(0, -2) + "…";
      }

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
        if (value) {
          ctx.fillText(value, x, y);
        }

        return;
      }
    }

    const at = label === "E-Mail" ? value.lastIndexOf("@") : -1;

    if (at > 0 && at < value.length - 1 && maxLines >= 2) {
      const parts = [value.slice(0, at + 1), value.slice(at + 1)];

      for (let size = maxSize; size >= 16; size--) {
        ctx.font = `600 ${size}px Montserrat, sans-serif`;

        if (parts.every((part) => ctx.measureText(part).width <= width)) {
          parts.forEach((part, i) => {
            ctx.fillText(part, x, y + i * lineHeight);
          });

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

      if (line) {
        output.push(line);
      }

      if (output.length <= maxLines) {
        output.forEach((value, i) => {
          ctx.fillText(value, x, y + i * lineHeight);
        });

        return;
      }
    }

    throw new Error(
      label + " ist zu lang für den Flyer. Bitte kürzen Sie die Angabe.",
    );
  }

  // --------------------------------------------------
  // ICONS
  // --------------------------------------------------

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
      ctx.rect(x + 3, y + 3, 20, 20);

      ctx.moveTo(x + 7, y + 19);
      ctx.lineTo(x + 19, y + 7);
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
      ctx.roundRect(x + 3, y + 5, 20, 18, 2);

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

  // --------------------------------------------------
  // GRÜNE HIGHLIGHT-CHECKS
  // --------------------------------------------------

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

  // --------------------------------------------------
  // TEXT UMBRECHEN
  // --------------------------------------------------

  function wrappedText(text, x, y, width, lineHeight, maxLines) {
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

    if (line) {
      output.push(line);
    }

    const visible = output.slice(0, maxLines);

    if (output.length > maxLines) {
      let last = visible[maxLines - 1].replace(/\s+$/, "");

      while (last && ctx.measureText(last + "…").width > width) {
        last = last.slice(0, -1);
      }

      visible[maxLines - 1] = last + "…";
    }

    visible.forEach((value, index) => {
      ctx.fillText(value, x, y + index * lineHeight);
    });
  }

  // --------------------------------------------------
  // KONTAKTÜBERSCHRIFT DYNAMISCH
  // --------------------------------------------------

  function interestHeading(type) {
    const value = type.toLocaleLowerCase("de-DE");

    if (/grundst(ü|u)ck/.test(value)) {
      return "Interesse an diesem Grundstück?";
    }

    if (/wohnung|apartment|appartement/.test(value)) {
      return "Interesse an dieser Wohnung?";
    }

    if (
      /doppelhaushälfte|reihenhaus|einfamilienhaus|mehrfamilienhaus|haus/.test(
        value,
      )
    ) {
      return "Interesse an diesem Haus?";
    }

    if (/gewerbe|büro|laden|halle|praxis/.test(value)) {
      return "Interesse an dieser Gewerbeimmobilie?";
    }

    return "Interesse an dieser Immobilie?";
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
  // --------------------------------------------------
  // FLYER RENDERN
  // --------------------------------------------------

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

      if (current !== revision) {
        return;
      }

      const isA4 = format.value === "a4";

      canvas.width = isA4 ? 2480 : 1080;
      canvas.height = isA4 ? 3508 : 1920;

      const scale = canvas.width / 1080;

      ctx.scale(scale, scale);

      const h = canvas.height / scale;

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
      ].filter((fact) => fact[1]);

      // --------------------------------------------------
      // HINTERGRUND UND KOPFBEREICH
      // --------------------------------------------------

      ctx.fillStyle = "#ffffff";

      ctx.fillRect(0, 0, 1080, h);

      ctx.fillStyle = "#12345b";

      ctx.fillRect(0, 0, 1080, 8);

      if (logo) {
        ctx.drawImage(logo, 55, 18, 104, (104 * logo.height) / logo.width);
      } else {
        ctx.fillStyle = "#eaf3fa";

        rounded(55, 24, 92, 72, 12);

        ctx.fill();

        ctx.fillStyle = "#12345b";
        ctx.font = "800 25px Montserrat, sans-serif";
        ctx.textAlign = "center";

        ctx.fillText("GI", 101, 69);

        ctx.textAlign = "left";
      }

      ctx.fillStyle = "#12345b";
      ctx.font = "700 20px Montserrat, sans-serif";

      ctx.fillText("Ghumman Immobilien", 178, 57);

      ctx.textAlign = "right";

      ctx.fillStyle = "#506b83";
      ctx.font = "600 15px Montserrat, sans-serif";

      ctx.fillText("EXPOSÉ", 1025, 59);

      ctx.textAlign = "left";

      // --------------------------------------------------
      // HERO-BILD
      // --------------------------------------------------

      const photoY = 126;
      const photoH = isA4 ? 422 : 600;

      ctx.save();

      rounded(55, photoY, 970, photoH, 14);

      ctx.clip();

      ctx.fillStyle = "#eaf1f6";

      ctx.fillRect(55, photoY, 970, photoH);

      if (photos.length) {
        imageCover(photos[0], 55, photoY, 970, photoH);
      }

      const overlay = ctx.createLinearGradient(55, photoY, 780, photoY);

      overlay.addColorStop(0, "rgba(11, 34, 60, .82)");

      overlay.addColorStop(0.58, "rgba(11, 34, 60, .55)");

      overlay.addColorStop(1, "rgba(11, 34, 60, 0)");

      ctx.fillStyle = overlay;

      ctx.fillRect(55, photoY, 970, photoH);

      // STATUS-BADGE

      if (badge) {
        ctx.font = `700 ${isA4 ? 14 : 17}px Montserrat, sans-serif`;

        const badgeWidth = Math.min(
          300,
          Math.max(120, ctx.measureText(badge).width + 34),
        );

        ctx.fillStyle = "#ffffff";

        rounded(82, photoY + 34, badgeWidth, 34, 17);

        ctx.fill();

        ctx.fillStyle =
          propertyStatus === "sold" ||
          propertyStatus === "reserved" ||
          propertyStatus === "rented"
            ? "#a13a3a"
            : "#12345b";

        ctx.fillText(badge, 99, photoY + 56);
      }

      // IMMOBILIENART

      if (propertyType) {
        ctx.fillStyle = "#dce8f1";

        ctx.font = `600 ${isA4 ? 15 : 18}px Montserrat, sans-serif`;

        ctx.fillText(propertyType.toLocaleUpperCase("de-DE"), 82, photoY + 101);
      }

      // TITEL

      if (title) {
        ctx.fillStyle = "#ffffff";

        ctx.font = `700 ${isA4 ? 35 : 44}px Montserrat, sans-serif`;

        lines(title, 82, photoY + 157, 630, isA4 ? 42 : 53, 3);
      }
      // --------------------------------------------------
      // LAGE UND PREIS IM HERO
      // --------------------------------------------------

      if (location) {
        ctx.fillStyle = "#e2edf5";

        ctx.font = `500 ${isA4 ? 18 : 25}px Montserrat, sans-serif`;

        lines(location, 82, photoY + photoH - 81, 570, isA4 ? 24 : 32, 2);
      }

      if (price) {
        const priceWidth = 290;

        ctx.fillStyle = "rgba(255,255,255,.96)";

        rounded(735, photoY + photoH - 88, priceWidth, 58, 8);

        ctx.fill();

        ctx.fillStyle = "#506b83";

        ctx.font = `600 ${isA4 ? 12 : 16}px Montserrat, sans-serif`;

        const priceLabel =
          inputs.offer.value === "Mieten"
            ? "MIETPREIS"
            : inputs.offer.value === "Kaufen"
              ? "KAUFPREIS"
              : "PREIS";

        ctx.fillText(priceLabel, 753, photoY + photoH - 63);

        ctx.fillStyle = "#12345b";

        ctx.font = `700 ${isA4 ? 21 : 30}px Montserrat, sans-serif`;

        lines(price, 753, photoY + photoH - 42, 250, 28, 1);
      }

      ctx.restore();

      // --------------------------------------------------
      // IMMOBILIEN-KENNZAHLEN
      // --------------------------------------------------

      const factY = photoY + photoH + 20;
      const factHeight = 86;

      if (facts.length) {
        ctx.fillStyle = "#f0f5f9";

        rounded(55, factY, 970, factHeight, 10);

        ctx.fill();
      }

      facts.forEach((fact, i) => {
        const width = 970 / 4;

        const x = 55 + (970 - facts.length * width) / 2 + i * width;

        icon(fact[0], x + 18, factY + 24);

        ctx.fillStyle = "#12345b";

        ctx.font = `700 ${isA4 ? 19 : 28}px Montserrat, sans-serif`;

        lines(fact[1] + fact[3], x + 55, factY + 38, width - 68, 26, 1);

        ctx.fillStyle = "#506b83";

        ctx.font = `500 ${isA4 ? 14 : 20}px Montserrat, sans-serif`;

        ctx.fillText(fact[2], x + 55, factY + 62);
      });

      // --------------------------------------------------
      // BILDERGALERIE
      // --------------------------------------------------

      const gallery = photos.slice(1, 4);

      const galleryTitleY = factY + factHeight + 26;

      const galleryY = galleryTitleY + 20;

      const galleryH = isA4 ? 124 : 170;

      if (gallery.length) {
        ctx.fillStyle = "#12345b";

        ctx.font = `700 ${isA4 ? 21 : 29}px Montserrat, sans-serif`;

        ctx.fillText("Einblicke in die Immobilie", 55, galleryTitleY);

        gallery.forEach((photo, i) => {
          const width = (970 - 12 * (gallery.length - 1)) / gallery.length;

          const x = 55 + i * (width + 12);

          ctx.save();

          rounded(x, galleryY, width, galleryH, 9);

          ctx.clip();

          imageCover(photo, x, galleryY, width, galleryH);

          ctx.restore();
        });
      }

      // --------------------------------------------------
      // LAGE & OBJEKT
      // --------------------------------------------------

      const detailsY = gallery.length
        ? galleryY + galleryH + 31
        : galleryTitleY;

      const footerY = h - 88;

      const detailHeight = Math.max(300, footerY - detailsY - 18);

      ctx.fillStyle = "#12345b";

      ctx.font = `700 ${isA4 ? 23 : 32}px Montserrat, sans-serif`;

      ctx.fillText("Lage & Objekt", 55, detailsY + 24);

      let detailY = detailsY + 56;

      ctx.fillStyle = "#264965";

      ctx.font = `600 ${isA4 ? 17 : 24}px Montserrat, sans-serif`;

      if (location) {
        wrappedText(location, 55, detailY, 485, isA4 ? 23 : 28, 2);

        detailY += isA4 ? 52 : 62;
      }

      if (extraDetails.length) {
        ctx.fillStyle = "#506b83";

        ctx.font = `500 ${isA4 ? 15 : 22}px Montserrat, sans-serif`;

        wrappedText(
          extraDetails.join("  ·  "),
          55,
          detailY,
          485,
          isA4 ? 21 : 25,
          2,
        );

        detailY += isA4 ? 45 : 52;
      }

      if (description) {
        ctx.fillStyle = "#264965";

        ctx.font = `${isA4 ? 16 : 22}px Montserrat, sans-serif`;

        wrappedText(description, 55, detailY, 485, isA4 ? 22 : 31, 3);

        detailY += isA4 ? 76 : 102;
      }

      // --------------------------------------------------
      // OBJEKT-HIGHLIGHTS
      // --------------------------------------------------

      if (features.length) {
        detailY += 7;

        ctx.fillStyle = "#12345b";

        ctx.font = `700 ${isA4 ? 19 : 27}px Montserrat, sans-serif`;

        ctx.fillText("Objekt-Highlights", 55, detailY + 18);

        detailY += isA4 ? 42 : 48;

        features.forEach((feature) => {
          const rowHeight = isA4 ? 29 : 34;

          drawCheckBadge(55, detailY - 19, 18);

          ctx.fillStyle = "#264965";

          ctx.font = `${isA4 ? 15 : 22}px Montserrat, sans-serif`;

          wrappedText(feature, 91, detailY, 440, rowHeight, 1);

          detailY += rowHeight;
        });
      }
      // --------------------------------------------------
      // KONTAKTBEREICH UND CTA
      // --------------------------------------------------

      const contactX = 595;
      const contactY = detailsY;
      const contactW = 430;

      const contactH = Math.min(detailHeight, isA4 ? 366 : 430);

      ctx.fillStyle = "#eff5f9";

      rounded(contactX, contactY, contactW, contactH, 12);

      ctx.fill();

      ctx.fillStyle = "#12345b";

      ctx.font = `700 ${isA4 ? 21 : 30}px Montserrat, sans-serif`;

      lines(
        interestHeading(propertyType),
        contactX + 22,
        contactY + 37,
        contactW - 44,
        isA4 ? 27 : 32,
        2,
      );

      ctx.fillStyle = "#506b83";

      ctx.font = `500 ${isA4 ? 13 : 19}px Montserrat, sans-serif`;

      lines(
        "Alle Fotos, weitere Angaben und Details zur Immobilie online entdecken.",
        contactX + 22,
        contactY + 72,
        218,
        isA4 ? 19 : 24,
        3,
      );

      // CTA links: keine doppelte Kontaktliste

      const ctaX = contactX + 22;
      const ctaY = contactY + 150;
      const ctaW = 220;
      const ctaH = isA4 ? 56 : 68;

      ctx.fillStyle = "#e5f3e9";

      rounded(ctaX, ctaY, ctaW, ctaH, 10);

      ctx.fill();

      icon("site", ctaX + 12, ctaY + (isA4 ? 15 : 21), "#2f9e52");

      ctx.fillStyle = "#237d3f";

      ctx.font = `700 ${isA4 ? 12 : 16}px Montserrat, sans-serif`;

      ctx.fillText(
        "Exposé & Objekt-Details",
        ctaX + 48,
        ctaY + (isA4 ? 24 : 29),
      );

      ctx.fillStyle = "#4d765d";

      ctx.font = `500 ${isA4 ? 10 : 13}px Montserrat, sans-serif`;

      ctx.fillText(
        "Mit dem QR-Code öffnen",
        ctaX + 48,
        ctaY + (isA4 ? 41 : 49),
      );

      // --------------------------------------------------
      // QR-CODE
      // --------------------------------------------------

      const qrSize = isA4 ? 104 : 118;

      const qrX = contactX + contactW - qrSize - 20;

      const qrY = contactY + 110;

      ctx.fillStyle = "#ffffff";

      rounded(qrX - 7, qrY - 7, qrSize + 14, qrSize + 38, 7);

      ctx.fill();

      if (loaded[1]) {
        ctx.imageSmoothingEnabled = false;

        ctx.drawImage(loaded[1], qrX, qrY, qrSize, qrSize);

        ctx.imageSmoothingEnabled = true;

        ctx.fillStyle = "#12345b";
        ctx.textAlign = "center";

        ctx.font = `700 ${isA4 ? 12 : 14}px Montserrat, sans-serif`;

        ctx.fillText("Exposé ansehen", qrX + qrSize / 2, qrY + qrSize + 20);
      } else {
        ctx.strokeStyle = "#b7c8d6";
        ctx.lineWidth = 1.5;

        ctx.setLineDash([5, 4]);

        ctx.strokeRect(qrX, qrY, qrSize, qrSize);

        ctx.setLineDash([]);

        ctx.fillStyle = "#506b83";
        ctx.textAlign = "center";

        ctx.font = `600 ${isA4 ? 12 : 16}px Montserrat, sans-serif`;

        ctx.fillText("QR-Code", qrX + qrSize / 2, qrY + qrSize / 2 - 2);

        ctx.font = `500 ${isA4 ? 10 : 14}px Montserrat, sans-serif`;

        ctx.fillText("URL fehlt", qrX + qrSize / 2, qrY + qrSize / 2 + 17);

        ctx.fillText("Exposé ansehen", qrX + qrSize / 2, qrY + qrSize + 20);
      }

      if (loaded[1]) {
        drawArrow(contactX + contactW - 182, contactY + 96, 46);
      }

      ctx.textAlign = "left";

      // --------------------------------------------------
      // FOOTER
      // --------------------------------------------------

      ctx.fillStyle = "#12345b";

      ctx.fillRect(0, footerY, 1080, h - footerY);

      ctx.fillStyle = "#9fc2de";

      ctx.fillRect(55, footerY, 80, 4);

      const footerContacts = [
        ["phone", "Telefon", inputs.phone.value.trim()],
        ["email", "E-Mail", inputs.email.value.trim()],
        ["site", "Website", inputs.site.value.trim()],
      ].filter((contact) => contact[2]);

      const footerWidth = 970 / Math.max(footerContacts.length, 1);

      footerContacts.forEach(([type, label, value], index) => {
        const x = 55 + index * footerWidth;

        icon(type, x, footerY + 29, "#ffffff");

        ctx.fillStyle = "#ffffff";

        contactLines(
          value,
          x + 37,
          footerY + 51,
          footerWidth - 48,
          2,
          label,
          isA4,
        );
      });

      // --------------------------------------------------
      // RENDER ERFOLGREICH
      // --------------------------------------------------

      ready = true;

      download.disabled = false;
      print.disabled = false;

      status.textContent = "Aktuell · Änderungen werden direkt angezeigt";
    } catch (err) {
      if (current !== revision) {
        return;
      }

      error.textContent = err.message;
      error.hidden = false;

      status.textContent = "Vorschau konnte nicht aktualisiert werden";
    }
  }

  // --------------------------------------------------
  // EVENT LISTENER
  // --------------------------------------------------

  photoItems.forEach(wirePhotoItem);

  updateImageCount();

  Object.entries(inputs)
    .filter(([name]) => name !== "qr-url")
    .forEach(([, input]) => {
      input.addEventListener("input", render);
    });

  format.addEventListener("change", render);

  // QR-Code bei URL-Änderung neu generieren

  inputs["qr-url"].addEventListener("input", () => {
    window.clearTimeout(qrTimer);

    qrSource = "";
    qrRevision++;

    qrStatus.textContent = "QR-Code wird aktualisiert …";

    render();

    qrTimer = window.setTimeout(updateQr, 350);
  });

  // Upload über Dateiauswahl

  if (uploadInput) {
    uploadInput.addEventListener("change", () => {
      addFiles(uploadInput.files || []);
    });
  }

  // Drag-and-drop Upload

  dropzone.addEventListener("dragover", (event) => {
    event.preventDefault();

    dropzone.classList.add("is-drag-over");
  });

  dropzone.addEventListener("dragleave", (event) => {
    if (!dropzone.contains(event.relatedTarget)) {
      dropzone.classList.remove("is-drag-over");
    }
  });

  dropzone.addEventListener("drop", (event) => {
    event.preventDefault();

    dropzone.classList.remove("is-drag-over");

    addFiles(event.dataTransfer.files || []);
  });

  // --------------------------------------------------
  // RESET
  // --------------------------------------------------

  reset.addEventListener("click", () => {
    if (!window.confirm("Alle Änderungen an diesem Flyer zurücksetzen?")) {
      return;
    }

    fields.forEach((name) => {
      inputs[name].value = initialValues[name];
    });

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

      photoGrid.appendChild(item.card);
    });

    updateImageCount();

    error.hidden = true;

    updateQr();
  });

  // --------------------------------------------------
  // PNG DOWNLOAD
  // --------------------------------------------------

  download.addEventListener("click", () => {
    if (!ready) {
      return;
    }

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
    } catch (err) {
      error.textContent =
        "Der Download ist nicht möglich. Prüfen Sie, ob die ausgewählten Bilder für die Verwendung im Browser freigegeben sind.";

      error.hidden = false;
    }
  });

  // --------------------------------------------------
  // A4 DRUCK
  // --------------------------------------------------

  print.addEventListener("click", async () => {
    if (format.value !== "a4") {
      format.value = "a4";

      await render();
    }

    if (ready) {
      window.print();
    }
  });

  // --------------------------------------------------
  // INITIALISIERUNG
  // --------------------------------------------------

  render();
})();
