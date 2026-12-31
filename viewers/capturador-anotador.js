// ==============================================================================
// CENTRO DE CAPTURAS, ANOTACIÓN Y EMISIÓN DE INFORMES PDF — INNOVARQZ CDE v3.3
// Bandeja Global Persistente (IFC, PDF, Video, Imagen), Editor Canvas 2 Capas y PDF Inmutable
// ==============================================================================

const CAPTURADOR_STORAGE_KEY = "innovarqz_capturas_globales_v33";

// Estado global de la bandeja
// Cada ítem: { id, dataUrl, baseDataUrl, origen, archivo, detalle, nota, fecha, tipo }
let capturasGlobales = [];
let anotadorIndexActual = -1;
let anotadorHerramienta = "marcador"; // marcador | resaltador | linea | flecha | circulo | texto | borrador
let anotadorColor = "#ef4444";
let anotadorGrosor = 4;
let anotadorDibujando = false;
let anotadorInicio = { x: 0, y: 0 };
let anotadorHistorial = []; // Pila de ImageData para Deshacer (Ctrl+Z)
let anotadorSnapshotTemp = null; // Vista previa en vivo para líneas/flechas/círculos

let canvasBase = null;
let ctxBase = null;
let canvasDibujo = null;
let ctxDibujo = null;

// ==============================================================================
// 1. PERSISTENCIA EN MEMORIA + LOCALSTORAGE (A PRUEBA DE F5 ACCIDENTAL)
// ==============================================================================
function cargarCapturasDesdeStorage() {
    try {
        const raw = localStorage.getItem(CAPTURADOR_STORAGE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) capturasGlobales = parsed;
        }
    } catch (e) {
        console.warn("No se pudo recuperar la bandeja temporal:", e);
    }
    actualizarContadorBandejaGlobal();
}

function guardarCapturasEnStorage() {
    try {
        localStorage.setItem(CAPTURADOR_STORAGE_KEY, JSON.stringify(capturasGlobales));
    } catch (e) {
        console.warn("Límite de localStorage alcanzado; se mantiene en memoria:", e);
    }
}

function actualizarContadorBandejaGlobal() {
    const count = capturasGlobales.length;
    const btnGlobal = document.getElementById("btnCentroCapturasGlobal");
    const badgeGlobal = document.getElementById("badgeCentroCapturas");
    const countLabel = document.getElementById("capturasCountLabel");

    if (badgeGlobal) badgeGlobal.innerText = count;
    if (countLabel) countLabel.innerText = count;
    if (btnGlobal) {
        btnGlobal.classList.toggle("tiene-capturas", count > 0);
    }
}

