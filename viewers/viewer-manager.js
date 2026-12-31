// ==============================================================================
// GESTOR MULTIMODAL DE VISORES (PDF.js CANVAS, IMÁGENES, VIDEOS, IFC) — INNOVARQZ CDE v3.3
// Renderizado nativo PDF.js capturable, respaldo automático /preview en Google Drive
// y puente de captura unificado hacia viewers/capturador-anotador.js
// ==============================================================================
let activeZoomScale = 1;
let activePanX = 0;
let activePanY = 0;
let isPanningActive = false;
let startPanX = 0;
let startPanY = 0;
let touchStartDist = 0;
let activeZoomTarget = null;
let currentExternalUrl = "";
let iframeLoadTimeoutId = null;

// Estado del visor nativo PDF.js (v3.3)
let pdfDocInstance = null;
let pdfCurrentPage = 1;
let pdfTotalPages = 1;
let pdfRenderTask = null;

function extraerIdDriveSeguro(url) {
    if (!url || typeof url !== "string") return "";
    const match = url.match(/[-\w]{25,}/);
    return match ? match[0] : "";
}

function limpiarTimeoutIframe() {
    if (iframeLoadTimeoutId) {
        clearTimeout(iframeLoadTimeoutId);
        iframeLoadTimeoutId = null;
    }
}

function mostrarErrorRespaldoVisor(mensaje) {
    const loading = document.getElementById("viewerLoadingIndicator");
    if (!loading) return;
    loading.style.display = "block";
    loading.innerHTML = `
        <div style="background:#0f172a; border:1px solid #d97706; border-radius:10px; padding:18px 22px; text-align:center; max-width:340px; box-shadow:0 10px 28px rgba(0,0,0,0.6);">
            <div style="font-size:1.4rem; margin-bottom:6px;">⚠️</div>
            <div style="font-size:0.82rem; color:#f8fafc; font-weight:600; margin-bottom:10px;">${mensaje}</div>
            <button type="button" onclick="openCurrentInExternalTab()" style="background:#0284c7; color:#fff; border:none; border-radius:6px; padding:7px 14px; font-size:0.78rem; font-weight:bold; cursor:pointer;">
                🔗 Abrir en Google Drive
            </button>
        </div>
    `;
}

function actualizarProgresoVisorInterno(pct, texto) {
    const loading = document.getElementById("viewerLoadingIndicator");
    if (!loading) return;
    loading.style.display = "block";

    const r = 24;
    const c = 2 * Math.PI * r;
    const offset = c - (Math.min(100, Math.max(0, pct)) / 100) * c;

    loading.innerHTML = `
        <div style="display:flex; flex-direction:column; align-items:center; gap:8px;">
            <div style="position:relative; width:60px; height:60px; display:flex; align-items:center; justify-content:center;">
                <svg width="60" height="60" style="transform: rotate(-90deg);">
                    <circle cx="30" cy="30" r="${r}" stroke="#334155" stroke-width="5" fill="transparent" />
                    <circle cx="30" cy="30" r="${r}" stroke="#38bdf8" stroke-width="5" fill="transparent"
                        stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}"
                        stroke-linecap="round" style="transition: stroke-dashoffset 0.15s ease;" />
                </svg>
                <span style="position:absolute; font-size:0.78rem; font-weight:bold; color:#f8fafc;">${Math.round(pct)}%</span>
            </div>
            <div style="font-size:0.8rem; color:#f8fafc; font-weight:600;">${texto}</div>
        </div>
    `;
}

