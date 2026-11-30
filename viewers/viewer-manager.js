// ==============================================================================
// GESTOR MULTIMODAL DE VISORES (PDF, IMÁGENES, VIDEOS, IFC) — INNOVARQZ CDE v2.8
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
    const ext = nombreArchivo.split('.').pop().toLowerCase();
    const esMovilPequeno = window.innerWidth < 600;

    let targetDirectUrl = driveUrl;
    if (driveUrl.includes("drive.google.com/file/d/")) {
        targetDirectUrl = driveUrl.replace("/view?usp=drivesdk", "/preview").replace("/view", "/preview");
    }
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

    registrarAperturaModalEnHistorial("viewerModal");
    desplegarModalIframe(targetDirectUrl, nombreArchivo, esMovilPequeno);
}

function openCurrentInExternalTab() {
    if (currentExternalUrl) window.open(currentExternalUrl, "_blank");
}

function desplegarModalIframe(url, titulo, mostrarZoomControls) {
    const modal = document.getElementById("viewerModal");
    const scalerWrapper = document.getElementById("iframeScalerWrapper");
    const frame = document.getElementById("modalViewerFrame");
    const imgWrapper = document.getElementById("imageViewerWrapper");
    const ifcCont = document.getElementById("modalIfcContainer");
    const loading = document.getElementById("viewerLoadingIndicator");
    const title = document.getElementById("viewerTitle");
    const zoomControls = document.getElementById("viewerFloatingZoomControls");

    if (!modal) return;
    title.innerText = `Previsualizando: ${titulo}`;

    if (imgWrapper) imgWrapper.style.display = "none";
    if (ifcCont) ifcCont.style.display = "none";

    resetActiveZoom();
    activeZoomTarget = "PDF";

    scalerWrapper.style.display = "flex";
    if (zoomControls) zoomControls.style.display = mostrarZoomControls ? "flex" : "none";

    actualizarProgresoVisorInterno(35, "Conectando documento desde Google Drive...");

    modal.style.display = "flex";
    modal.classList.remove("modal-hidden");
    modal.classList.add("modal-overlay");

    frame.onload = () => {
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
    const loading = document.getElementById("viewerLoadingIndicator");
    const title = document.getElementById("viewerTitle");
    const zoomControls = document.getElementById("viewerFloatingZoomControls");

    if (!modal) return;
    title.innerText = `Previsualizando: ${titulo}`;

    if (scalerWrapper) scalerWrapper.style.display = "none";
    if (frame) frame.src = "about:blank";
    if (ifcCont) ifcCont.style.display = "none";

    resetActiveZoom();
    activeZoomTarget = "IMAGE";

    imgWrapper.style.display = "flex";
    if (zoomControls) zoomControls.style.display = "flex";

    actualizarProgresoVisorInterno(40, "Descargando imagen en alta resolución...");

    let imgDirectUrl = driveUrl;
    const match = driveUrl.match(/[-\w]{25,}/);
    if (match) {
        imgDirectUrl = `https://www.googleapis.com/drive/v3/files/${match[0]}?alt=media&key=${GOOGLE_DRIVE_API_KEY}`;
    }

    imgElement.onload = () => {
        actualizarProgresoVisorInterno(100, "Imagen cargada");
        setTimeout(() => { if (loading) loading.style.display = "none"; }, 180);
    };
    imgElement.onerror = () => {
        if (loading) loading.style.display = "none";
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
    const loading = document.getElementById("viewerLoadingIndicator");
    const title = document.getElementById("viewerTitle");
    const zoomControls = document.getElementById("viewerFloatingZoomControls");

    if (!modal) return;
    title.innerText = `Previsualizando BIM 3D: ${titulo}`;

    if (scalerWrapper) scalerWrapper.style.display = "none";
    if (frame) frame.src = "about:blank";
    if (imgWrapper) imgWrapper.style.display = "none";
    if (zoomControls) zoomControls.style.display = "none";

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
    const loading = document.getElementById("viewerLoadingIndicator");
    const zoomControls = document.getElementById("viewerFloatingZoomControls");
    const dragOverlay = document.getElementById("dragCaptureOverlay");

    if (frame) frame.src = "about:blank";
    if (scalerWrapper) scalerWrapper.style.display = "none";
    if (imgWrapper) imgWrapper.style.display = "none";
    if (zoomControls) zoomControls.style.display = "none";
    if (dragOverlay) dragOverlay.style.display = "none";
    if (loading) loading.style.display = "none";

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
        if (activeZoomTarget === "IMAGE" || activeZoomTarget === "PDF") {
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
    } else if (activeZoomTarget === "PDF") {
        const frame = document.getElementById("modalViewerFrame");
        if (frame) frame.style.transform = transformStyle;
    }
}