// ==============================================================================
// 2. ENTRADA UNIFICADA DE CAPTURAS (IFC, PDF, VIDEO, IMAGEN, PORTAPAPELES O ARCHIVO)
// ==============================================================================
function agregarCapturaGlobal({ dataUrl, origen = "VISOR", archivo = "Entregable", detalle = "", tipo = "IMAGEN" }) {
    if (!dataUrl) return null;

    const nueva = {
        id: `cap_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
        dataUrl: dataUrl,
        baseDataUrl: dataUrl, // Respaldo de la imagen limpia para poder re-editar después
        origen: origen,
        archivo: archivo,
        detalle: detalle,
        nota: "",
        fecha: new Date().toLocaleString("es-CO"),
        tipo: tipo
    };

    capturasGlobales.push(nueva);
    guardarCapturasEnStorage();
    actualizarContadorBandejaGlobal();

    const btnGlobal = document.getElementById("btnCentroCapturasGlobal");
    if (btnGlobal) {
        btnGlobal.style.transform = "scale(1.06)";
        setTimeout(() => { btnGlobal.style.transform = "scale(1)"; }, 220);
    }

    if (typeof mostrarGuiaContextual === "function") {
        mostrarGuiaContextual(`📸 <strong>Captura agregada</strong> (${capturasGlobales.length} en Bandeja de Capturas y Notas).`);
    }
    return capturasGlobales.length - 1;
}

function capturarDesdeVisorActivo(opciones = {}) {
    // 1. Si el visor IFC está abierto
    const ifcCont = document.getElementById("modalIfcContainer");
    if (ifcCont && ifcCont.style.display !== "none" && typeof window.capturarFrameIFC === "function") {
        const res = window.capturarFrameIFC();
        if (res && res.dataUrl) {
            const idx = agregarCapturaGlobal({
                dataUrl: res.dataUrl,
                origen: "Modelo 3D IFC",
                archivo: res.fileName || "Modelo.ifc",
                detalle: res.detalle || "",
                tipo: "IFC"
            });
            if (opciones.abrirEditor && idx !== null) abrirEditorAnotacion(idx);
            return;
        }
    }

    // 2. Si hay un <canvas> de PDF.js visible
    const pdfCanvas = document.querySelector("#pdfViewerCanvas, #modalPdfContainer canvas, canvas.pdf-page-canvas");
    if (pdfCanvas && pdfCanvas.offsetParent !== null) {
        try {
            const dataUrl = pdfCanvas.toDataURL("image/png");
            const pagEl = document.getElementById("pdfPageNum");
            const detalle = pagEl ? `Página ${pagEl.innerText}` : "Página visible";
            const titulo = document.getElementById("viewerTitle")?.innerText?.replace(/^Previsualizando.*?:\s*/i, "").trim() || "Plano.pdf";
            const idx = agregarCapturaGlobal({
                dataUrl,
                origen: "Documento PDF",
                archivo: titulo,
                detalle,
                tipo: "PDF"
            });
            if (idx !== null) abrirEditorAnotacion(idx);
            return;
        } catch (err) {
            console.warn("No se pudo leer el canvas PDF:", err);
        }
    }

    // 3. Si hay un <video> activo (captura el fotograma exacto pausado)
    const videoEl = document.querySelector("#viewerModal video, #modalVideoContainer video");
    if (videoEl && videoEl.offsetParent !== null && videoEl.readyState >= 2) {
        try {
            const c = document.createElement("canvas");
            c.width = videoEl.videoWidth || 1280;
            c.height = videoEl.videoHeight || 720;
            c.getContext("2d").drawImage(videoEl, 0, 0, c.width, c.height);
            const dataUrl = c.toDataURL("image/png");
            const segs = Math.floor(videoEl.currentTime || 0);
            const mm = String(Math.floor(segs / 60)).padStart(2, "0");
            const ss = String(segs % 60).padStart(2, "0");
            const titulo = document.getElementById("viewerTitle")?.innerText?.replace(/^Previsualizando.*?:\s*/i, "").trim() || "Video.mp4";
            const idx = agregarCapturaGlobal({
                dataUrl,
                origen: "Video",
                archivo: titulo,
                detalle: `Minuto ${mm}:${ss}`,
                tipo: "VIDEO"
            });
            if (idx !== null) abrirEditorAnotacion(idx);
            return;
        } catch (err) {
            alert("⚠️ El navegador bloqueó la captura directa del video por permisos CORS. Puedes tomar un pantallazo y pegarlo con Ctrl + V o subirlo en la Bandeja de Capturas.");
            return;
        }
    }

    // 4. Si hay una <img> activa
    const imgEl = document.querySelector("#viewerModal img#modalImageViewer, #viewerModal img#viewerImage, #modalImageContainer img");
    if (imgEl && imgEl.offsetParent !== null) {
        try {
            const c = document.createElement("canvas");
            c.width = imgEl.naturalWidth || imgEl.width;
            c.height = imgEl.naturalHeight || imgEl.height;
            c.getContext("2d").drawImage(imgEl, 0, 0, c.width, c.height);
            const dataUrl = c.toDataURL("image/png");
            const titulo = document.getElementById("viewerTitle")?.innerText?.replace(/^Previsualizando.*?:\s*/i, "").trim() || "Imagen.png";
            const idx = agregarCapturaGlobal({
                dataUrl,
                origen: "Imagen",
                archivo: titulo,
                detalle: "",
                tipo: "IMAGEN"
            });
            if (idx !== null) abrirEditorAnotacion(idx);
            return;
        } catch (err) {
            alert("⚠️ No se pudo copiar la imagen por CORS. Puedes pegarla con Ctrl + V o subirla en la Bandeja de Capturas.");
            return;
        }
    }

    // 5. Respaldo si el PDF/Video se está viendo en el iframe externo de Google Drive
    const iframeDrive = document.querySelector("#iframeScalerWrapper iframe");
    if (iframeDrive && iframeDrive.offsetParent !== null) {
        alert("ℹ️ Este archivo se muestra en la vista previa externa de Google Drive y el navegador impide capturarlo directamente.\n\nToma un pantallazo y pégalo con Ctrl + V (en PC) o súbelo con '🖼️ Subir imagen / pantallazo' dentro de la Bandeja de Capturas y Notas.");
        return;
    }

    alert("ℹ️ No hay un lienzo capturable activo. También puedes pegar cualquier pantallazo con Ctrl + V o subir una imagen dentro de la Bandeja de Capturas.");
}

// Botón "📋 Pegar captura (PC)" dentro del modal de la bandeja
async function pegarCapturaDesdePortapapeles() {
    if (!navigator.clipboard || typeof navigator.clipboard.read !== "function") {
        alert("ℹ️ Tu navegador no permite leer el portapapeles desde un botón. Presiona Ctrl + V directamente sobre la página o usa '🖼️ Subir imagen / pantallazo'.");
        return;
    }

    try {
        const items = await navigator.clipboard.read();
        for (const item of items) {
            const imgType = item.types.find(t => t.startsWith("image/"));
            if (imgType) {
                const blob = await item.getType(imgType);
                const reader = new FileReader();
                reader.onload = (ev) => {
                    const idx = agregarCapturaGlobal({
                        dataUrl: ev.target.result,
                        origen: "Pantallazo (Portapapeles)",
                        archivo: "Captura_Portapapeles.png",
                        detalle: "",
                        tipo: "IMAGEN"
                    });
                    if (idx !== null) abrirEditorAnotacion(idx);
                };
                reader.readAsDataURL(blob);
                return;
            }
        }
        alert("ℹ️ No se encontró ninguna imagen en el portapapeles. Toma primero una captura (ej. Win + Shift + S) e inténtalo de nuevo.");
    } catch (err) {
        console.warn("Permiso de portapapeles denegado o no disponible:", err);
        alert("ℹ️ No se pudo acceder al portapapeles. Puedes pegar la imagen presionando Ctrl + V o usar '🖼️ Subir imagen / pantallazo'.");
    }
}

// Botón "🖼️ Subir imagen / pantallazo" (ideal para Android/iOS)
function manejarSubidaCapturaArchivo(event) {
    const file = event?.target?.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
        alert("⚠️ Selecciona un archivo de imagen válido (.png, .jpg, .jpeg, .webp).");
        event.target.value = "";
        return;
    }

    const reader = new FileReader();
    reader.onload = (ev) => {
        const idx = agregarCapturaGlobal({
            dataUrl: ev.target.result,
            origen: "Imagen / Pantallazo",
            archivo: file.name || "Captura.png",
            detalle: "",
            tipo: "IMAGEN"
        });
        if (idx !== null) abrirEditorAnotacion(idx);
    };
    reader.readAsDataURL(file);
    event.target.value = "";
}

// ==============================================================================
// 3. MODAL DE BANDEJA CONSOLIDADA (PERSISTENTE AL CERRAR CON X)
// ==============================================================================
function abrirModalCapturasConsolidadas() {
    const modal = document.getElementById("capturaConsolidadaModal");
    if (!modal) return;

    renderizarMiniaturasBandeja();
    modal.style.setProperty("display", "flex", "important");
    modal.classList.remove("modal-hidden");
    modal.classList.add("modal-overlay");
}

function cerrarModalCapturasConsolidadas() {
    const modal = document.getElementById("capturaConsolidadaModal");
    if (modal) {
        modal.style.display = "none";
        modal.classList.remove("modal-overlay");
        modal.classList.add("modal-hidden");
    }
    // No se borran las capturas: persisten hasta que se borren con su X o se envíe el PDF.
}

function renderizarMiniaturasBandeja() {
    const container = document.getElementById("galeriaThumbsContainer");
    actualizarContadorBandejaGlobal();
    if (!container) return;

    if (capturasGlobales.length === 0) {
        container.innerHTML = `<div style="color:#94a3b8; font-size:0.8rem; padding:18px; text-align:center;">No hay capturas aún. Captura desde el visor IFC, PDF, video, imagen, pega un pantallazo con <strong>Ctrl + V</strong> o usa <strong>Subir imagen / pantallazo</strong>.</div>`;
        return;
    }

    container.innerHTML = "";
    capturasGlobales.forEach((cap, idx) => {
        const item = document.createElement("div");
        item.className = "captura-thumb-item";
        item.innerHTML = `
            <img src="${cap.dataUrl}" alt="Captura ${idx + 1}" onclick="abrirEditorAnotacion(${idx})" style="cursor:pointer;" title="Clic para anotar o editar nota">
            <div class="captura-thumb-meta">
                <span><strong>${cap.origen}</strong> ${cap.detalle ? `· ${cap.detalle}` : ""}</span>
                ${cap.nota ? `<small style="color:#38bdf8; display:block; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">📝 ${cap.nota}</small>` : `<small style="color:#64748b;">Sin nota</small>`}
            </div>
            <div class="captura-thumb-actions">
                <button type="button" class="btn-edit-thumb" onclick="abrirEditorAnotacion(${idx})" title="Dibujar y agregar nota">✏️</button>
                <button type="button" class="btn-delete-thumb" onclick="eliminarCapturaDeBandeja(${idx})" title="Eliminar esta captura">✕</button>
            </div>
        `;
        container.appendChild(item);
    });
}

function eliminarCapturaDeBandeja(index) {
    capturasGlobales.splice(index, 1);
    guardarCapturasEnStorage();
    renderizarMiniaturasBandeja();
}

// ==============================================================================
// 4. EDITOR DE DIBUJO EN CANVAS DE 2 CAPAS (RATÓN Y TÁCTIL)
// ==============================================================================
function inicializarCanvasAnotador() {
    canvasBase = document.getElementById("anotadorCanvasBase");
    canvasDibujo = document.getElementById("anotadorCanvasDibujo");
    if (!canvasBase || !canvasDibujo) return false;

    ctxBase = canvasBase.getContext("2d");
    ctxDibujo = canvasDibujo.getContext("2d");

    if (!canvasDibujo.dataset.bound) {
        canvasDibujo.dataset.bound = "1";
        canvasDibujo.addEventListener("pointerdown", anotadorPointerDown);
        canvasDibujo.addEventListener("pointermove", anotadorPointerMove);
        window.addEventListener("pointerup", anotadorPointerUp);
    }
    return true;
}

function abrirEditorAnotacion(index) {
    const cap = capturasGlobales[index];
    if (!cap) return;

    const modal = document.getElementById("modalAnotadorCaptura");
    if (!modal || !inicializarCanvasAnotador()) return;

    anotadorIndexActual = index;
    anotadorHistorial = [];

    const notaInput = document.getElementById("anotadorNotaInput");
    if (notaInput) notaInput.value = cap.nota || "";

    const metaLabel = document.getElementById("anotadorMetaLabel");
    if (metaLabel) {
        metaLabel.innerText = `${cap.origen} — ${cap.archivo}${cap.detalle ? ` (${cap.detalle})` : ""}`;
    }

    const img = new Image();
    img.onload = () => {
        const maxW = Math.min(window.innerWidth * 0.86, 1100);
        const maxH = Math.min(window.innerHeight * 0.62, 680);
        const ratio = Math.min(maxW / img.width, maxH / img.height, 1);
        const w = Math.max(300, Math.round(img.width * ratio));
        const h = Math.max(200, Math.round(img.height * ratio));

        canvasBase.width = w;
        canvasBase.height = h;
        canvasDibujo.width = w;
        canvasDibujo.height = h;

        ctxBase.clearRect(0, 0, w, h);
        ctxBase.drawImage(img, 0, 0, w, h);
        ctxDibujo.clearRect(0, 0, w, h);
        guardarEstadoHistorialAnotador();
    };
    img.src = cap.dataUrl;

    modal.style.setProperty("display", "flex", "important");
}

function cerrarEditorAnotacion() {
    const modal = document.getElementById("modalAnotadorCaptura");
    const txtFloat = document.getElementById("anotadorTextoFlotante");
    if (txtFloat) txtFloat.remove();
    if (modal) modal.style.display = "none";
    anotadorIndexActual = -1;
    anotadorDibujando = false;
}

function seleccionarHerramientaAnotador(herramienta, btnEl = null) {
    anotadorHerramienta = herramienta;
    document.querySelectorAll(".anotador-tool-btn").forEach(b => b.classList.remove("active"));
    if (btnEl) btnEl.classList.add("active");
}

function seleccionarColorAnotador(colorHex) {
    anotadorColor = colorHex;
}

function cambiarGrosorAnotador(val) {
    anotadorGrosor = parseInt(val, 10) || 4;
}

function guardarEstadoHistorialAnotador() {
    if (!ctxDibujo || !canvasDibujo) return;
    anotadorHistorial.push(ctxDibujo.getImageData(0, 0, canvasDibujo.width, canvasDibujo.height));
    if (anotadorHistorial.length > 25) anotadorHistorial.shift();
}

function deshacerTrazoAnotador() {
    if (!ctxDibujo || anotadorHistorial.length <= 1) return;
    anotadorHistorial.pop();
    const prev = anotadorHistorial[anotadorHistorial.length - 1];
    ctxDibujo.putImageData(prev, 0, 0);
}

function limpiarTrazosAnotador() {
    if (!ctxDibujo || !canvasDibujo) return;
    ctxDibujo.clearRect(0, 0, canvasDibujo.width, canvasDibujo.height);
    guardarEstadoHistorialAnotador();
}

function obtenerPosicionCanvas(e) {
    const rect = canvasDibujo.getBoundingClientRect();
    return {
        x: (e.clientX - rect.left) * (canvasDibujo.width / rect.width),
        y: (e.clientY - rect.top) * (canvasDibujo.height / rect.height)
    };
}

function anotadorPointerDown(e) {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    const pos = obtenerPosicionCanvas(e);

    if (anotadorHerramienta === "texto") {
        if (e.cancelable) e.preventDefault();
        e.stopPropagation();
        abrirInputTextoFlotante(pos, e.clientX, e.clientY);
        return;
    }

    anotadorDibujando = true;
    anotadorInicio = pos;
    anotadorSnapshotTemp = ctxDibujo.getImageData(0, 0, canvasDibujo.width, canvasDibujo.height);

    ctxDibujo.save();
    if (anotadorHerramienta === "borrador") {
        ctxDibujo.globalCompositeOperation = "destination-out";
        ctxDibujo.lineWidth = anotadorGrosor * 4;
    } else if (anotadorHerramienta === "resaltador") {
        ctxDibujo.globalCompositeOperation = "source-over";
        ctxDibujo.globalAlpha = 0.35;
        ctxDibujo.strokeStyle = anotadorColor;
        ctxDibujo.lineWidth = anotadorGrosor * 4;
    } else {
        ctxDibujo.globalCompositeOperation = "source-over";
        ctxDibujo.globalAlpha = 1.0;
        ctxDibujo.strokeStyle = anotadorColor;
        ctxDibujo.lineWidth = anotadorGrosor;
    }
    ctxDibujo.lineCap = "round";
    ctxDibujo.lineJoin = "round";

    if (anotadorHerramienta === "marcador" || anotadorHerramienta === "resaltador" || anotadorHerramienta === "borrador") {
        ctxDibujo.beginPath();
        ctxDibujo.moveTo(pos.x, pos.y);
    }
}

function abrirInputTextoFlotante(posCanvas, clientX, clientY) {
    const previo = document.getElementById("anotadorTextoFlotante");
    if (previo) previo.remove();

    const wrap = document.createElement("div");
    wrap.id = "anotadorTextoFlotante";
    wrap.style.cssText = `
        position: fixed;
        left: 50%;
        top: 50%;
        transform: translate(-50%, -50%);
        z-index: 100100;
        background: #0f172a;
        border: 1px solid #38bdf8;
        border-radius: 10px;
        padding: 12px;
        width: min(90vw, 320px);
        box-shadow: 0 12px 32px rgba(0,0,0,0.75);
        display: flex;
        flex-direction: column;
        gap: 8px;
    `;

    wrap.innerHTML = `
        <small style="color:#38bdf8; font-weight:bold;">T Texto sobre la captura</small>
        <input type="text" id="inputTextoAnotador" placeholder="Escribe la etiqueta..." style="width:100%; padding:8px; border-radius:6px; background:#020617; color:#fff; border:1px solid #334155; font-size:0.88rem;">
        <div style="display:flex; justify-content:flex-end; gap:8px;">
            <button type="button" id="btnCancelTextoAnotador" style="padding:5px 12px; border-radius:6px; border:1px solid #475569; background:#1e293b; color:#cbd5e1; font-size:0.78rem; cursor:pointer;">Cancelar</button>
            <button type="button" id="btnOkTextoAnotador" style="padding:5px 12px; border-radius:6px; border:none; background:#10b981; color:#fff; font-weight:bold; font-size:0.78rem; cursor:pointer;">Aceptar</button>
        </div>
    `;

    document.body.appendChild(wrap);

    const input = document.getElementById("inputTextoAnotador");
    const btnCancel = document.getElementById("btnCancelTextoAnotador");
    const btnOk = document.getElementById("btnOkTextoAnotador");

    const cerrar = () => {
        wrap.remove();
        anotadorDibujando = false;
    };

    const estampar = () => {
        const txt = (input.value || "").trim();
        if (txt && ctxDibujo) {
            ctxDibujo.save();
            ctxDibujo.globalCompositeOperation = "source-over";
            ctxDibujo.globalAlpha = 1.0;
            const fontSize = Math.max(15, anotadorGrosor * 4);
            ctxDibujo.font = `bold ${fontSize}px sans-serif`;
            const metrics = ctxDibujo.measureText(txt);
            ctxDibujo.fillStyle = "rgba(15, 23, 42, 0.78)";
            ctxDibujo.fillRect(posCanvas.x - 4, posCanvas.y - fontSize, metrics.width + 8, fontSize + 8);
            ctxDibujo.fillStyle = anotadorColor;
            ctxDibujo.fillText(txt, posCanvas.x, posCanvas.y);
            ctxDibujo.restore();
            guardarEstadoHistorialAnotador();
        }
        cerrar();
    };

    btnCancel.onclick = cerrar;
    btnOk.onclick = estampar;
    input.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") { ev.preventDefault(); estampar(); }
        if (ev.key === "Escape") { ev.preventDefault(); cerrar(); }
    });

    setTimeout(() => input.focus(), 60);
}

function anotadorPointerMove(e) {
    if (!anotadorDibujando) return;
    const pos = obtenerPosicionCanvas(e);

    if (anotadorHerramienta === "marcador" || anotadorHerramienta === "resaltador" || anotadorHerramienta === "borrador") {
        ctxDibujo.lineTo(pos.x, pos.y);
        ctxDibujo.stroke();
    } else {
        ctxDibujo.putImageData(anotadorSnapshotTemp, 0, 0);
        if (anotadorHerramienta === "linea" || anotadorHerramienta === "flecha") {
            ctxDibujo.beginPath();
            ctxDibujo.moveTo(anotadorInicio.x, anotadorInicio.y);
            ctxDibujo.lineTo(pos.x, pos.y);
            ctxDibujo.stroke();
            if (anotadorHerramienta === "flecha") {
                dibujarPuntaFlecha(ctxDibujo, anotadorInicio.x, anotadorInicio.y, pos.x, pos.y, anotadorGrosor * 3 + 6);
            }
        } else if (anotadorHerramienta === "circulo") {
            const rx = (pos.x - anotadorInicio.x) / 2;
            const ry = (pos.y - anotadorInicio.y) / 2;
            ctxDibujo.beginPath();
            ctxDibujo.ellipse(anotadorInicio.x + rx, anotadorInicio.y + ry, Math.abs(rx), Math.abs(ry), 0, 0, Math.PI * 2);
            ctxDibujo.stroke();
        }
    }
}

function anotadorPointerUp() {
    if (!anotadorDibujando) return;
    anotadorDibujando = false;
    ctxDibujo.restore();
    guardarEstadoHistorialAnotador();
}

function dibujarPuntaFlecha(ctx, x1, y1, x2, y2, size) {
    const angle = Math.atan2(y2 - y1, x2 - x1);
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - size * Math.cos(angle - Math.PI / 6), y2 - size * Math.sin(angle - Math.PI / 6));
    ctx.lineTo(x2 - size * Math.cos(angle + Math.PI / 6), y2 - size * Math.sin(angle + Math.PI / 6));
    ctx.closePath();
    ctx.fillStyle = anotadorColor;
    ctx.fill();
}

function aplicarAnotacionACaptura() {
    if (anotadorIndexActual < 0 || !capturasGlobales[anotadorIndexActual]) return;

    const merged = document.createElement("canvas");
    merged.width = canvasBase.width;
    merged.height = canvasBase.height;
    const mCtx = merged.getContext("2d");
    mCtx.drawImage(canvasBase, 0, 0);
    mCtx.drawImage(canvasDibujo, 0, 0);

    capturasGlobales[anotadorIndexActual].dataUrl = merged.toDataURL("image/png");
    const notaInput = document.getElementById("anotadorNotaInput");
    capturasGlobales[anotadorIndexActual].nota = notaInput ? notaInput.value.trim() : "";

    guardarCapturasEnStorage();
    cerrarEditorAnotacion();
    renderizarMiniaturasBandeja();
}

// ==============================================================================
// 5. DESCARGA LOCAL Y COMPILACIÓN DEL INFORME PDF INMUTABLE (ISO 19650)
// ==============================================================================
async function guardarCapturasEnPCLocal() {
    if (capturasGlobales.length === 0) return;

    const code = (typeof activeProjectCode !== "undefined" && activeProjectCode) ? activeProjectCode : "BIM";
    for (let i = 0; i < capturasGlobales.length; i++) {
        const cap = capturasGlobales[i];
        const numSec = String(i + 1).padStart(2, "0");
        const defaultName = `Captura_${code}_${numSec}.png`;
        const blob = await (await fetch(cap.dataUrl)).blob();

        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = defaultName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }
}

function generarNombreInformeISO(disciplina = "ZZ", tipoAccion = "REP") {
    const proy = (typeof activeProjectCode !== "undefined" && activeProjectCode) ? activeProjectCode : "PRY";
    const emisor = (typeof currentUser !== "undefined" && currentUser?.nombre)
        ? currentUser.nombre.replace(/\s+/g, "").toUpperCase().slice(0, 8)
        : "USER";
    const stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 12);
    return `${proy}_${emisor}_ZZ_${tipoAccion}_${disciplina}_S1_${stamp}.pdf`;
}

async function compilarInformePdfCapturas(asunto, descripcion, nombreArchivoPdf) {
    const jsPdfLib = window.jspdf?.jsPDF || window.jsPDF;
    if (!jsPdfLib) {
        throw new Error("No se encontró la librería jsPDF. Incluye jsPDF en index.html para compilar el informe.");
    }

    const doc = new jsPdfLib({ orientation: "portrait", unit: "mm", format: "a4" });
    const pageW = doc.internal.pageSize.getWidth();
    const margin = 14;

    doc.setFontSize(15);
    doc.setTextColor(15, 23, 42);
    doc.text("INFORME DE OBSERVACIONES Y EVIDENCIAS", margin, 20);

    doc.setFontSize(10);
    doc.setTextColor(71, 85, 105);
    doc.text(`Archivo: ${nombreArchivoPdf}`, margin, 28);
    doc.text(`Fecha: ${new Date().toLocaleString("es-CO")}`, margin, 34);
    doc.text(`Emitido por: ${window.currentUser?.nombre || "Usuario"} (${window.currentUser?.cargo || "CDE"})`, margin, 40);

    doc.setDrawColor(203, 213, 225);
    doc.line(margin, 44, pageW - margin, 44);

    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text(`Asunto: ${asunto}`, margin, 52);

    doc.setFontSize(10);
    doc.setTextColor(51, 65, 85);
    const descLines = doc.splitTextToSize(descripcion || "Sin descripción adicional.", pageW - margin * 2);
    doc.text(descLines, margin, 60);

    capturasGlobales.forEach((cap, idx) => {
        doc.addPage();
        doc.setFontSize(11);
        doc.setTextColor(15, 23, 42);
        doc.text(`Evidencia #${idx + 1} — ${cap.origen}${cap.detalle ? ` (${cap.detalle})` : ""}`, margin, 18);

        doc.setFontSize(8.5);
        doc.setTextColor(100, 116, 139);
        doc.text(`Archivo origen: ${cap.archivo} | Capturado: ${cap.fecha}`, margin, 24);

        const maxImgW = pageW - margin * 2;
        const maxImgH = 190;
        doc.addImage(cap.dataUrl, "PNG", margin, 30, maxImgW, maxImgH, undefined, "FAST");

        doc.setFontSize(10);
        doc.setTextColor(15, 23, 42);
        doc.text("Nota / Observación:", margin, 232);
        doc.setFontSize(9.5);
        doc.setTextColor(51, 65, 85);
        const notaLines = doc.splitTextToSize(cap.nota || "Sin nota específica.", pageW - margin * 2);
        doc.text(notaLines, margin, 239);
    });

    return {
        blob: doc.output("blob"),
        fileName: nombreArchivoPdf
    };
}