async function openViewerModal(driveUrl, nombreArchivo) {
    const ext = (nombreArchivo || "").split('.').pop().toLowerCase();
    const esMovilPequeno = window.innerWidth < 600;

    const fileId = extraerIdDriveSeguro(driveUrl);
    const targetDirectUrl = (driveUrl && driveUrl.includes("drive.google.com") && fileId)
        ? `https://drive.google.com/file/d/${fileId}/preview`
        : driveUrl;

    currentExternalUrl = targetDirectUrl;

    if (["mp4", "webm", "mov"].includes(ext)) {
        if (esMovilPequeno) { window.open(targetDirectUrl, "_blank"); return; }
        registrarAperturaModalEnHistorial("viewerModal");
        desplegarModalIframe(targetDirectUrl, nombreArchivo, false);
        return;
    }

    if (ext === "ifc") {
        registrarAperturaModalEnHistorial("viewerModal");
        desplegarModalIFC(driveUrl, nombreArchivo);
        return;
    }

    if (["png", "jpg", "jpeg", "webp"].includes(ext)) {
        registrarAperturaModalEnHistorial("viewerModal");
        desplegarModalImagen(driveUrl, nombreArchivo);
        return;
    }

    if (ext === "pdf" && typeof pdfjsLib !== "undefined") {
        registrarAperturaModalEnHistorial("viewerModal");
        desplegarModalPDFCanvas(driveUrl, nombreArchivo, targetDirectUrl);
        return;
    }

    registrarAperturaModalEnHistorial("viewerModal");
    desplegarModalIframe(targetDirectUrl, nombreArchivo, esMovilPequeno);
}

function openCurrentInExternalTab() {
    if (currentExternalUrl) window.open(currentExternalUrl, "_blank");
}

// ==============================================================================
// VISOR NATIVO PDF.JS SOBRE CANVAS (100% CAPTURABLE EN PC Y MÓVIL — v3.3)
// ==============================================================================
async function desplegarModalPDFCanvas(driveUrl, titulo, fallbackPreviewUrl) {
    const modal = document.getElementById("viewerModal");
    const scalerWrapper = document.getElementById("iframeScalerWrapper");
    const frame = document.getElementById("modalViewerFrame");
    const imgWrapper = document.getElementById("imageViewerWrapper");
    const ifcCont = document.getElementById("modalIfcContainer");
    const pdfWrapper = document.getElementById("pdfCanvasWrapper");
    const pdfBar = document.getElementById("pdfPaginationBar");
    const loading = document.getElementById("viewerLoadingIndicator");
    const title = document.getElementById("viewerTitle");
    const zoomControls = document.getElementById("viewerFloatingZoomControls");

    if (!modal || !pdfWrapper) {
        desplegarModalIframe(fallbackPreviewUrl, titulo, window.innerWidth < 600);
        return;
    }

    title.innerText = `Previsualizando: ${titulo}`;
    limpiarTimeoutIframe();

    if (scalerWrapper) scalerWrapper.style.display = "none";
    if (frame) frame.src = "about:blank";
    if (imgWrapper) imgWrapper.style.display = "none";
    if (ifcCont) ifcCont.style.display = "none";

    resetActiveZoom();
    activeZoomTarget = "PDF_CANVAS";

    pdfWrapper.style.display = "flex";
    if (zoomControls) zoomControls.style.display = "flex";
    actualizarBotonCapturaHeaderVisor(true);

    actualizarProgresoVisorInterno(20, "Descargando documento PDF...");

    modal.style.display = "flex";
    modal.classList.remove("modal-hidden");
    modal.classList.add("modal-overlay");

    try {
        pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.16.105/pdf.worker.min.js";

        const fileId = extraerIdDriveSeguro(driveUrl);
        const fetchUrl = (fileId && typeof GOOGLE_DRIVE_API_KEY !== "undefined")
            ? `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media&key=${GOOGLE_DRIVE_API_KEY}`
            : driveUrl;

        const resp = await fetch(fetchUrl);
        if (!resp.ok) throw new Error(`No se pudo descargar el PDF (${resp.status})`);

        actualizarProgresoVisorInterno(55, "Procesando páginas con PDF.js...");
        const arrayBuffer = await resp.arrayBuffer();

        if (pdfDocInstance) {
            try { pdfDocInstance.destroy(); } catch (e) {}
            pdfDocInstance = null;
        }

        pdfDocInstance = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        pdfTotalPages = pdfDocInstance.numPages || 1;
        pdfCurrentPage = 1;

        const countEl = document.getElementById("pdfPageCount");
        if (countEl) countEl.innerText = pdfTotalPages;
        if (pdfBar) pdfBar.style.display = pdfTotalPages > 1 ? "flex" : "none";

        await renderizarPaginaPDF(pdfCurrentPage);
        actualizarProgresoVisorInterno(100, "Documento listo");
        setTimeout(() => { if (loading) loading.style.display = "none"; }, 180);
    } catch (err) {
        console.warn("Fallo al renderizar con PDF.js; usando respaldo iframe de Drive:", err);
        if (pdfWrapper) pdfWrapper.style.display = "none";
        if (pdfBar) pdfBar.style.display = "none";
        desplegarModalIframe(fallbackPreviewUrl, titulo, window.innerWidth < 600);
    }
}

async function renderizarPaginaPDF(numPagina) {
    if (!pdfDocInstance) return;
    const canvas = document.getElementById("pdfViewerCanvas");
    const pageEl = document.getElementById("pdfPageNum");
    if (!canvas) return;

    if (pdfRenderTask) {
        try { pdfRenderTask.cancel(); } catch (e) {}
    }

    const page = await pdfDocInstance.getPage(numPagina);
    const escalaBase = Math.min(2.0, window.devicePixelRatio > 1 ? 1.8 : 1.5);
    const viewport = page.getViewport({ scale: escalaBase });

    canvas.width = viewport.width;
    canvas.height = viewport.height;

    const ctx = canvas.getContext("2d");
    pdfRenderTask = page.render({ canvasContext: ctx, viewport: viewport });
    await pdfRenderTask.promise;
    pdfRenderTask = null;

    if (pageEl) pageEl.innerText = numPagina;
}

async function cambiarPaginaPDF(delta) {
    if (!pdfDocInstance) return;
    const nueva = pdfCurrentPage + delta;
    if (nueva < 1 || nueva > pdfTotalPages) return;
    pdfCurrentPage = nueva;
    resetActiveZoom();
    await renderizarPaginaPDF(pdfCurrentPage);
}

function desplegarModalIframe(url, titulo, mostrarZoomControls) {
    const modal = document.getElementById("viewerModal");
    const scalerWrapper = document.getElementById("iframeScalerWrapper");
    const frame = document.getElementById("modalViewerFrame");
    const imgWrapper = document.getElementById("imageViewerWrapper");
    const ifcCont = document.getElementById("modalIfcContainer");
    const pdfWrapper = document.getElementById("pdfCanvasWrapper");
    const pdfBar = document.getElementById("pdfPaginationBar");
    const loading = document.getElementById("viewerLoadingIndicator");
    const title = document.getElementById("viewerTitle");
    const zoomControls = document.getElementById("viewerFloatingZoomControls");

    if (!modal) return;
    title.innerText = `Previsualizando: ${titulo}`;

    limpiarTimeoutIframe();
    if (imgWrapper) imgWrapper.style.display = "none";
    if (ifcCont) ifcCont.style.display = "none";
    if (pdfWrapper) pdfWrapper.style.display = "none";
    if (pdfBar) pdfBar.style.display = "none";

    resetActiveZoom();
    activeZoomTarget = "PDF";

    scalerWrapper.style.display = "flex";
    if (zoomControls) zoomControls.style.display = mostrarZoomControls ? "flex" : "none";
    actualizarBotonCapturaHeaderVisor(true);

    actualizarProgresoVisorInterno(35, "Conectando documento desde Google Drive...");

    modal.style.display = "flex";
    modal.classList.remove("modal-hidden");
    modal.classList.add("modal-overlay");

    iframeLoadTimeoutId = setTimeout(() => {
        mostrarErrorRespaldoVisor("La vista previa está tardando más de lo habitual o fue restringida por el navegador.");
    }, 12000);

    frame.onload = () => {
        limpiarTimeoutIframe();
        actualizarProgresoVisorInterno(100, "Documento listo");
        setTimeout(() => { if (loading) loading.style.display = "none"; }, 220);
    };

    setTimeout(() => {
        actualizarProgresoVisorInterno(70, "Renderizando vista previa...");
        if (frame.contentWindow) frame.contentWindow.location.replace(url);
        else frame.src = url;
    }, 40);
}