function limpiarBandejaTrasEnvioExitoso() {
    capturasGlobales = [];
    guardarCapturasEnStorage();
    renderizarMiniaturasBandeja();
    cerrarModalCapturasConsolidadas();
}

// ==============================================================================
// 6. ESCUCHA GLOBAL: CTRL+V (RESPALDO UNIVERSAL) Y ESCAPE EN CASCADA
// ==============================================================================
document.addEventListener("paste", (e) => {
    const items = e.clipboardData?.items;
    if (!items) return;

    for (const item of items) {
        if (item.type.startsWith("image/")) {
            const file = item.getAsFile();
            const reader = new FileReader();
            reader.onload = (ev) => {
                const idx = agregarCapturaGlobal({
                    dataUrl: ev.target.result,
                    origen: "Pantallazo (Ctrl+V)",
                    archivo: "Captura_Portapapeles.png",
                    detalle: "",
                    tipo: "IMAGEN"
                });
                if (idx !== null) abrirEditorAnotacion(idx);
            };
            reader.readAsDataURL(file);
            break;
        }
    }
});

window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
        const txtFloat = document.getElementById("anotadorTextoFlotante");
        if (txtFloat) {
            txtFloat.remove();
            anotadorDibujando = false;
            e.preventDefault();
            e.stopPropagation();
            return;
        }

        const editorModal = document.getElementById("modalAnotadorCaptura");
        if (editorModal && editorModal.style.display !== "none") {
            cerrarEditorAnotacion();
            e.preventDefault();
            e.stopPropagation();
            return;
        }

        const bandejaModal = document.getElementById("capturaConsolidadaModal");
        if (bandejaModal && bandejaModal.style.display !== "none" && !bandejaModal.classList.contains("modal-hidden")) {
            cerrarModalCapturasConsolidadas();
            e.preventDefault();
            e.stopPropagation();
            return;
        }
    }

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        const editorModal = document.getElementById("modalAnotadorCaptura");
        if (editorModal && editorModal.style.display !== "none") {
            e.preventDefault();
            deshacerTrazoAnotador();
        }
    }
}, true);

document.addEventListener("DOMContentLoaded", cargarCapturasDesdeStorage);