function desplegarModalImagen(driveUrl, titulo) {
    const modal = document.getElementById("viewerModal");
    const scalerWrapper = document.getElementById("iframeScalerWrapper");
    const frame = document.getElementById("modalViewerFrame");
    const imgWrapper = document.getElementById("imageViewerWrapper");
    const imgElement = document.getElementById("modalImageViewer");
    const ifcCont = document.getElementById("modalIfcContainer");
    const pdfWrapper = document.getElementById("pdfCanvasWrapper");
    const pdfBar = document.getElementById("pdfPaginationBar");
    const loading = document.getElementById("viewerLoadingIndicator");
    const title = document.getElementById("viewerTitle");
    const zoomControls = document.getElementById("viewerFloatingZoomControls");

    if (!modal) return;
    title.innerText = `Previsualizando: ${titulo}`;

    limpiarTimeoutIframe();
    if (scalerWrapper) scalerWrapper.style.display = "none";
    if (frame) frame.src = "about:blank";
    if (ifcCont) ifcCont.style.display = "none";
    if (pdfWrapper) pdfWrapper.style.display = "none";
    if (pdfBar) pdfBar.style.display = "none";

    resetActiveZoom();
    activeZoomTarget = "IMAGE";

    imgWrapper.style.display = "flex";
    if (zoomControls) zoomControls.style.display = "flex";
    actualizarBotonCapturaHeaderVisor(true);

    actualizarProgresoVisorInterno(40, "Descargando imagen en alta resolución...");

    let imgDirectUrl = driveUrl;
    const fileId = extraerIdDriveSeguro(driveUrl);
    if (fileId) {
        imgDirectUrl = `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media&key=${GOOGLE_DRIVE_API_KEY}`;
    }

    imgElement.onload = () => {
        actualizarProgresoVisorInterno(100, "Imagen cargada");
        setTimeout(() => { if (loading) loading.style.display = "none"; }, 180);
    };
    imgElement.onerror = () => {
        mostrarErrorRespaldoVisor("No se pudo cargar la imagen directamente en el visor.");
    };
    imgElement.src = imgDirectUrl;

    modal.style.display = "flex";
    modal.classList.remove("modal-hidden");
    modal.classList.add("modal-overlay");
}

async function desplegarModalIFC(driveUrl, titulo) {
    const modal = document.getElementById("viewerModal");
    const scalerWrapper = document.getElementById("iframeScalerWrapper");
    const frame = document.getElementById("modalViewerFrame");
    const imgWrapper = document.getElementById("imageViewerWrapper");
    const ifcCont = document.getElementById("modalIfcContainer");
    const pdfWrapper = document.getElementById("pdfCanvasWrapper");
    const pdfBar = document.getElementById("pdfPaginationBar");
    const loading = document.getElementById("viewerLoadingIndicator");
    const title = document.getElementById("viewerTitle");
    const zoomControls = document.getElementById("viewerFloatingZoomControls");

    if (!modal) return;
    title.innerText = `Previsualizando BIM 3D: ${titulo}`;

    limpiarTimeoutIframe();
    if (scalerWrapper) scalerWrapper.style.display = "none";
    if (frame) frame.src = "about:blank";
    if (imgWrapper) imgWrapper.style.display = "none";
    if (pdfWrapper) pdfWrapper.style.display = "none";
    if (pdfBar) pdfBar.style.display = "none";
    if (zoomControls) zoomControls.style.display = "none";
    actualizarBotonCapturaHeaderVisor(false);

    resetActiveZoom();
    activeZoomTarget = null;

    ifcCont.style.display = "block";
    actualizarProgresoVisorInterno(5, "Iniciando descarga del modelo IFC...");

    modal.style.display = "flex";
    modal.classList.remove("modal-hidden");
    modal.classList.add("modal-overlay");

    try {
        await inicializarVisorIFC(driveUrl, ifcCont, (pct, msg) => {
            actualizarProgresoVisorInterno(pct, msg);
        });
    } catch (err) {
        console.error("Error al cargar IFC 3D:", err);
        alert("⚠️ No se pudo inicializar la geometría del modelo IFC: " + err.message);
    } finally {
        setTimeout(() => {
            if (loading) loading.style.display = "none";
        }, 250);
    }
}

function closeViewerModal(triggerHistory = true) {
    const modal = document.getElementById("viewerModal");
    const scalerWrapper = document.getElementById("iframeScalerWrapper");
    const frame = document.getElementById("modalViewerFrame");
    const imgWrapper = document.getElementById("imageViewerWrapper");
    const ifcCont = document.getElementById("modalIfcContainer");
    const pdfWrapper = document.getElementById("pdfCanvasWrapper");
    const pdfBar = document.getElementById("pdfPaginationBar");
    const pdfCanvas = document.getElementById("pdfViewerCanvas");
    const loading = document.getElementById("viewerLoadingIndicator");
    const zoomControls = document.getElementById("viewerFloatingZoomControls");
    const dragOverlay = document.getElementById("dragCaptureOverlay");

    limpiarTimeoutIframe();
    if (frame) frame.src = "about:blank";
    if (scalerWrapper) scalerWrapper.style.display = "none";
    if (imgWrapper) imgWrapper.style.display = "none";
    if (pdfWrapper) pdfWrapper.style.display = "none";
    if (pdfBar) pdfBar.style.display = "none";
    if (zoomControls) zoomControls.style.display = "none";
    if (dragOverlay) dragOverlay.style.display = "none";
    if (loading) loading.style.display = "none";
    actualizarBotonCapturaHeaderVisor(false);

    if (pdfRenderTask) {
        try { pdfRenderTask.cancel(); } catch (e) {}
        pdfRenderTask = null;
    }
    if (pdfDocInstance) {
        try { pdfDocInstance.destroy(); } catch (e) {}
        pdfDocInstance = null;
    }
    if (pdfCanvas) {
        const ctx = pdfCanvas.getContext("2d");
        if (ctx) ctx.clearRect(0, 0, pdfCanvas.width, pdfCanvas.height);
    }

    resetActiveZoom();

    if (typeof limpiarRecursosIFC === "function") {
        limpiarRecursosIFC(ifcCont);
    }

    modalActivoId = null;
    currentExternalUrl = "";

    if (modal) {
        modal.style.setProperty("display", "none", "important");
        modal.classList.remove("modal-overlay");
        modal.classList.add("modal-hidden");
    }

    if (triggerHistory && window.history.state && window.history.state.modalOpen) {
        window.history.back();
    }
}

function setupUniversalZoomInteractions() {
    const container = document.getElementById("viewerContainer");
    const dragOverlay = document.getElementById("dragCaptureOverlay");
    if (!container || !dragOverlay) return;

    container.addEventListener("wheel", (e) => {
        if (activeZoomTarget === "IMAGE" || activeZoomTarget === "PDF" || activeZoomTarget === "PDF_CANVAS") {
            e.preventDefault();
            const delta = e.deltaY > 0 ? -0.25 : 0.25;
            zoomActiveElement(delta);
        }
    }, { passive: false });

    dragOverlay.addEventListener("mousedown", (e) => {
        if (activeZoomScale <= 1) return;
        isPanningActive = true;
        startPanX = e.clientX - activePanX;
        startPanY = e.clientY - activePanY;
    });

    window.addEventListener("mousemove", (e) => {
        if (!isPanningActive) return;
        activePanX = e.clientX - startPanX;
        activePanY = e.clientY - startPanY;
        applyActiveTransform();
    });

    window.addEventListener("mouseup", () => { isPanningActive = false; });

    dragOverlay.addEventListener("touchstart", (e) => {
        if (e.touches.length === 1 && activeZoomScale > 1) {
            isPanningActive = true;
            startPanX = e.touches[0].clientX - activePanX;
            startPanY = e.touches[0].clientY - activePanY;
        } else if (e.touches.length === 2) {
            touchStartDist = getTouchDistance(e.touches);
        }
    }, { passive: true });

    dragOverlay.addEventListener("touchmove", (e) => {
        if (e.touches.length === 1 && isPanningActive) {
            activePanX = e.touches[0].clientX - startPanX;
            activePanY = e.touches[0].clientY - startPanY;
            applyActiveTransform();
        } else if (e.touches.length === 2) {
            const currentDist = getTouchDistance(e.touches);
            const diff = currentDist - touchStartDist;
            if (Math.abs(diff) > 5) {
                zoomActiveElement(diff * 0.006);
                touchStartDist = currentDist;
            }
        }
    }, { passive: true });

    dragOverlay.addEventListener("touchend", () => { isPanningActive = false; });
}

function getTouchDistance(touches) {
    const dx = touches[0].clientX - touches[1].clientX;
    const dy = touches[0].clientY - touches[1].clientY;
    return Math.sqrt(dx * dx + dy * dy);
}

function zoomActiveElement(delta) {
    activeZoomScale = Math.min(Math.max(1, activeZoomScale + delta), 4.5);
    const dragOverlay = document.getElementById("dragCaptureOverlay");
    if (dragOverlay) dragOverlay.style.display = (activeZoomScale > 1) ? "block" : "none";
    if (activeZoomScale === 1) { activePanX = 0; activePanY = 0; }
    applyActiveTransform();
}

function resetActiveZoom() {
    activeZoomScale = 1;
    activePanX = 0;
    activePanY = 0;
    const dragOverlay = document.getElementById("dragCaptureOverlay");
    if (dragOverlay) dragOverlay.style.display = "none";
    applyActiveTransform();
}

function applyActiveTransform() {
    const transformStyle = `translate(${activePanX}px, ${activePanY}px) scale(${activeZoomScale})`;
    if (activeZoomTarget === "IMAGE") {
        const img = document.getElementById("modalImageViewer");
        if (img) img.style.transform = transformStyle;
    } else if (activeZoomTarget === "PDF_CANVAS") {
        const pdfCanvas = document.getElementById("pdfViewerCanvas");
        if (pdfCanvas) pdfCanvas.style.transform = transformStyle;
    } else if (activeZoomTarget === "PDF") {
        const frame = document.getElementById("modalViewerFrame");
        if (frame) frame.style.transform = transformStyle;
    }
}

// ==============================================================================
// PUENTE DE CAPTURA PARA PDF, IMÁGENES Y VIDEO (v3.3)
// ==============================================================================
function actualizarBotonCapturaHeaderVisor(mostrar) {
    let btn = document.getElementById("btnViewerGlobalCapture");
    const header = document.querySelector("#viewerModal .viewer-modal-header > div");
    if (!header) return;

    if (!btn) {
        btn = document.createElement("button");
        btn.type = "button";
        btn.id = "btnViewerGlobalCapture";
        btn.className = "btn-secondary";
        btn.style.cssText = "border-color:#10b981; color:#10b981; font-weight:bold;";
        btn.innerHTML = "📸 Capturar / Anotar";
        btn.title = "Capturar la vista actual y abrir el editor de anotaciones";
        btn.onclick = () => {
            if (typeof capturarDesdeVisorActivo === "function") {
                capturarDesdeVisorActivo({ abrirEditor: true });
            }
        };
        header.insertBefore(btn, header.firstChild);
    }

    btn.style.display = mostrar ? "inline-flex" : "none";
}
