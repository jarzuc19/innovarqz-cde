// ==============================================================================
// CONFIGURACIÓN CENTRALIZADA DE SERVICIOS - CDE INNOVARQZ (VERSIÓN 3.3 MODULAR)
// ==============================================================================
const SUPABASE_URL = "https://bjlqtzrcrofpqlmyvoob.supabase.co";
const SUPABASE_KEY = "sb_publishable_htPtQvL-1wrLfu7ACHBg1w_epAZsu1E";
const WEBHOOK_APPS_SCRIPT = "https://script.google.com/macros/s/AKfycbyZROxo0lJW9ImGGlRfS-Ila6H5pMAgN4RupXKV4_WwKcBewLku3kgyvh_Tr359Oij01w/exec";
const GOOGLE_DRIVE_API_KEY = "AIzaSyDeV3Idy0ZPoCkzDcdEmO78VkdR7t0HpDQ";

const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let currentUser = null;
let userPermissions = null;
let activeProjectId = null;
let activeProjectCode = null;
let activeTab = "01_WIP";
let activeSubfolder = "TODAS";
let pendingOtpEmail = null;
let isValidatingOtp = false;

// MAPA DE SUBCARPETAS ISO 19650 POR ESTADO
const SUBCARPETAS_MAP = {
    "01_WIP": ["TODAS", "ARQ_Arquitectura", "EST_Estructura", "MEP_Instalaciones"],
    "02_SHARED": ["TODAS", "01_Modelos_3D", "02_Planos_Coordinados", "03_Informes_Interferencias"],
    "03_PUBLISHED": ["TODAS", "01_Modelos_Aprobados", "02_Planos_Contractuales", "03_Actas_y_Memorias"],
    "04_ARCHIVED": []
};

// REGLAS TÉCNICAS DE EXTENSIONES COMPATIBLES POR TIPO ISO 19650
const REGLAS_TIPO_EXTENSION = {
    "M3": ["ifc", "rvt", "pln", "nwc", "nwd"],
    "PL": ["dwg", "pdf", "dxf", "plt"],
    "DR": ["dwg", "pdf", "dxf"],
    "VI": ["mp4", "mov", "webm", "mkv", "avi"],
    "IM": ["png", "jpg", "jpeg", "webp", "tiff", "tif"],
    "INF": ["pdf", "xlsx", "xls", "docx", "doc", "html", "dwg"],
    "MEM": ["pdf", "docx", "doc", "xlsx", "dwg"],
    "REP": ["pdf"],
    "ACT": ["pdf"],
    "CON": ["pdf"],
    "BEP": ["pdf"],
    "OC": ["pdf"]
};

// SELECCIÓN MÚLTIPLE PARA PROMOCIÓN Y ARCHIVADO POR LOTE
const selectedFilesForBatch = new Map();

// BANDEJA DE PRECARGA / COLA DE ENTREGA POR LOTE
const stagedUploadList = [];

// CONTROL DE PILA DE HISTORIAL
let modalActivoId = null;

// GESTIÓN DE LIENZO DE FIRMA MANUSCRITA
let signaturePadCanvas = null;
let signaturePadCtx = null;
let isDrawingSignature = false;
let hasDrawnSignature = false;

// ==============================================================================
// INDICADOR CIRCULAR DE PROGRESO GLOBAL (SVG RADIAL PROGRESS RING v3.3)
// ==============================================================================
function mostrarProgresoCircular(porcentaje, mensaje = "Procesando...") {
    let overlay = document.getElementById("globalProgressOverlay");
    if (!overlay) {
        overlay = document.createElement("div");
        overlay.id = "globalProgressOverlay";
        overlay.style.cssText = "position:fixed; inset:0; background:rgba(2,6,23,0.82); backdrop-filter:blur(4px); z-index:200000; display:flex; align-items:center; justify-content:center;";
        document.body.appendChild(overlay);
    }

    const pct = Math.min(100, Math.max(0, Math.round(porcentaje)));
    const r = 34;
    const c = 2 * Math.PI * r;
    const offset = c - (pct / 100) * c;

    overlay.style.display = "flex";
    overlay.innerHTML = `
        <div style="background:#0f172a; border:1px solid #d97706; border-radius:12px; padding:22px 28px; text-align:center; box-shadow:0 12px 32px rgba(0,0,0,0.7); max-width:340px; width:90%;">
            <div style="position:relative; width:84px; height:84px; margin:0 auto 12px auto; display:flex; align-items:center; justify-content:center;">
                <svg width="84" height="84" style="transform: rotate(-90deg);">
                    <circle cx="42" cy="42" r="${r}" stroke="#1e293b" stroke-width="6" fill="transparent" />
                    <circle cx="42" cy="42" r="${r}" stroke="#d97706" stroke-width="6" fill="transparent"
                        stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}"
                        stroke-linecap="round" style="transition: stroke-dashoffset 0.2s ease;" />
                </svg>
                <span style="position:absolute; font-size:0.95rem; font-weight:bold; color:#f8fafc;">${pct}%</span>
            </div>
            <div style="font-size:0.84rem; color:#f8fafc; font-weight:600; line-height:1.4;">${mensaje}</div>
            <small style="color:#94a3b8; display:block; margin-top:4px;">CDE InnovArqZ ISO 19650 v3.3</small>
        </div>
    `;
}

function ocultarProgresoCircular() {
    const overlay = document.getElementById("globalProgressOverlay");
    if (overlay) overlay.style.display = "none";
}

// ==============================================================================
// INICIALIZACIÓN Y NAVEGACIÓN
// ==============================================================================
document.addEventListener("DOMContentLoaded", () => {
    const requestOtpForm = document.getElementById("requestOtpForm");
    if (requestOtpForm) requestOtpForm.addEventListener("submit", handleSolicitarTokenOTP);

    const verifyOtpForm = document.getElementById("verifyOtpForm");
    if (verifyOtpForm) verifyOtpForm.addEventListener("submit", handleValidarTokenOTP);

    const otpCodeInput = document.getElementById("otpCodeInput");
    if (otpCodeInput) {
        otpCodeInput.addEventListener("input", () => {
            const soloDigitos = otpCodeInput.value.replace(/\D/g, "").slice(0, 6);
            if (otpCodeInput.value !== soloDigitos) otpCodeInput.value = soloDigitos;
            if (soloDigitos.length === 6 && !isValidatingOtp && pendingOtpEmail) {
                handleValidarTokenOTP();
            }
        });
        otpCodeInput.addEventListener("paste", (e) => {
            const pegado = (e.clipboardData || window.clipboardData).getData("text") || "";
            const soloDigitos = pegado.replace(/\D/g, "").slice(0, 6);
            if (soloDigitos.length === 6 && !isValidatingOtp && pendingOtpEmail) {
                e.preventDefault();
                otpCodeInput.value = soloDigitos;
                handleValidarTokenOTP();
            }
        });
    }

    const projectSelect = document.getElementById("projectSelect");
    if (projectSelect) projectSelect.addEventListener("change", handleProjectChange);

    const btnNewProject = document.getElementById("btnNewProject");
    if (btnNewProject) btnNewProject.addEventListener("click", prepareAndOpenProjectModal);

    const createProjectForm = document.getElementById("createProjectForm");
    if (createProjectForm) createProjectForm.addEventListener("submit", handleCreateProject);

    const uploadForm = document.getElementById("uploadForm");
    if (uploadForm) uploadForm.addEventListener("submit", handleAgregarAColaEntrega);

    const revisorForm = document.getElementById("revisorInstructionForm");
    if (revisorForm) revisorForm.addEventListener("submit", handleRevisorInstructionSubmit);

    const capturaForm = document.getElementById("formCapturaConsolidada");
    if (capturaForm) capturaForm.addEventListener("submit", handleEnviarCapturasAlCDE);

    vincularEventosNomenclaturaAsistida();

    setupDropdownWithOther("ubicacionSelect", "ubicacionOtherInput");
    setupDropdownWithOther("tipoSelect", "tipoOtherInput");
    if (typeof setupUniversalZoomInteractions === "function") {
        setupUniversalZoomInteractions();
    }

    window.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
            const editorAnotador = document.getElementById("modalAnotadorCaptura");
            if (editorAnotador && editorAnotador.style.display !== "none") {
                return; // capturador-anotador.js lo maneja
            }

            const toolsMenu = document.getElementById("ifcToolsDropdownMenu");
            const contextMenu = document.getElementById("ifcContextMenu");
            const guideBar = document.getElementById("ifcContextGuideBar");
            const walkPad = document.getElementById("walkTouchContainer");

            const menuHerramientasAbierto = toolsMenu && toolsMenu.style.display !== "none" && toolsMenu.offsetParent !== null;
            const menuContextualAbierto = contextMenu && contextMenu.style.display !== "none" && contextMenu.offsetParent !== null;
            const herramientaActiva = (guideBar && guideBar.style.display !== "none" && guideBar.offsetParent !== null) ||
                                      (walkPad && walkPad.style.display !== "none" && walkPad.offsetParent !== null) ||
                                      (typeof modoCaminarActivo !== "undefined" && modoCaminarActivo) ||
                                      (typeof herramientaActivaIFC !== "undefined" && herramientaActivaIFC !== null);

            if (menuHerramientasAbierto || menuContextualAbierto || herramientaActiva) {
                if (typeof ocultarMenuHerramientasIFC === "function") ocultarMenuHerramientasIFC();
                if (typeof ocultarMenuContextualIFC === "function") ocultarMenuContextualIFC();
                if (typeof cancelarHerramientaActiva === "function") cancelarHerramientaActiva();
                e.preventDefault();
                return;
            }

            cerrarCualquierModalAbierto();
        }
    });

    window.addEventListener("popstate", () => {
        cerrarCualquierModalAbierto(false);
    });

    function sincronizarProporcionVisor3D() {
        const container = document.getElementById("modalIfcContainer");
        if (!container) return;
        const w = container.clientWidth;
        const h = container.clientHeight;
        if (w <= 0 || h <= 0) return;

        if (typeof ifcCamera !== "undefined" && ifcCamera && typeof ifcRenderer !== "undefined" && ifcRenderer) {
            ifcCamera.aspect = w / h;
            ifcCamera.updateProjectionMatrix();
            ifcRenderer.setSize(w, h, false);
        }
        window.dispatchEvent(new Event("resize"));
    }

    window.addEventListener("orientationchange", () => {
        [100, 280, 550].forEach(delay => setTimeout(sincronizarProporcionVisor3D, delay));
    });

    if (window.visualViewport) {
        window.visualViewport.addEventListener("resize", () => {
            setTimeout(sincronizarProporcionVisor3D, 80);
        });
    }

    const ifcCont = document.getElementById("modalIfcContainer");
    if (ifcCont && typeof ResizeObserver !== "undefined") {
        const ro = new ResizeObserver(() => sincronizarProporcionVisor3D());
        ro.observe(ifcCont);
    }

    document.querySelectorAll(".tab-btn").forEach(btn => {
        btn.addEventListener("click", (e) => {
            const btnTarget = e.currentTarget;
            const requestedTab = btnTarget.dataset.tab;
            if (!validarAccesoPestana(requestedTab)) {
                alert(`⛔ Acceso denegado: Su rol (${currentUser ? currentUser.cargo : 'Sin Rol'}) no tiene permisos para acceder a la carpeta ${requestedTab}.`);
                return;
            }

            document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
            btnTarget.classList.add("active");
            activeTab = requestedTab;
            activeSubfolder = "TODAS";
            selectedFilesForBatch.clear();
            actualizarBarraAccionesPorLote();
            
            const clientCard = document.getElementById("clientApprovalCard");
            if (clientCard && currentUser) {
                const mostrarCard = (currentUser.cargo === "CLIENTE" && activeTab === "03_PUBLISHED");
                clientCard.style.display = mostrarCard ? "block" : "none";
            }

            const tidpPanel = document.getElementById("tidpKpiDashboardContainer");
            const filesCard = document.getElementById("mainFilesTableCard");
            const subBar = document.getElementById("subcarpetas-bar");
            if (activeTab === "TIDP_KPI") {
                if (filesCard) filesCard.style.display = "none";
                if (subBar) subBar.style.display = "none";
                if (tidpPanel) tidpPanel.style.display = "block";
                if (window.TidpKpiEngine) window.TidpKpiEngine.cargarYRenderizarTableroTidpKpi();
            } else {
                if (tidpPanel) tidpPanel.style.display = "none";
                if (filesCard) filesCard.style.display = "block";
                renderizarBarraSubcarpetas();
                loadFiles();
            }
        });
    });

    const savedSession = sessionStorage.getItem("cde_innovarqz_user");
    if (savedSession) {
        try {
            const parsedUser = JSON.parse(savedSession);
            if (parsedUser && parsedUser.email) {
                iniciarSesionEnInterfaz(parsedUser);
            }
        } catch (e) {
            sessionStorage.removeItem("cde_innovarqz_user");
        }
    }
});

// ==============================================================================
// AUTENTICACIÓN POR TOKEN OTP DINÁMICO DE 6 DÍGITOS
// ==============================================================================
async function handleSolicitarTokenOTP(e) {
    e.preventDefault();
    const emailInput = document.getElementById("emailInput");
    const btnSend = document.getElementById("btnRequestOtp");
    if (!emailInput) return;

    const email = emailInput.value.trim().toLowerCase();
    if (!email) {
        alert("Por favor ingrese su correo electrónico corporativo o registrado.");
        return;
    }

    if (btnSend) {
        btnSend.disabled = true;
        btnSend.innerText = "Verificando usuario y enviando token...";
    }

    try {
        const res = await fetch(WEBHOOK_APPS_SCRIPT, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify({
                accion: "SOLICITAR_TOKEN_OTP",
                email: email
            })
        });
        const data = await res.json();

        if (data.status === "success") {
            pendingOtpEmail = email;
            document.getElementById("requestOtpForm").style.display = "none";
            document.getElementById("verifyOtpForm").style.display = "flex";
            const otpLabel = document.getElementById("otpTargetEmailLabel");
            if (otpLabel) otpLabel.innerText = email;
            const otpInput = document.getElementById("otpCodeInput");
            if (otpInput) {
                otpInput.value = "";
                otpInput.focus();
            }
        } else {
            alert("⛔ " + (data.message || "Correo no autorizado en el CDE."));
        }
    } catch (err) {
        alert("Error de conexión con el servidor de autenticación: " + err.message);
    } finally {
        if (btnSend) {
            btnSend.disabled = false;
            btnSend.innerText = "📩 Enviar Token de Acceso (6 dígitos)";
        }
    }
}

async function handleValidarTokenOTP(e) {
    if (e) e.preventDefault();
    if (isValidatingOtp) return;

    const otpInput = document.getElementById("otpCodeInput");
    const btnVerify = document.getElementById("btnVerifyOtp");
    if (!otpInput || !pendingOtpEmail) return;

    const token = otpInput.value.trim();
    if (!/^\d{6}$/.test(token)) {
        alert("⚠️ Por favor ingrese el código numérico de 6 dígitos enviado a su correo.");
        otpInput.focus();
        return;
    }

    isValidatingOtp = true;
    otpInput.disabled = true;
    if (btnVerify) {
        btnVerify.disabled = true;
        btnVerify.innerText = "Validando token...";
    }

    try {
        const res = await fetch(WEBHOOK_APPS_SCRIPT, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify({
                accion: "VALIDAR_TOKEN_OTP",
                email: pendingOtpEmail,
                token: token
            })
        });
        const data = await res.json();

        if (data.status === "success" && data.user) {
            sessionStorage.setItem("cde_innovarqz_user", JSON.stringify(data.user));
            iniciarSesionEnInterfaz(data.user);
        } else {
            alert("⛔ " + (data.message || "Token inválido o expirado."));
            otpInput.value = "";
            otpInput.disabled = false;
            otpInput.focus();
        }
    } catch (err) {
        alert("Error al verificar token: " + err.message);
        otpInput.disabled = false;
    } finally {
        isValidatingOtp = false;
        otpInput.disabled = false;
        if (btnVerify) {
            btnVerify.disabled = false;
            btnVerify.innerText = "🔓 Verificar e Ingresar";
        }
    }
}

function volverASolicitarCorreo() {
    pendingOtpEmail = null;
    isValidatingOtp = false;
    const otpInput = document.getElementById("otpCodeInput");
    if (otpInput) {
        otpInput.value = "";
        otpInput.disabled = false;
    }
    document.getElementById("verifyOtpForm").style.display = "none";
    document.getElementById("requestOtpForm").style.display = "flex";
    document.getElementById("emailInput")?.focus();
}

function iniciarSesionEnInterfaz(user) {
    currentUser = user;
    window.currentUser = user;

    const userInfo = document.getElementById("userInfo");
    if (userInfo) {
        userInfo.innerHTML = `
            <strong>${user.nombre_completo}</strong><br>
            <small style="color: var(--accent-copper);">${user.cargo || 'Usuario CDE'}</small>
        `;
    }

    const btnLogout = document.getElementById("btnLogoutSession");
    if (btnLogout) btnLogout.style.display = "inline-flex";

    document.getElementById("loginView").style.display = "none";
    document.getElementById("dashboardView").style.display = "block";

    const esAdmin = user.cargo && (
        user.cargo.includes("BIM Manager") ||
        user.cargo.includes("Director General") ||
        user.cargo.includes("SUPER_ADMIN")
    );

    const btnNewProject = document.getElementById("btnNewProject");
    if (btnNewProject) btnNewProject.style.display = esAdmin ? "block" : "none";

    const btnProjectTeam = document.getElementById("btnProjectTeam");
    if (btnProjectTeam) btnProjectTeam.style.display = "none";

    const btnUpload = document.getElementById("btnUploadFile");
    if (btnUpload) btnUpload.style.display = (currentUser.cargo !== "CLIENTE") ? "block" : "none";

    const btnExportBitacora = document.getElementById("btnExportBitacoraPdf");
    if (btnExportBitacora) btnExportBitacora.style.display = esAdmin ? "inline-flex" : "none";

    loadProjects();
}

function cerrarSesionCDE() {
    if (!confirm("¿Confirma cerrar su sesión actual en el CDE?")) return;
    sessionStorage.removeItem("cde_innovarqz_user");
    currentUser = null;
    window.currentUser = null;
    userPermissions = null;
    activeProjectId = null;
    activeProjectCode = null;
    pendingOtpEmail = null;
    selectedFilesForBatch.clear();
    stagedUploadList.length = 0;

    const btnLogout = document.getElementById("btnLogoutSession");
    if (btnLogout) btnLogout.style.display = "none";

    const userInfo = document.getElementById("userInfo");
    if (userInfo) userInfo.innerText = "Sesión cerrada";

    document.getElementById("dashboardView").style.display = "none";
    document.getElementById("loginView").style.display = "block";
    volverASolicitarCorreo();
}

// ==============================================================================
// CONTROLADOR DE RÚBRICA MANUSCRITA TÁCTIL / MOUSE
// ==============================================================================
function setupSignaturePad() {
    signaturePadCanvas = document.getElementById("clientSignatureCanvas");
    if (!signaturePadCanvas) return;

    signaturePadCtx = signaturePadCanvas.getContext("2d");
    signaturePadCtx.lineWidth = 2.4;
    signaturePadCtx.lineCap = "round";
    signaturePadCtx.lineJoin = "round";
    signaturePadCtx.strokeStyle = "#0f172a";

    const obtenerCoordenadas = (e) => {
        const rect = signaturePadCanvas.getBoundingClientRect();
        const clientX = e.clientX !== undefined ? e.clientX : (e.touches && e.touches[0] ? e.touches[0].clientX : 0);
        const clientY = e.clientY !== undefined ? e.clientY : (e.touches && e.touches[0] ? e.touches[0].clientY : 0);
        const factorX = signaturePadCanvas.width / rect.width;
        const factorY = signaturePadCanvas.height / rect.height;
        return {
            x: (clientX - rect.left) * factorX,
            y: (clientY - rect.top) * factorY
        };
    };

    const iniciarTrazo = (e) => {
        if (e.cancelable && e.type.startsWith("touch")) e.preventDefault();
        isDrawingSignature = true;
        const pos = obtenerCoordenadas(e);
        signaturePadCtx.beginPath();
        signaturePadCtx.moveTo(pos.x, pos.y);
    };

    const moverTrazo = (e) => {
        if (!isDrawingSignature) return;
        if (e.cancelable && e.type.startsWith("touch")) e.preventDefault();
        const pos = obtenerCoordenadas(e);
        signaturePadCtx.lineTo(pos.x, pos.y);
        signaturePadCtx.stroke();
        hasDrawnSignature = true;
    };

    const finalizarTrazo = () => {
        isDrawingSignature = false;
    };

    signaturePadCanvas.onpointerdown = iniciarTrazo;
    signaturePadCanvas.onpointermove = moverTrazo;
    window.onpointerup = finalizarTrazo;

    signaturePadCanvas.ontouchstart = iniciarTrazo;
    signaturePadCanvas.ontouchmove = moverTrazo;
    window.ontouchend = finalizarTrazo;
}

function limpiarLienzoFirma() {
    if (!signaturePadCanvas || !signaturePadCtx) {
        signaturePadCanvas = document.getElementById("clientSignatureCanvas");
        if (signaturePadCanvas) signaturePadCtx = signaturePadCanvas.getContext("2d");
    }
    if (signaturePadCanvas && signaturePadCtx) {
        signaturePadCtx.clearRect(0, 0, signaturePadCanvas.width, signaturePadCanvas.height);
        hasDrawnSignature = false;
    }
}

function abrirModalFirmaCliente() {
    const asunto = document.getElementById("clientSubject")?.value.trim() || "";
    if (!asunto) {
        alert("⚠️ Por favor ingrese un asunto o resumen de la revisión antes de proceder a la firma.");
        document.getElementById("clientSubject")?.focus();
        return;
    }

    const inputSigner = document.getElementById("clientSignerName");
    if (inputSigner && !inputSigner.value && currentUser) {
        inputSigner.value = currentUser.nombre_completo || "";
    }

    registrarAperturaModalEnHistorial("clientSignatureModal");
    const modal = document.getElementById("clientSignatureModal");
    if (modal) {
        modal.style.display = "flex";
        modal.classList.remove("modal-hidden");
        modal.classList.add("modal-overlay");
    }

    setTimeout(() => {
        setupSignaturePad();
    }, 50);
}

function closeClientSignatureModal(triggerHistory = true) {
    const modal = document.getElementById("clientSignatureModal");
    if (modal) {
        modal.style.display = "none";
        modal.classList.remove("modal-overlay");
        modal.classList.add("modal-hidden");
    }
    if (triggerHistory && window.history.state && window.history.state.modalOpen) {
        window.history.back();
    }
}

async function procesarSolicitudAjustesCliente() {
    const asunto = document.getElementById("clientSubject")?.value.trim() || "";
    const observaciones = document.getElementById("clientComments")?.value.trim() || "";

    if (!asunto) {
        alert("⚠️ Por favor ingrese el asunto de la solicitud de ajustes.");
        document.getElementById("clientSubject")?.focus();
        return;
    }
    if (!observaciones) {
        alert("⚠️ Por favor ingrese sus observaciones técnicas detalladas para que el modelador realice las correcciones.");
        document.getElementById("clientComments")?.focus();
        return;
    }

    if (!confirm("¿Confirma enviar esta solicitud de ajustes técnicos al hilo de interacción del proyecto?")) return;

    mostrarProgresoCircular(45, "Registrando solicitud de ajustes en bitácora...");

    const payloadRechazo = {
        accion: "APROBACION_CLIENTE",
        proyecto_id: activeProjectId,
        codigo_proyecto: activeProjectCode,
        usuario_nombre: currentUser.nombre_completo,
        usuario_email: currentUser.email,
        estado_aprobacion: "RECHAZADO",
        asunto: asunto,
        observaciones: observaciones
    };

    try {
        const res = await fetch(WEBHOOK_APPS_SCRIPT, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify(payloadRechazo)
        });
        const data = await res.json();
        mostrarProgresoCircular(100, "Solicitud notificada");
        setTimeout(ocultarProgresoCircular, 250);

        if (data.status === "success") {
            alert("🚨 Solicitud de ajustes notificada formalmente en la bitácora y en el hilo técnico.");
            document.getElementById("clientComments").value = "";
            evaluarNotasTecnicasActivas();
            cargarTimelineActividad();
        } else {
            alert("⚠️ " + data.message);
        }
    } catch (err) {
        ocultarProgresoCircular();
        alert("Error de comunicación: " + err.message);
    }
}

async function ejecutarFirmaYAprobacionActa(e) {
    if (e) e.preventDefault();

    const btnSubmit = document.getElementById("btnConfirmarFirmaActa");
    if (btnSubmit && btnSubmit.disabled) return;

    const asunto = document.getElementById("clientSubject")?.value.trim() || "";
    const observaciones = document.getElementById("clientComments")?.value.trim() || "";

    const signerName = document.getElementById("clientSignerName")?.value.trim() || "";
    const signerRole = document.getElementById("clientSignerRole")?.value.trim() || "";
    const docType = document.getElementById("clientDocType")?.value || "C.C.";
    const docNumber = document.getElementById("clientDocNumber")?.value.trim() || "";

    if (!signerName || signerName.length < 3) {
        alert("⚠️ Por favor ingrese el nombre completo del firmante.");
        return;
    }
    if (!signerRole || signerRole.length < 3) {
        alert("⚠️ Por favor especifique el cargo o calidad en que actúa el firmante.");
        return;
    }
    if (!docNumber || docNumber.length < 4) {
        alert("⚠️ Por favor ingrese un número de documento de identificación válido.");
        return;
    }
    if (!hasDrawnSignature || !signaturePadCanvas) {
        alert("⚠️ Por favor trace su firma / rúbrica manuscrita en el recuadro antes de autorizar.");
        return;
    }

    const confirmMsg = `¿Confirma formalizar el Acta de Recibo a Satisfacción con su firma digital?\n\nFirmante: ${signerName}\nDocumento: ${docType} ${docNumber}\nCalidad: ${signerRole}`;
    if (!confirm(confirmMsg)) return;

    if (btnSubmit) {
        btnSubmit.disabled = true;
        btnSubmit.innerText = "1/2 Custodiando Bitácora en Drive...";
    }

    const signaturePngDataUrl = signaturePadCanvas.toDataURL("image/png");
    const nombreActaISO = `${activeProjectCode || 'PRY'}_INNO_ZZ_ACT_CLI_A1.pdf`;
    const nombreBitacoraISO = `${activeProjectCode || 'PRY'}_INNO_ZZ_INF_LOG_A1.pdf`;
    const nombreCsvISO = `${activeProjectCode || 'PRY'}_INNO_ZZ_INF_LOG_A1.csv`;

    const datosClienteFirmante = {
        nombre: signerName,
        cargo: signerRole,
        tipoDoc: docType,
        numDoc: docNumber,
        asunto: asunto,
        observaciones: observaciones,
        signaturePng: signaturePngDataUrl,
        nombreActaISO: nombreActaISO
    };

    try {
        mostrarProgresoCircular(20, "1/2 Compilando Bitácora Completa ISO 19650...");
        const bitacoraPack = await compilarCertificadoBitacoraCompleta({
            proyectoId: activeProjectId,
            codigoProyecto: activeProjectCode,
            nombreCertificadoISO: nombreBitacoraISO,
            datosValidacion: datosClienteFirmante
        });

        mostrarProgresoCircular(48, "1/2 Resguardando Certificado de Bitácora y CSV en Drive...");
        const resBit = await fetch(WEBHOOK_APPS_SCRIPT, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify({
                accion: "CUSTODIAR_BITACORA_PDF",
                proyecto_id: activeProjectId,
                codigo_proyecto: activeProjectCode,
                usuario_nombre: signerName,
                nombre_certificado: nombreBitacoraISO,
                pdf_bitacora_base64: bitacoraPack.pdfBase64,
                nombre_csv: nombreCsvISO,
                csv_base64: bitacoraPack.csvBase64,
                es_cierre_acta: true
            })
        });
        const dataBit = await resBit.json();
        if (dataBit.status !== "success") {
            throw new Error(dataBit.message || "No se pudo custodiar el Certificado de Bitácora en Drive.");
        }

        const urlCertificadoBitacora = dataBit.url_certificado || "";

        if (btnSubmit) btnSubmit.innerText = "2/2 Estampando Acta y Sello QR...";
        mostrarProgresoCircular(75, "2/2 Estampando Rúbrica y Código QR en Acta Formal...");

        const pdfBase64 = await generarPDFActaRecibo(datosClienteFirmante, nombreActaISO, urlCertificadoBitacora);

        mostrarProgresoCircular(90, "2/2 Custodiando Acta Oficial en 03_PUBLISHED...");
        const payloadAprobado = {
            accion: "APROBACION_CLIENTE",
            proyecto_id: activeProjectId,
            codigo_proyecto: activeProjectCode,
            usuario_nombre: currentUser.nombre_completo,
            usuario_email: currentUser.email,
            firmante_nombre: signerName,
            firmante_doc: `${docType} ${docNumber}`,
            firmante_cargo: signerRole,
            estado_aprobacion: "APROBADO",
            asunto: asunto,
            observaciones: observaciones,
            pdf_acta_base64: pdfBase64,
            nombre_acta: nombreActaISO,
            url_certificado_bitacora: urlCertificadoBitacora
        };

        const res = await fetch(WEBHOOK_APPS_SCRIPT, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify(payloadAprobado)
        });
        const data = await res.json();

        mostrarProgresoCircular(100, "¡Cierre contractual completado!");
        setTimeout(ocultarProgresoCircular, 300);

        if (data.status === "success") {
            alert(`✅ ¡Acta formal "${nombreActaISO}" y Certificado de Bitácora "${nombreBitacoraISO}" custodiados exitosamente en 03_PUBLISHED!`);
            closeClientSignatureModal();
            limpiarLienzoFirma();
            loadFiles();
            cargarTimelineActividad();
            evaluarNotasTecnicasActivas();
        } else {
            alert("⚠️ " + data.message);
        }
    } catch (err) {
        ocultarProgresoCircular();
        alert("Error al formalizar acta: " + err.message);
    } finally {
        if (btnSubmit) {
            btnSubmit.disabled = false;
            btnSubmit.innerText = "✅ Estampar Firma y Generar Acta Formal";
        }
    }
}

async function exportarBitacoraManualPDF() {
    if (!activeProjectId || !activeProjectCode) {
        alert("⚠️ Seleccione primero un proyecto activo.");
        return;
    }

    const nombreBitacoraISO = `${activeProjectCode}_INNO_ZZ_INF_LOG_A1.pdf`;
    const nombreCsvISO = `${activeProjectCode}_INNO_ZZ_INF_LOG_A1.csv`;

    try {
        mostrarProgresoCircular(25, "Recopilando historial completo de bitácora...");
        const bitacoraPack = await compilarCertificadoBitacoraCompleta({
            proyectoId: activeProjectId,
            codigoProyecto: activeProjectCode,
            nombreCertificadoISO: nombreBitacoraISO,
            datosValidacion: null
        });

        mostrarProgresoCircular(65, "Resguardando PDF y respaldo CSV en Google Drive...");
        const res = await fetch(WEBHOOK_APPS_SCRIPT, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify({
                accion: "CUSTODIAR_BITACORA_PDF",
                proyecto_id: activeProjectId,
                codigo_proyecto: activeProjectCode,
                usuario_nombre: currentUser.nombre_completo,
                nombre_certificado: nombreBitacoraISO,
                pdf_bitacora_base64: bitacoraPack.pdfBase64,
                nombre_csv: nombreCsvISO,
                csv_base64: bitacoraPack.csvBase64,
                es_cierre_acta: false
            })
        });
        const data = await res.json();

        mostrarProgresoCircular(95, "Preparando descarga local...");
        const bytesPdf = UtilitiesBase64ToUint8(bitacoraPack.pdfBase64);
        const blobPdf = new Blob([bytesPdf], { type: "application/pdf" });
        const urlBlob = URL.createObjectURL(blobPdf);
        const a = document.createElement("a");
        a.href = urlBlob;
        a.download = nombreBitacoraISO;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(urlBlob);

        mostrarProgresoCircular(100, "Bitácora exportada y custodiada");
        setTimeout(ocultarProgresoCircular, 250);

        if (data.status === "success") {
            alert(`✅ Bitácora exportada (${bitacoraPack.totalEventos} eventos) y custodiada en 03_PUBLISHED / 03_Actas_y_Memorias.`);
            loadFiles();
            cargarTimelineActividad();
        } else {
            alert("⚠️ Se descargó el PDF localmente, pero Drive reportó: " + data.message);
        }
    } catch (err) {
        ocultarProgresoCircular();
        alert("Error al exportar bitácora: " + err.message);
    }
}

async function abrirModalHistorialCompleto() {
    if (!activeProjectId) return;
    registrarAperturaModalEnHistorial("fullBitacoraModal");

    const modal = document.getElementById("fullBitacoraModal");
    const container = document.getElementById("fullBitacoraListContainer");
    const title = document.getElementById("fullBitacoraModalTitle");
    if (!modal || !container) return;

    if (title) title.innerText = `🕒 Historial Completo de Auditoría — ${activeProjectCode || 'Proyecto'}`;
    container.innerHTML = "<small style='color:#94a3b8;'>Cargando historial completo desde Supabase...</small>";

    modal.style.display = "flex";
    modal.classList.remove("modal-hidden");
    modal.classList.add("modal-overlay");

    const { data: logs, error } = await supabaseClient
        .from("audit_logs")
        .select("*")
        .eq("proyecto_id", activeProjectId)
        .order("id", { ascending: false });

    if (error || !logs || logs.length === 0) {
        container.innerHTML = "<small style='color:#94a3b8;'>No hay eventos registrados en este proyecto.</small>";
        return;
    }

    logs.sort((a, b) => {
        const timeA = new Date(a.version).getTime() || 0;
        const timeB = new Date(b.version).getTime() || 0;
        if (timeB !== timeA) return timeB - timeA;
        return (b.id || 0) - (a.id || 0);
    });

    let html = `<div style="margin-bottom:8px; font-size:0.76rem; color:#38bdf8;">Total de registros auditados: <strong>${logs.length}</strong></div>`;
    html += `<table style="width:100%; border-collapse:collapse; font-size:0.75rem;">
        <thead>
            <tr style="background:#0f172a; color:#94a3b8; text-align:left;">
                <th style="padding:6px;">Fecha / Hora</th>
                <th style="padding:6px;">Contenedor</th>
                <th style="padding:6px;">Evento / Entregable</th>
                <th style="padding:6px;">Detalle / Enlace</th>
            </tr>
        </thead>
        <tbody>`;

    logs.forEach(l => {
        const det = l.drive_file_url || "";
        const detHtml = det.startsWith("http")
            ? `<a href="${det}" target="_blank" style="color:#38bdf8; text-decoration:none;">🔗 Abrir Drive</a>`
            : det;
        html += `<tr style="border-bottom:1px solid #334155;">
            <td style="padding:6px; color:#cbd5e1; white-space:nowrap;">${l.version || ''}</td>
            <td style="padding:6px;"><span class="badge">${l.estado_destino || 'N/A'}</span></td>
            <td style="padding:6px; font-weight:bold; color:#f8fafc;">${l.archivo_nombre}</td>
            <td style="padding:6px; color:#94a3b8; white-space:normal; word-break:break-word;">${detHtml}</td>
        </tr>`;
    });

    html += `</tbody></table>`;
    container.innerHTML = html;
}

function closeFullBitacoraModal(triggerHistory = true) {
    const modal = document.getElementById("fullBitacoraModal");
    if (modal) {
        modal.style.display = "none";
        modal.classList.remove("modal-overlay");
        modal.classList.add("modal-hidden");
    }
    if (triggerHistory && window.history.state && window.history.state.modalOpen) {
        window.history.back();
    }
}

async function calcularHashSHA256Local(cadena) {
    if (window.crypto && window.crypto.subtle) {
        const encoder = new TextEncoder();
        const data = encoder.encode(cadena);
        const hashBuf = await crypto.subtle.digest("SHA-256", data);
        const hashArray = Array.from(new Uint8Array(hashBuf));
        return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
    }
    let hash = 0;
    for (let i = 0; i < cadena.length; i++) {
        hash = (Math.imul(31, hash) + cadena.charCodeAt(i)) | 0;
    }
    return Math.abs(hash).toString(16).padStart(16, '0');
}

function registrarAperturaModalEnHistorial(modalId) {
    modalActivoId = modalId;
    history.pushState({ modalOpen: true, modalId: modalId }, "");
}

function cerrarCualquierModalAbierto(triggerHistoryBack = true) {
    let seCerro = false;

    const bModal = document.getElementById("fullBitacoraModal");
    if (bModal && (bModal.style.display === "flex" || bModal.classList.contains("modal-overlay"))) {
        closeFullBitacoraModal(false);
        seCerro = true;
    }

    const sModal = document.getElementById("clientSignatureModal");
    if (sModal && (sModal.style.display === "flex" || sModal.classList.contains("modal-overlay"))) {
        closeClientSignatureModal(false);
        seCerro = true;
    }

    const cModal = document.getElementById("capturaConsolidadaModal");
    if (cModal && (cModal.style.display === "flex" || cModal.classList.contains("modal-overlay"))) {
        if (typeof cerrarModalCapturasConsolidadas === "function") cerrarModalCapturasConsolidadas();
        seCerro = true;
    }

    const vModal = document.getElementById("viewerModal");
    if (vModal && (vModal.style.display === "flex" || vModal.classList.contains("modal-overlay"))) {
        if (typeof closeViewerModal === "function") closeViewerModal(false);
        seCerro = true;
    }

    const uModal = document.getElementById("uploadModal");
    if (uModal && (uModal.style.display === "flex" || uModal.classList.contains("modal-overlay"))) {
        closeUploadModal(false);
        seCerro = true;
    }

    const rModal = document.getElementById("revisorInstructionModal");
    if (rModal && (rModal.style.display === "flex" || rModal.classList.contains("modal-overlay"))) {
        closeRevisorInstructionModal(false);
        seCerro = true;
    }

    const editBepM = document.getElementById("editBepTidpModal");
    if (editBepM && (editBepM.style.display === "flex" || editBepM.classList.contains("modal-overlay"))) {
        if (window.TidpKpiEngine) window.TidpKpiEngine.cerrarModalEditarBepTidp(false);
        seCerro = true;
    }

    const ocCreateM = document.getElementById("changeOrderCreateModal");
    if (ocCreateM && (ocCreateM.style.display === "flex" || ocCreateM.classList.contains("modal-overlay"))) {
        if (window.TidpKpiEngine) window.TidpKpiEngine.cerrarModalNuevaOrdenCambio(false);
        seCerro = true;
    }

    const ocSignM = document.getElementById("changeOrderSignModal");
    if (ocSignM && (ocSignM.style.display === "flex" || ocSignM.classList.contains("modal-overlay"))) {
        if (window.TidpKpiEngine) window.TidpKpiEngine.cerrarModalFirmaOrdenCambio(false);
        seCerro = true;
    }

    const ptModal = document.getElementById("projectTeamModal");
    if (ptModal && (ptModal.style.display === "flex" || ptModal.classList.contains("modal-overlay"))) {
        closeProjectTeamModal(false);
        seCerro = true;
    }

    const pModal = document.getElementById("projectModal");
    if (pModal && (pModal.style.display === "flex" || pModal.classList.contains("modal-overlay"))) {
        closeProjectModal(false);
        seCerro = true;
    }

    modalActivoId = null;

    if (seCerro && triggerHistoryBack && window.history.state && window.history.state.modalOpen) {
        window.history.back();
    }
}

function validarAccesoPestana(tabName) {
    if (!userPermissions) return false;
    if (tabName === "01_WIP") return !!userPermissions.permiso_wip;
    if (tabName === "02_SHARED") return !!userPermissions.permiso_shared;
    if (tabName === "03_PUBLISHED") return !!userPermissions.permiso_published;
    if (tabName === "04_ARCHIVED") return !!userPermissions.permiso_wip;
    if (tabName === "TIDP_KPI") return true;
    return false;
}

function renderizarBarraSubcarpetas() {
    const container = document.getElementById("subcarpetas-bar");
    if (!container) return;

    const subcarpetas = SUBCARPETAS_MAP[activeTab] || [];
    if (subcarpetas.length === 0) {
        container.style.display = "none";
        return;
    }

    container.style.display = "flex";
    container.innerHTML = `<span style="font-size:0.75rem; color:#94a3b8; font-weight:bold; margin-right:4px;">📂 Subcarpeta:</span>`;

    subcarpetas.forEach(sub => {
        const esActiva = activeSubfolder === sub;
        const nombreLimpio = sub === "TODAS" ? "Ver Todas" : sub.replace(/_/g, " ");
        container.innerHTML += `
            <button 
                type="button"
                onclick="filtrarPorSubcarpeta('${sub}')" 
                style="font-size: 0.72rem; padding: 4px 10px; border-radius: 6px; border: 1px solid #475569; transition: all 0.2s; cursor: pointer; ${esActiva ? 'background: var(--accent-copper, #d97706); color: #fff; font-weight: bold; border-color: #d97706;' : 'background: #0f172a; color: #cbd5e1;'}"
            >
                ${nombreLimpio}
            </button>
        `;
    });
}

function filtrarPorSubcarpeta(sub) {
    activeSubfolder = sub;
    selectedFilesForBatch.clear();
    actualizarBarraAccionesPorLote();
    renderizarBarraSubcarpetas();
    loadFiles();
}

function filtrarTablaEntregablesLocal() {
    const input = document.getElementById("filesSearchInput");
    const tbody = document.getElementById("filesTableBody");
    if (!input || !tbody) return;

    const termino = input.value.trim().toLowerCase();
    const filas = tbody.querySelectorAll("tr");
    filas.forEach(tr => {
        if (tr.children.length < 2) return;
        const textoFila = tr.innerText.toLowerCase();
        tr.style.display = textoFila.includes(termino) ? "" : "none";
    });
}

// ==============================================================================
// GESTIÓN PARAMÉTRICA ASISTIDA (ISO 19650)
// ==============================================================================
function vincularEventosNomenclaturaAsistida() {
    const camposReactivos = [
        "isoOriginadorSelect", "isoOriginadorOtherInput", 
        "isoZonaSelect", "isoZonaOtherInput", "isoTipoSelect", "isoDisciplinaSelect", 
        "uploadTargetTab", "isoEstadoSelect", "isoConsecutivoSelect", 
        "isoDriveExtSelect"
    ];

    camposReactivos.forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.addEventListener("change", recalcularPrevisualizacionNomenclatura);
            el.addEventListener("input", recalcularPrevisualizacionNomenclatura);
        }
    });

    const fileInput = document.getElementById("fileLocalInput");
    if (fileInput) fileInput.addEventListener("change", recalcularPrevisualizacionNomenclatura);

    const origSelect = document.getElementById("isoOriginadorSelect");
    if (origSelect) {
        origSelect.addEventListener("change", (e) => {
            const other = document.getElementById("isoOriginadorOtherInput");
            if (other) {
                other.style.display = (e.target.value === "OTRO") ? "block" : "none";
                other.required = (e.target.value === "OTRO");
                if (e.target.value !== "OTRO") other.value = "";
            }
        });
    }

    const zonaSelect = document.getElementById("isoZonaSelect");
    if (zonaSelect) {
        zonaSelect.addEventListener("change", (e) => {
            const other = document.getElementById("isoZonaOtherInput");
            if (other) {
                other.style.display = (e.target.value === "OTRO") ? "block" : "none";
                other.required = (e.target.value === "OTRO");
                if (e.target.value !== "OTRO") other.value = "";
            }
        });
    }

    const tipoSelect = document.getElementById("isoTipoSelect");
    if (tipoSelect) {
        tipoSelect.addEventListener("change", actualizarOpcionesExtensionDrive);
    }

    const tabSelect = document.getElementById("uploadTargetTab");
    if (tabSelect) {
        tabSelect.addEventListener("change", actualizarOpcionesEstadoISO);
    }
}

function actualizarOpcionesEstadoISO() {
    const tabSelect = document.getElementById("uploadTargetTab");
    const estadoSelect = document.getElementById("isoEstadoSelect");
    if (!tabSelect || !estadoSelect) return;

    const targetTab = tabSelect.value;
    estadoSelect.innerHTML = "";

    if (targetTab === "01_WIP") {
        estadoSelect.innerHTML = `
            <option value="S0" selected>S0 (Borrador Interno de Trabajo)</option>
            <option value="P0.01">P0.01 (Borrador Preliminar)</option>
        `;
    } else if (targetTab === "02_SHARED") {
        estadoSelect.innerHTML = `
            <option value="S1" selected>S1 (Apto para Coordinación)</option>
            <option value="S2">S2 (Apto para Información)</option>
            <option value="S3">S3 (Apto para Revisión y Comentarios)</option>
            <option value="S4">S4 (Apto para Aprobación Técnica)</option>
        `;
    } else if (targetTab === "03_PUBLISHED") {
        estadoSelect.innerHTML = `
            <option value="A1" selected>A1 (Aprobado sin Comentarios)</option>
            <option value="A2">A2 (Aprobado con Observaciones Menores)</option>
            <option value="CR">CR (Contractual de Construcción)</option>
            <option value="ACT">ACT (Acta Formal / Administrativo)</option>
            <option value="AP">AP (Aprobación Definitiva)</option>
        `;
    }

    recalcularPrevisualizacionNomenclatura();
}

function actualizarOpcionesExtensionDrive() {
    const tipoSelect = document.getElementById("isoTipoSelect");
    const extDriveSelect = document.getElementById("isoDriveExtSelect");
    if (!tipoSelect || !extDriveSelect) return;

    const tipo = tipoSelect.value;
    const extensiones = REGLAS_TIPO_EXTENSION[tipo] || ["pdf"];
    
    extDriveSelect.innerHTML = "";
    extensiones.forEach((ext, idx) => {
        extDriveSelect.innerHTML += `<option value="${ext}" ${idx === 0 ? 'selected' : ''}>.${ext}</option>`;
    });

    recalcularPrevisualizacionNomenclatura();
}

function recalcularPrevisualizacionNomenclatura() {
    const previewSpan = document.getElementById("isoLivePreviewText");
    const folderHintSpan = document.getElementById("hintFolderName");
    const alertBox = document.getElementById("isoValidationWarning");
    if (!previewSpan || !folderHintSpan) return;

    const proy = activeProjectCode || "PRY";

    let orig = "INNO";
    const origSelect = document.getElementById("isoOriginadorSelect");
    if (origSelect) {
        if (origSelect.value === "OTRO") {
            const otherVal = document.getElementById("isoOriginadorOtherInput")?.value.trim().toUpperCase() || "";
            orig = otherVal ? otherVal.replace(/\s+/g, '_') : "ORIG";
        } else {
            orig = origSelect.value;
        }
    }

    let zona = "ZZ";
    const zonaSelect = document.getElementById("isoZonaSelect");
    if (zonaSelect) {
        if (zonaSelect.value === "OTRO") {
            const otherZona = document.getElementById("isoZonaOtherInput")?.value.trim().toUpperCase() || "";
            zona = otherZona ? otherZona.replace(/\s+/g, '') : "NIVEL";
        } else {
            zona = zonaSelect.value;
        }
    }

    const tipo = document.getElementById("isoTipoSelect")?.value || "PL";
    const disc = document.getElementById("isoDisciplinaSelect")?.value || "ARQ";
    const targetTab = document.getElementById("uploadTargetTab")?.value || activeTab;
    const estado = document.getElementById("isoEstadoSelect")?.value || "S0";
    const consecutivo = document.getElementById("isoConsecutivoSelect")?.value || "";

    const method = document.getElementById("uploadMethodSelect")?.value || "DIRECT";
    let extension = "pdf";
    let errorTecnico = "";

    if (method === "LINK") {
        extension = document.getElementById("isoDriveExtSelect")?.value || "pdf";
    } else {
        const fileInput = document.getElementById("fileLocalInput");
        if (fileInput && fileInput.files && fileInput.files.length > 0) {
            const fObj = fileInput.files[0];
            extension = fObj.name.split('.').pop().toLowerCase();
            const permitidas = REGLAS_TIPO_EXTENSION[tipo] || [];
            if (!permitidas.includes(extension)) {
                errorTecnico = `⚠️ <strong>Conflicto Técnico:</strong> El tipo seleccionado es [${tipo}] pero el archivo local cargado es (.${extension}). Extensión no compatible con la norma.`;
            } else if (fObj.size > 15 * 1024 * 1024) {
                const mb = (fObj.size / (1024 * 1024)).toFixed(1);
                errorTecnico = `⚠️ <strong>Límite de Tamaño (${mb} MB):</strong> La carga directa soporta hasta 15 MB. Súbalo a su Google Drive y use el método <em>Enlace Google Drive (&gt; 15 MB)</em>.`;
            }
        } else {
            const permitidas = REGLAS_TIPO_EXTENSION[tipo] || ["pdf"];
            extension = permitidas[0];
        }
    }

    const campoEstadoCompleto = consecutivo ? `${estado}${consecutivo}` : estado;
    const nombreCompleto = `${proy}_${orig}_${zona}_${tipo}_${disc}_${campoEstadoCompleto}.${extension}`;

    previewSpan.innerText = nombreCompleto;

    let subDetectada = "Principal";
    const esInstalacion = ["MEP", "HID", "SAN", "ELE", "MEC", "PCI", "GAS", "VAC"].includes(disc);

    if (targetTab === "01_WIP") {
        if (disc === "ARQ" || disc === "DIS") subDetectada = "01_WIP / ARQ_Arquitectura";
        else if (disc === "EST") subDetectada = "01_WIP / EST_Estructura";
        else if (esInstalacion) subDetectada = "01_WIP / MEP_Instalaciones";
        else subDetectada = "01_WIP / ARQ_Arquitectura";
    } else if (targetTab === "02_SHARED") {
        if (tipo === "M3") subDetectada = "02_SHARED / 01_Modelos_3D";
        else if (tipo === "PL" || tipo === "DR") subDetectada = "02_SHARED / 02_Planos_Coordinados";
        else subDetectada = "02_SHARED / 03_Informes_Interferencias";
    } else if (targetTab === "03_PUBLISHED") {
        if (tipo === "M3") subDetectada = "03_PUBLISHED / 01_Modelos_Aprobados";
        else if (tipo === "PL" || tipo === "DR") subDetectada = "02_Planos_Contractuales";
        else subDetectada = "03_PUBLISHED / 03_Actas_y_Memorias";
    }

    folderHintSpan.innerText = subDetectada;

    if (alertBox) {
        if (errorTecnico) {
            alertBox.style.display = "block";
            alertBox.innerHTML = errorTecnico;
        } else {
            alertBox.style.display = "none";
        }
    }

    const btnAdd = document.getElementById("btnAddToQueue");
    if (btnAdd) {
        btnAdd.disabled = !!errorTecnico;
    }
}

// ==============================================================================
// GESTIÓN DE LA COLA DE ENTREGA POR LOTE (STAGING EN MODAL UNIFICADO)
// ==============================================================================
function handleAgregarAColaEntrega(e) {
    e.preventDefault();

    const method = document.getElementById("uploadMethodSelect").value;
    const tipo = document.getElementById("isoTipoSelect").value;
    const targetTab = document.getElementById("uploadTargetTab").value;
    const nombreIsoCompleto = document.getElementById("isoLivePreviewText").innerText.trim();

    let urlOrigen = null;
    let fileObj = null;

    if (method === "LINK") {
        urlOrigen = document.getElementById("driveUrlInput").value.trim();
        if (!urlOrigen) {
            alert("⚠️ Por favor ingrese el enlace público de Google Drive.");
            return;
        }
    } else {
        const fileInput = document.getElementById("fileLocalInput");
        if (!fileInput.files || fileInput.files.length === 0) {
            alert("⚠️ Por favor seleccione un archivo local.");
            return;
        }
        fileObj = fileInput.files[0];
        if (fileObj.size > 15 * 1024 * 1024) {
            alert("⚠️ El archivo supera los 15 MB permitidos para carga directa. Utilice 'Enlace Google Drive (> 15 MB)'.");
            return;
        }
        const extReal = fileObj.name.split('.').pop().toLowerCase();
        const permitidas = REGLAS_TIPO_EXTENSION[tipo] || [];
        if (!permitidas.includes(extReal)) {
            alert(`❌ CONFLICTO TÉCNICO:\n\nEl tipo declarado es [${tipo}], pero el archivo cargado es (.${extReal}). No es compatible con el estándar ISO 19650.`);
            return;
        }
    }

    const yaExisteEnCola = stagedUploadList.some(item => item.isoName === nombreIsoCompleto);
    if (yaExisteEnCola) {
        alert(`⚠️ El entregable "${nombreIsoCompleto}" ya se encuentra agregado en la cola actual.`);
        return;
    }

    const hintFolder = document.getElementById("hintFolderName").innerText;

    stagedUploadList.push({
        isoName: nombreIsoCompleto,
        targetTab: targetTab,
        method: method,
        urlOrigen: urlOrigen,
        fileObj: fileObj,
        hintFolder: hintFolder
    });

    if (document.getElementById("driveUrlInput")) document.getElementById("driveUrlInput").value = "";
    if (document.getElementById("fileLocalInput")) document.getElementById("fileLocalInput").value = "";

    renderizarTablaColaEntrega();
    recalcularPrevisualizacionNomenclatura();
}

function renderizarTablaColaEntrega() {
    const container = document.getElementById("queueTableContainer");
    const countBadge = document.getElementById("queueCountBadge");
    const btnSubmit = document.getElementById("btnSubmitBatchUpload");
    if (!container) return;

    if (countBadge) countBadge.innerText = stagedUploadList.length;

    if (stagedUploadList.length === 0) {
        container.innerHTML = `
            <div style="text-align: center; color: #64748b; font-size: 0.78rem; padding: 14px;">
                No hay entregables en la cola de subida. Configure arriba y presione "➕ Añadir a la Cola".
            </div>
        `;
        if (btnSubmit) {
            btnSubmit.disabled = true;
            btnSubmit.innerText = "🚀 Confirmar y Cargar Lote (0)";
        }
        return;
    }

    let html = `
        <table style="width:100%; border-collapse:collapse; font-size:0.75rem; color:#f8fafc;">
            <thead>
                <tr style="border-bottom: 1px solid #334155; text-align: left; color: #94a3b8;">
                    <th style="padding: 6px;">#</th>
                    <th style="padding: 6px;">Entregable ISO 19650</th>
                    <th style="padding: 6px;">Destino Drive</th>
                    <th style="padding: 6px;">Origen</th>
                    <th style="padding: 6px; text-align: center;">Acción</th>
                </tr>
            </thead>
            <tbody>
    `;

    stagedUploadList.forEach((it, idx) => {
        html += `
            <tr style="border-bottom: 1px solid rgba(51, 65, 85, 0.4); background: ${idx % 2 === 0 ? 'rgba(15,23,42,0.4)' : 'transparent'};">
                <td style="padding: 6px; color:#d97706; font-weight:bold;">${idx + 1}</td>
                <td style="padding: 6px; font-weight:bold; word-break:break-all;">${it.isoName}</td>
                <td style="padding: 6px; color:#10b981;">${it.hintFolder}</td>
                <td style="padding: 6px; color:#38bdf8;">${it.method === 'LINK' ? '🔗 Drive' : '💻 Local'}</td>
                <td style="padding: 6px; text-align: center;">
                    <button type="button" onclick="eliminarItemColaEntrega(${idx})" style="background:none; border:none; color:#ef4444; cursor:pointer; font-size:0.9rem;" title="Quitar de la cola">🗑️</button>
                </td>
            </tr>
        `;
    });

    html += `</tbody></table>`;
    container.innerHTML = html;

    if (btnSubmit) {
        btnSubmit.disabled = false;
        btnSubmit.innerText = `🚀 Confirmar y Cargar Lote (${stagedUploadList.length})`;
    }
}

function eliminarItemColaEntrega(index) {
    stagedUploadList.splice(index, 1);
    renderizarTablaColaEntrega();
}

async function ejecutarSubidaLoteConsolidada() {
    if (stagedUploadList.length === 0) return;

    const btnSubmit = document.getElementById("btnSubmitBatchUpload");
    if (btnSubmit) {
        btnSubmit.disabled = true;
        btnSubmit.innerText = "Preparando y codificando paquete...";
    }

    try {
        const itemsPayload = [];
        const total = stagedUploadList.length;

        for (let i = 0; i < total; i++) {
            const item = stagedUploadList[i];
            const pctPaso = Math.round(10 + ((i + 1) / total) * 45);
            mostrarProgresoCircular(pctPaso, `Codificando y verificando versiones (${i + 1}/${total}): ${item.isoName}`);
            if (btnSubmit) btnSubmit.innerText = `Codificando (${i + 1}/${total})...`;

            let fileBase64 = null;
            let mimeType = "application/octet-stream";

            if (item.method !== "LINK") {
                fileBase64 = await new Promise((resolve) => {
                    const reader = new FileReader();
                    reader.onload = () => resolve(reader.result.split(',')[1]);
                    reader.readAsDataURL(item.fileObj);
                });
                mimeType = item.fileObj.type || "application/octet-stream";
            }

            let idArchivoViejo = null;
            let nombreViejoArchivado = null;

            const extNueva = item.isoName.split('.').pop().toLowerCase();
            const baseSinExtNueva = item.isoName.substring(0, item.isoName.lastIndexOf('.'));
            const partesSinExt = baseSinExtNueva.split('_');

            if (partesSinExt.length >= 6) {
                const raizCincoCampos = partesSinExt.slice(0, 5).join('_');
                const estadoCompletoSexto = partesSinExt[5];
                const partesGuionSexto = estadoCompletoSexto.split('-');
                const sufijoNumerico = (partesGuionSexto.length > 1) ? `-${partesGuionSexto.slice(1).join('-')}` : "";

                const { data: candidatos } = await supabaseClient
                    .from("audit_logs")
                    .select("*")
                    .eq("proyecto_id", activeProjectId)
                    .eq("estado_destino", item.targetTab)
                    .eq("activo", true)
                    .ilike("archivo_nombre", `${raizCincoCampos}_%.${extNueva}`)
                    .order("id", { ascending: false });

                const registrosPrevios = (candidatos || []).filter(reg => {
                    const nom = reg.archivo_nombre || "";
                    if (nom.includes("_OLD_") || nom.includes("_RETIRED_") || nom.includes("_REP_")) return false;
                    const baseReg = nom.substring(0, nom.lastIndexOf('.'));
                    const pReg = baseReg.split('_');
                    if (pReg.length < 6) return false;
                    if (pReg.slice(0, 5).join('_').toUpperCase() !== raizCincoCampos.toUpperCase()) return false;
                    const gReg = pReg[5].split('-');
                    const sufReg = (gReg.length > 1) ? `-${gReg.slice(1).join('-')}` : "";
                    return sufReg.toUpperCase() === sufijoNumerico.toUpperCase();
                });

                if (registrosPrevios.length > 0) {
                    const prev = registrosPrevios[0];
                    const matchOld = (prev.drive_file_url || "").match(/[-\w]{25,}/);
                    if (matchOld) idArchivoViejo = matchOld[0];

                    const { count } = await supabaseClient
                        .from("audit_logs")
                        .select("*", { count: 'exact', head: true })
                        .eq("proyecto_id", activeProjectId)
                        .ilike("archivo_nombre", `${raizCincoCampos}%_OLD_%`);

                    let versionIndex = (count || 0) + 1;
                    const extOld = prev.archivo_nombre.split('.').pop();
                    const baseVieja = prev.archivo_nombre.substring(0, prev.archivo_nombre.lastIndexOf('.'));
                    nombreViejoArchivado = `${baseVieja}_OLD_v${versionIndex}.${extOld}`;

                    for (let rIdx = 0; rIdx < registrosPrevios.length; rIdx++) {
                        const regToArchive = registrosPrevios[rIdx];
                        const nombreArch = (rIdx === 0) ? nombreViejoArchivado : `${baseVieja}_OLD_v${versionIndex + rIdx}.${extOld}`;
                        await supabaseClient
                            .from("audit_logs")
                            .update({
                                archivo_nombre: nombreArch,
                                estado_origen: regToArchive.estado_destino || item.targetTab,
                                estado_destino: "04_ARCHIVED"
                            })
                            .eq("id", regToArchive.id);
                    }
                }
            }

            itemsPayload.push({
                nombre_iso: item.isoName,
                estado_destino: item.targetTab,
                tipo_carga: item.method === "LINK" ? "URL" : "DIRECTA",
                url_origen: item.urlOrigen,
                file_base64: fileBase64,
                mime_type: mimeType,
                id_archivo_viejo: idArchivoViejo,
                nombre_viejo_archivado: nombreViejoArchivado
            });
        }

        mostrarProgresoCircular(75, "Integrando paquete en Google Drive y enviando remisión...");
        if (btnSubmit) btnSubmit.innerText = "Integrando paquete en Drive...";

        const payloadLote = {
            accion: "IMPORTAR_LOTE",
            proyecto_id: activeProjectId,
            codigo_proyecto: activeProjectCode,
            usuario_nombre: currentUser.nombre_completo,
            items: itemsPayload
        };

        const res = await fetch(WEBHOOK_APPS_SCRIPT, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify(payloadLote)
        });
        const data = await res.json();

        mostrarProgresoCircular(100, "¡Paquete integrado exitosamente!");
        setTimeout(ocultarProgresoCircular, 280);

        if (data.status === "success") {
            alert(`✅ ¡Paquete de ${data.total_cargados} entregables integrado con éxito y notificación transaccional única enviada!`);
            stagedUploadList.length = 0;
            closeUploadModal();
            loadFiles();
            cargarTimelineActividad();
        } else {
            alert("⚠️ " + data.message);
        }
    } catch (err) {
        ocultarProgresoCircular();
        alert("Error de comunicación: " + err.message);
    } finally {
        if (btnSubmit) {
            btnSubmit.disabled = false;
            btnSubmit.innerText = `🚀 Confirmar y Cargar Lote (${stagedUploadList.length})`;
        }
    }
}

// ==============================================================================
// PUENTE DE OBSERVACIONES Y EVIDENCIAS CON CAPTURADOR-ANOTADOR v3.3
// ==============================================================================
async function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
            const res = reader.result || "";
            resolve(String(res).split(",")[1] || "");
        };
        reader.onerror = reject;
        reader.readAsDataURL(blob);
    });
}

async function handleEnviarCapturasAlCDE(e) {
    e.preventDefault();

    if (typeof capturasGlobales === "undefined" || capturasGlobales.length === 0) {
        alert("⚠️ No hay capturas en la bandeja para compilar el informe.");
        return;
    }

    const asunto = document.getElementById("capturaAsuntoInput")?.value.trim() || "";
    const detalle = document.getElementById("capturaDetalleInput")?.value.trim() || "";
    const esSubsanacion = document.getElementById("checkEsSubsanacion")?.checked || false;
    const btnSubmit = document.getElementById("btnEnviarCapturasCDE");

    if (!asunto || !detalle) {
        alert("⚠️ Por favor ingrese asunto y detalle de la observación.");
        return;
    }

    if (btnSubmit) {
        btnSubmit.disabled = true;
        btnSubmit.innerText = "Compilando Informe PDF...";
    }
    mostrarProgresoCircular(35, "Compilando evidencias anotadas en PDF ISO 19650 (inmutable)...");

    try {
        const nombreInformeISO = (typeof generarNombreInformeISO === "function")
            ? generarNombreInformeISO("ZZ", "REP")
            : `${activeProjectCode || "PRY"}_USER_ZZ_REP_ZZ_S1_${Date.now()}.pdf`;

        const { blob } = await compilarInformePdfCapturas(asunto, detalle, nombreInformeISO);
        const pdfReporteBase64 = await blobToBase64(blob);

        mostrarProgresoCircular(75, "Publicando informe inmutable en Google Drive y registrando trazabilidad...");
        const payload = {
            accion: "REGISTRAR_OBSERVACION_CAPTURAS",
            proyecto_id: activeProjectId,
            codigo_proyecto: activeProjectCode,
            rol_usuario: currentUser?.cargo || "CDE",
            usuario_nombre: currentUser?.nombre_completo || "Usuario",
            nombre_archivo: nombreInformeISO,
            asunto: asunto,
            detalle: detalle,
            capturas_count: capturasGlobales.length,
            es_subsanacion: esSubsanacion,
            pdf_reporte_base64: pdfReporteBase64
        };

        const res = await fetch(WEBHOOK_APPS_SCRIPT, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify(payload)
        });
        const data = await res.json();

        mostrarProgresoCircular(100, "Informe inmutable publicado con éxito");
        setTimeout(ocultarProgresoCircular, 250);

        if (data.status === "success") {
            alert(`✅ ¡Informe "${nombreInformeISO}" compilado y publicado como documento inmutable en el CDE!`);
            document.getElementById("capturaAsuntoInput").value = "";
            document.getElementById("capturaDetalleInput").value = "";
            if (document.getElementById("checkEsSubsanacion")) document.getElementById("checkEsSubsanacion").checked = false;
            if (typeof limpiarBandejaTrasEnvioExitoso === "function") {
                limpiarBandejaTrasEnvioExitoso();
            }
            evaluarNotasTecnicasActivas();
            cargarTimelineActividad();
            loadFiles();
        } else {
            alert("⚠️ " + (data.message || "No se pudo publicar el informe."));
        }
    } catch (err) {
        ocultarProgresoCircular();
        alert("Error de comunicación: " + err.message);
    } finally {
        if (btnSubmit) {
            btnSubmit.disabled = false;
            btnSubmit.innerText = "🚀 Publicar en CDE";
        }
    }
}

function abrirRespuestaConSolucionREP(nombreArchivoRef) {
    const asuntoInput = document.getElementById("capturaAsuntoInput");
    const chkSub = document.getElementById("checkEsSubsanacion");
    const chkGroup = document.getElementById("checkSubsanacionGroup");
    if (asuntoInput) asuntoInput.value = `Subsanación / Respuesta a ${nombreArchivoRef}`;
    if (chkGroup) chkGroup.style.display = "block";
    if (chkSub) chkSub.checked = true;
    if (typeof abrirModalCapturasConsolidadas === "function") {
        abrirModalCapturasConsolidadas();
    }
}

function UtilitiesBase64ToUint8(base64) {
    const binary = atob(base64);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
}

// ==============================================================================
// PROYECTOS Y CONFIGURACIÓN DE VISTA POR ROL
// ==============================================================================
async function loadProjects() {
    let proyectosVisibles = [];

    if (currentUser.cargo === "SUPER_ADMIN" || currentUser.cargo?.includes("Director General") || currentUser.cargo?.includes("BIM Manager")) {
        const { data: todosProyectos } = await supabaseClient.from("proyectos").select("*").eq("activo", true);
        proyectosVisibles = todosProyectos || [];
    } else {
        const { data: permisos } = await supabaseClient
            .from("permisos_proyecto")
            .select("proyecto_id, proyectos(*)")
            .eq("usuario_id", currentUser.id);

        if (permisos && permisos.length > 0) {
            proyectosVisibles = permisos.map(p => p.proyectos).filter(p => p && p.activo);
        }
    }

    const select = document.getElementById("projectSelect");
    if (!select) return;
    
    select.innerHTML = '<option value="">-- Seleccionar Proyecto --</option>';

    if (proyectosVisibles.length > 0) {
        const proyectosUnicos = new Map();
        proyectosVisibles.forEach(p => {
            if (p.codigo_proyecto && !proyectosUnicos.has(p.codigo_proyecto)) {
                proyectosUnicos.set(p.codigo_proyecto, p);
            }
        });

        proyectosUnicos.forEach(p => {
            select.innerHTML += `<option value="${p.id}" data-code="${p.codigo_proyecto}">${p.nombre}</option>`;
        });
    }
}

async function handleProjectChange(e) {
    const selectedOption = e.target.options[e.target.selectedIndex];
    activeProjectId = e.target.value;
    activeProjectCode = selectedOption ? selectedOption.getAttribute("data-code") : null;

    if (!activeProjectId) return;

    const esDirectivo = currentUser.cargo === "SUPER_ADMIN" || currentUser.cargo?.includes("Director General") || currentUser.cargo?.includes("BIM Manager");
    const btnProjectTeam = document.getElementById("btnProjectTeam");
    if (btnProjectTeam) btnProjectTeam.style.display = esDirectivo ? "inline-block" : "none";

    if (esDirectivo) {
        userPermissions = { permiso_wip: true, permiso_shared: true, permiso_published: true, permiso_archived: true };
    } else {
        const { data: permiso } = await supabaseClient
            .from("permisos_proyecto")
            .select("*")
            .eq("usuario_id", currentUser.id)
            .eq("proyecto_id", activeProjectId)
            .single();

        userPermissions = permiso || { permiso_wip: false, permiso_shared: false, permiso_published: true, permiso_archived: false };
    }

    if (currentUser.cargo === "CLIENTE") {
        activeTab = "03_PUBLISHED";
    } else if (currentUser.cargo.includes("REVISOR")) {
        activeTab = "02_SHARED";
    } else {
        activeTab = "01_WIP";
    }

    activeSubfolder = "TODAS";
    selectedFilesForBatch.clear();
    stagedUploadList.length = 0;
    renderizarTablaColaEntrega();

    const searchInput = document.getElementById("filesSearchInput");
    if (searchInput) searchInput.value = "";

    const proyCodeInput = document.getElementById("isoProyectoInput");
    if (proyCodeInput) proyCodeInput.value = activeProjectCode || "PRY";

    actualizarOpcionesEstadoISO();
    actualizarOpcionesExtensionDrive();

    aplicarRestriccionPestanasVisuales();
    const tidpPanel = document.getElementById("tidpKpiDashboardContainer");
    const filesCard = document.getElementById("mainFilesTableCard");
    if (tidpPanel) tidpPanel.style.display = "none";
    if (filesCard) filesCard.style.display = "block";

    renderizarBarraSubcarpetas();
    actualizarBarraAccionesPorLote();
    evaluarNotasTecnicasActivas();
    cargarTimelineActividad();
    loadFiles();
}

function aplicarRestriccionPestanasVisuales() {
    const tabWip = document.querySelector('.tab-btn[data-tab="01_WIP"]');
    const tabShared = document.querySelector('.tab-btn[data-tab="02_SHARED"]');
    const tabPublished = document.querySelector('.tab-btn[data-tab="03_PUBLISHED"]');
    const tabArchived = document.querySelector('.tab-btn[data-tab="04_ARCHIVED"]');

    if (tabWip) tabWip.style.display = userPermissions.permiso_wip ? "inline-block" : "none";
    if (tabShared) tabShared.style.display = userPermissions.permiso_shared ? "inline-block" : "none";
    if (tabPublished) tabPublished.style.display = userPermissions.permiso_published ? "inline-block" : "none";
    if (tabArchived) tabArchived.style.display = userPermissions.permiso_wip ? "inline-block" : "none";

    document.querySelectorAll(".tab-btn").forEach(b => {
        if (b.dataset.tab === activeTab) b.classList.add("active");
        else b.classList.remove("active");
    });

    const clientCard = document.getElementById("clientApprovalCard");
    if (clientCard) {
        const esVisible = (currentUser.cargo === "CLIENTE" && activeTab === "03_PUBLISHED");
        clientCard.style.display = esVisible ? "block" : "none";
    }

    const techNoteCard = document.getElementById("technicalNoteCard");
    const auditLogCard = document.getElementById("auditLogCard");
    if (currentUser.cargo === "CLIENTE") {
        if (techNoteCard) techNoteCard.style.display = "none";
        if (auditLogCard) auditLogCard.style.height = "100%";
    } else {
        if (techNoteCard) techNoteCard.style.display = "flex";
        if (auditLogCard) auditLogCard.style.height = "50%";
    }
}

// ==============================================================================
// HILO DE NOTAS TÉCNICAS
// ==============================================================================
async function evaluarNotasTecnicasActivas() {
    const threadContainer = document.getElementById("interactionThreadContainer");
    const actionsContainer = document.getElementById("threadActionsContainer");
    const card = document.getElementById("technicalNoteCard");

    if (!threadContainer || !activeProjectId) return;

    if (currentUser.cargo === "CLIENTE") {
        card.style.display = "none";
        return;
    }

    const { data: notas, error } = await supabaseClient
        .from("audit_logs")
        .select("*")
        .eq("proyecto_id", activeProjectId)
        .ilike("archivo_nombre", "NOTA_TECNICA_%")
        .order("id", { ascending: false })
        .limit(20);

    const interaccionesHumanas = (notas || []).filter(n => 
        n.archivo_nombre.includes("AJUSTES_SOLICITADOS") || 
        n.archivo_nombre.includes("CONFIRMADO_RECIBIDO") || 
        n.archivo_nombre.includes("SOLICITUD_REUNION") ||
        n.archivo_nombre.includes("CORRECCION_MODELADOR")
    );

    if (error || interaccionesHumanas.length === 0) {
        card.style.display = "flex";
        threadContainer.innerHTML = "<small style='color: var(--text-muted);'>No hay interacciones recientes en este proyecto.</small>";
        if (actionsContainer) actionsContainer.style.display = "none";
        return;
    }

    card.style.display = "flex";
    let html = "";

    interaccionesHumanas.sort((a, b) => {
        let timeA = new Date(a.version).getTime() || a.id;
        let timeB = new Date(b.version).getTime() || b.id;
        return timeB - timeA;
    });

    interaccionesHumanas.forEach(n => {
        let tipo = n.archivo_nombre.replace("NOTA_TECNICA_", "");
        let colorTexto = "#f8fafc";
        let icono = "💬";

        if (tipo === "AJUSTES_SOLICITADOS") { colorTexto = "#ef4444"; icono = "🚨 Cliente:"; }
        else if (tipo === "CONFIRMADO_RECIBIDO") { colorTexto = "#10b981"; icono = "✅ Modelador:"; }
        else if (tipo === "SOLICITUD_REUNION") { colorTexto = "#d97706"; icono = "📅 Modelador:"; }
        else if (tipo === "CORRECCION_MODELADOR") { colorTexto = "#f59e0b"; icono = "⚠️ Revisor a Modelador:"; }

        let mensajeCompleto = n.drive_file_url || "";
        let partesMensaje = mensajeCompleto.split(" | Detalle: ");
        let asunto = partesMensaje[0] || mensajeCompleto;
        let detalleConEnlaces = partesMensaje[1] || "";

        let enlaceReporte = null;
        let enlaceImagen = null;
        if (detalleConEnlaces.includes(" | Reporte: ")) {
            let splitRep = detalleConEnlaces.split(" | Reporte: ");
            detalleConEnlaces = splitRep[0];
            enlaceReporte = splitRep[1];
        } else if (detalleConEnlaces.includes(" | Imagen: ")) {
            let splitImg = detalleConEnlaces.split(" | Imagen: ");
            detalleConEnlaces = splitImg[0];
            enlaceImagen = splitImg[1];
        }

        const esDirectivoHilo = currentUser && (
            currentUser.cargo.includes("SUPER_ADMIN") ||
            currentUser.cargo.includes("Director General") ||
            currentUser.cargo.includes("BIM Manager")
        );
        const esEscalableOC = esDirectivoHilo && (tipo === "AJUSTES_SOLICITADOS" || tipo === "CORRECCION_MODELADOR");

        let botonesEvidencia = "";
        if (enlaceReporte) {
            botonesEvidencia += `<button type="button" class="btn-secondary" style="font-size:0.68rem; padding:2px 8px; margin-top:4px; border-color:#38bdf8; color:#38bdf8;" onclick="openViewerModal('${enlaceReporte}', 'Reporte_Observacion_3D.pdf')">📑 Ver Informe PDF</button> `;
        } else if (enlaceImagen) {
            botonesEvidencia += `<button type="button" class="btn-secondary" style="font-size:0.68rem; padding:2px 8px; margin-top:4px; border-color:#10b981; color:#10b981;" onclick="openViewerModal('${enlaceImagen}', 'Evidencia_Captura_3D.png')">🖼️ Ver Evidencia 3D</button> `;
        }
        if (esEscalableOC) {
            const payloadEscalar = encodeURIComponent(JSON.stringify({
                logId: n.id,
                asunto: asunto,
                detalle: detalleConEnlaces,
                enlaceReporte: enlaceReporte || enlaceImagen || "",
                fecha: n.version || ""
            }));
            botonesEvidencia += `<button type="button" class="btn-secondary" style="font-size:0.68rem; padding:2px 8px; margin-top:4px; border-color:#d97706; color:#fbbf24;" onclick="escalarObservacionAOrdenCambio('${payloadEscalar}')" title="Si esta observación implica cambio de alcance, plazo o valor, escálela a Orden de Cambio">⚠️ Escalar a OC</button>`;
        }

        html += `
            <div style="background: rgba(15, 23, 42, 0.6); padding: 8px 10px; border-radius: 6px; margin-bottom: 6px; border-left: 3px solid ${colorTexto};">
                <strong style="color: ${colorTexto}; font-size: 0.82rem;">${icono}</strong> 
                <span style="font-size: 0.85rem; color: #fff; font-weight: bold;">${asunto}</span>
                ${detalleConEnlaces ? `<div style="font-size: 0.78rem; color: #cbd5e1; margin-top: 2px;">${detalleConEnlaces}</div>` : ''}
                ${botonesEvidencia}
                <div style="text-align: right;"><small style="color: var(--text-muted); font-size: 0.7rem;">${n.version}</small></div>
            </div>
        `;
    });

    threadContainer.innerHTML = html;

    const esModelador = currentUser.cargo.includes("MODELADOR") || currentUser.cargo.includes("SUPER_ADMIN");
    const esRevisor = currentUser.cargo.includes("REVISOR") || currentUser.cargo.includes("SUPER_ADMIN");

    if (actionsContainer) actionsContainer.style.display = "flex";

    const btnConfirmar = document.getElementById("btnConfirmarLectura");
    if (btnConfirmar) {
        btnConfirmar.style.display = esModelador ? "inline-block" : "none";
        btnConfirmar.onclick = function() {
            responderNotaTecnica('CONFIRMADO_RECIBIDO', 'Entendido. Se inician ajustes en modelos nativos en WIP.');
        };
    }

    const btnComite = document.getElementById("btnSolicitarComite");
    if (btnComite) {
        btnComite.style.display = esModelador ? "inline-block" : "none";
        btnComite.onclick = function() {
            responderNotaTecnica('SOLICITUD_REUNION', 'Solicitud de mesa de trabajo técnica para aclarar observaciones.');
        };
    }

    const btnCorregirModelador = document.getElementById("btnSolicitarCorreccionModelador");
    if (btnCorregirModelador) {
        btnCorregirModelador.style.display = esRevisor ? "inline-block" : "none";
        btnCorregirModelador.onclick = openRevisorInstructionModal;
    }
}

function escalarObservacionAOrdenCambio(encodedPayload) {
    try {
        const datos = JSON.parse(decodeURIComponent(encodedPayload));
        if (window.TidpKpiEngine && typeof window.TidpKpiEngine.abrirModalNuevaOrdenCambio === "function") {
            window.TidpKpiEngine.abrirModalNuevaOrdenCambio(datos);
        }
    } catch (e) {
        console.error("Error al escalar observación a OC:", e);
    }
}

function openRevisorInstructionModal() {
    registrarAperturaModalEnHistorial("revisorInstructionModal");
    const modal = document.getElementById("revisorInstructionModal");
    if (modal) {
        modal.style.display = "flex";
        modal.classList.remove("modal-hidden");
        modal.classList.add("modal-overlay");
    }
}

function closeRevisorInstructionModal(triggerHistory = true) {
    const modal = document.getElementById("revisorInstructionModal");
    if (modal) {
        modal.style.display = "none";
        modal.classList.remove("modal-overlay");
        modal.classList.add("modal-hidden");
    }
    if (triggerHistory && window.history.state && window.history.state.modalOpen) {
        window.history.back();
    }
}

async function handleRevisorInstructionSubmit(e) {
    e.preventDefault();
    const asunto = document.getElementById("revisorSubjectInput").value.trim();
    const detalle = document.getElementById("revisorDetailInput").value.trim();
    if (!asunto || !detalle) return;

    let comentarioEstructurado = `${asunto} | Detalle: ${detalle}`;
    await responderNotaTecnica('CORRECCION_MODELADOR', comentarioEstructurado);
    
    document.getElementById("revisorSubjectInput").value = "";
    document.getElementById("revisorDetailInput").value = "";
    closeRevisorInstructionModal();
}

async function responderNotaTecnica(tipoRespuesta, comentario) {
    if (!confirm("¿Confirma registrar esta respuesta en el hilo técnico del proyecto?")) return;

    mostrarProgresoCircular(50, "Registrando respuesta en el hilo técnico...");

    const payload = {
        accion: "RESPUESTA_NOTA_TECNICA",
        proyecto_id: activeProjectId,
        tipo_respuesta: tipoRespuesta,
        usuario_nombre: currentUser.nombre_completo,
        comentario: comentario
    };

    try {
        const res = await fetch(WEBHOOK_APPS_SCRIPT, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        mostrarProgresoCircular(100, "Respuesta registrada");
        setTimeout(ocultarProgresoCircular, 200);

        if (data.status === "success") {
            alert("✅ Respuesta registrada correctamente.");
            evaluarNotasTecnicasActivas();
            cargarTimelineActividad();
        }
    } catch (err) {
        ocultarProgresoCircular();
        alert("Error al registrar respuesta: " + err.message);
    }
}

// ==============================================================================
// BITÁCORA REAL
// ==============================================================================
async function cargarTimelineActividad() {
    let timelineDiv = document.getElementById("activityTimeline");
    if (!timelineDiv || !activeProjectId) return;

    const { data: logs, error } = await supabaseClient
        .from("audit_logs")
        .select("*")
        .eq("proyecto_id", activeProjectId)
        .order("id", { ascending: false })
        .limit(30);

    if (error || !logs || logs.length === 0) {
        timelineDiv.innerHTML = "<small style='color: var(--text-muted);'>Sin actividad registrada.</small>";
        return;
    }

    logs.sort((a, b) => {
        let timeA = new Date(a.version).getTime() || a.id;
        let timeB = new Date(b.version).getTime() || b.id;
        return timeB - timeA;
    });

    let html = "<ul style='margin-left: 15px; margin-top: 2px; padding: 0; list-style-type: square; font-size: 0.8rem;'>";
    logs.forEach(l => {
        const fecha = l.version || "Sin fecha";
        let eventoNombre = l.archivo_nombre.replace("NOTA_TECNICA_", "");
        let icono = "📄";
        let estiloTexto = "color: #38bdf8;";

        if (eventoNombre.includes("PROMOCIÓN")) { icono = "🚀"; estiloTexto = "color: #34d399;"; }
        else if (eventoNombre.includes("AJUSTES")) { icono = "🚨"; estiloTexto = "color: #f87171;"; }
        else if (eventoNombre.includes("CONFIRMADO")) { icono = "✅"; estiloTexto = "color: #10b981;"; }
        else if (eventoNombre.includes("REEMPLAZO")) { icono = "📦"; estiloTexto = "color: #fbbf24;"; }
        else if (eventoNombre.includes("CORRECCION")) { icono = "⚠️"; estiloTexto = "color: #f59e0b;"; }
        else if (eventoNombre.includes("RETIRO")) { icono = "📦"; estiloTexto = "color: #94a3b8;"; }
        else if (eventoNombre.includes("BITACORA")) { icono = "📜"; estiloTexto = "color: #a78bfa;"; }
        else if (eventoNombre.includes("_REP_")) { icono = "🔒"; estiloTexto = "color: #fbbf24;"; }

        let mensajeOriginal = l.drive_file_url || "";
        let asuntoCorto = mensajeOriginal.split(" | Detalle: ")[0];
        html += `<li style='${estiloTexto}; margin-bottom: 4px;'><strong>${fecha}</strong> — ${icono} <strong>[${eventoNombre}]</strong>: <em>${asuntoCorto}</em></li>`;
    });
    html += "</ul>";
    timelineDiv.innerHTML = html;
}

// ==============================================================================
// GESTIÓN DE SUBIDAS Y APERTURA DE MODAL UNIFICADO
// ==============================================================================
function openUploadModal() {
    registrarAperturaModalEnHistorial("uploadModal");
    const optWip = document.getElementById("optUploadWip");
    const optShared = document.getElementById("optUploadShared");
    const optPublished = document.getElementById("optUploadPublished");

    const esSuperAdminOBimManager = currentUser && (
        currentUser.cargo.includes("SUPER_ADMIN") || 
        currentUser.cargo.includes("BIM Manager") || 
        currentUser.cargo.includes("Director General")
    );

    if (optPublished) optPublished.style.display = esSuperAdminOBimManager ? "block" : "none";

    const tabSelect = document.getElementById("uploadTargetTab");
    if (tabSelect) {
        if (currentUser && currentUser.cargo.includes("REVISOR") && !esSuperAdminOBimManager) {
            if (optWip) optWip.style.display = "none";
            tabSelect.value = "02_SHARED";
        } else {
            if (optWip) optWip.style.display = "block";
            tabSelect.value = activeTab !== "04_ARCHIVED" ? activeTab : "01_WIP";
        }
    }

    const proyCodeInput = document.getElementById("isoProyectoInput");
    if (proyCodeInput) proyCodeInput.value = activeProjectCode || "PRY";

    actualizarOpcionesEstadoISO();
    actualizarOpcionesExtensionDrive();
    recalcularPrevisualizacionNomenclatura();
    renderizarTablaColaEntrega();

    const modal = document.getElementById("uploadModal");
    if (modal) {
        modal.style.display = "flex";
        modal.classList.remove("modal-hidden");
        modal.classList.add("modal-overlay");
    }
}

function closeUploadModal(triggerHistory = true) {
    const modal = document.getElementById("uploadModal");
    if (modal) {
        modal.style.display = "none";
        modal.classList.remove("modal-overlay");
        modal.classList.add("modal-hidden");
    }
    if (triggerHistory && window.history.state && window.history.state.modalOpen) {
        window.history.back();
    }
}

function toggleUploadMethod() {
    const method = document.getElementById("uploadMethodSelect").value;
    const linkGroup = document.getElementById("linkMethodGroup");
    const directGroup = document.getElementById("directMethodGroup");
    const extDriveGroup = document.getElementById("driveExtSelectionGroup");

    if (method === "LINK") {
        linkGroup.style.display = "block";
        directGroup.style.display = "none";
        if (extDriveGroup) extDriveGroup.style.display = "block";
    } else {
        linkGroup.style.display = "none";
        directGroup.style.display = "block";
        if (extDriveGroup) extDriveGroup.style.display = "none";
    }
    recalcularPrevisualizacionNomenclatura();
}

function recalcularEstadoEnNombre(nombreOriginal, nuevoEstadoISO) {
    const partesExt = nombreOriginal.split('.');
    const ext = partesExt.pop();
    const nombreSinExt = partesExt.join('.');
    const comp = nombreSinExt.split('_');
    if (comp.length >= 6) {
        var estadoActual = comp[5];
        var partesGuion = estadoActual.split('-');
        if (partesGuion.length > 1) {
            comp[5] = nuevoEstadoISO + '-' + partesGuion.slice(1).join('-');
        } else {
            comp[5] = nuevoEstadoISO;
        }
        return comp.join('_') + '.' + ext;
    }
    return nombreOriginal;
}

// ==============================================================================
// GESTIÓN DE PROMOCIÓN Y RETIRO DE ENTREGABLES (ISO 19650)
// ==============================================================================
function alternarSeleccionFila(nombreArchivo, estadoOrigen, estadoDestino) {
    if (selectedFilesForBatch.has(nombreArchivo)) {
        selectedFilesForBatch.delete(nombreArchivo);
    } else {
        selectedFilesForBatch.set(nombreArchivo, {
            nombre_archivo: nombreArchivo,
            estado_origen: estadoOrigen,
            estado_destino: estadoDestino,
            nuevo_nombre_archivo: recalcularEstadoEnNombre(nombreArchivo, (estadoDestino === "02_SHARED") ? "S1" : "A1")
        });
    }
    actualizarBarraAccionesPorLote();
}

function alternarSeleccionTodos(checkboxHeader) {
    const todosCheckboxes = document.querySelectorAll('.batch-checkbox-row');
    todosCheckboxes.forEach(cb => {
        if (cb.closest("tr")?.style.display === "none") return;
        cb.checked = checkboxHeader.checked;
        const nombre = cb.dataset.nombre;
        const origen = cb.dataset.origen;
        const destino = cb.dataset.destino;

        if (checkboxHeader.checked) {
            selectedFilesForBatch.set(nombre, {
                nombre_archivo: nombre,
                estado_origen: origen,
                estado_destino: destino,
                nuevo_nombre_archivo: recalcularEstadoEnNombre(nombre, (destino === "02_SHARED") ? "S1" : "A1")
            });
        } else {
            selectedFilesForBatch.delete(nombre);
        }
    });
    actualizarBarraAccionesPorLote();
}

function actualizarBarraAccionesPorLote() {
    let bar = document.getElementById("batchActionsBar");
    if (!bar) {
        const tableCard = document.querySelector(".table-card");
        if (tableCard) {
            bar = document.createElement("div");
            bar.id = "batchActionsBar";
            bar.style.display = "none";
            bar.style.padding = "8px 12px";
            bar.style.marginBottom = "8px";
            bar.style.background = "#0b1120";
            bar.style.border = "1px solid var(--accent-copper, #d97706)";
            bar.style.borderRadius = "6px";
            bar.style.alignItems = "center";
            bar.style.justifyContent = "space-between";
            tableCard.insertBefore(bar, tableCard.firstChild);
        }
    }

    if (!bar) return;

    const esAdminOEstado = currentUser && (
        currentUser.cargo.includes("SUPER_ADMIN") ||
        currentUser.cargo.includes("BIM Manager") ||
        currentUser.cargo.includes("Director General")
    );

    const count = selectedFilesForBatch.size;
    if (count === 0 || activeTab === "04_ARCHIVED" || (activeTab === "03_PUBLISHED" && !esAdminOEstado)) {
        bar.style.display = "none";
        return;
    }

    const puedePromover = (activeTab === "01_WIP" || activeTab === "02_SHARED");
    const estadoDestino = (activeTab === "01_WIP") ? "02_SHARED" : "03_PUBLISHED";
    const etiquetaBtn = (activeTab === "01_WIP") ? "Promover a SHARED" : "Publicar a Cliente";

    const btnPromoverHtml = puedePromover
        ? `<button type="button" class="btn-primary" style="font-size:0.75rem; padding:4px 12px; background:${(estadoDestino==='03_PUBLISHED')?'#10b981':'var(--accent-copper, #d97706)'};" onclick="ejecutarPromocionPorLote('${activeTab}', '${estadoDestino}')">🚀 ${etiquetaBtn} (${count})</button>`
        : "";

    const btnArchivarLoteHtml = esAdminOEstado
        ? `<button type="button" class="btn-secondary" style="font-size:0.75rem; padding:4px 12px; background:#334155; color:#fca5a5; border-color:#ef4444;" onclick="ejecutarArchivadoPorLote()">📦 Archivar lote (${count})</button>`
        : "";

    bar.style.display = "flex";
    bar.innerHTML = `
        <div style="font-size:0.78rem; color:#f8fafc;">
            📦 <strong>${count}</strong> entregable(s) seleccionado(s).
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button type="button" class="btn-secondary" style="font-size:0.72rem; padding:4px 8px;" onclick="cancelarSeleccionLote()">Desmarcar</button>
            ${btnArchivarLoteHtml}
            ${btnPromoverHtml}
        </div>
    `;
}

async function ejecutarArchivadoPorLote() {
    if (selectedFilesForBatch.size === 0) return;

    const esAdmin = currentUser && (
        currentUser.cargo.includes("SUPER_ADMIN") ||
        currentUser.cargo.includes("BIM Manager") ||
        currentUser.cargo.includes("Director General")
    );
    if (!esAdmin) {
        alert("⛔ Acción exclusiva para BIM Manager, Director General o SUPER_ADMIN.");
        return;
    }

    const listaArchivos = Array.from(selectedFilesForBatch.values()).map(item => ({
        nombre_archivo: item.nombre_archivo,
        estado_origen: item.estado_origen
    }));

    const motivo = prompt(`¿Confirma retirar y archivar ${listaArchivos.length} entregable(s) hacia 04_ARCHIVED?\n\nEscriba el motivo técnico del retiro (obligatorio):`);
    if (!motivo || motivo.trim() === "") {
        alert("⚠️ Es obligatorio indicar un motivo técnico para archivar el lote.");
        return;
    }

    mostrarProgresoCircular(40, `Archivando lote de ${listaArchivos.length} entregable(s) hacia 04_ARCHIVED...`);

    const payload = {
        accion: "ARCHIVAR_LOTE",
        proyecto_id: activeProjectId,
        codigo_proyecto: activeProjectCode,
        motivo: motivo.trim(),
        usuario_nombre: currentUser.nombre_completo,
        archivos: listaArchivos
    };

    try {
        const res = await fetch(WEBHOOK_APPS_SCRIPT, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify(payload)
        });
        const responseData = await res.json();
        mostrarProgresoCircular(100, "Lote archivado en 04_ARCHIVED");
        setTimeout(ocultarProgresoCircular, 250);

        if (responseData.status === "success") {
            alert(`✅ ¡Lote de ${responseData.total_archivados || listaArchivos.length} entregable(s) retirado y archivado exitosamente!`);
            selectedFilesForBatch.clear();
            const chkAll = document.getElementById("selectAllCheckbox");
            if (chkAll) chkAll.checked = false;
            actualizarBarraAccionesPorLote();
            loadFiles();
            cargarTimelineActividad();
        } else {
            alert("⚠️ " + (responseData.message || "No se pudo archivar el lote."));
        }
    } catch (err) {
        ocultarProgresoCircular();
        alert("Error de comunicación: " + err.message);
    }
}

function cancelarSeleccionLote() {
    selectedFilesForBatch.clear();
    const chkAll = document.getElementById("selectAllCheckbox");
    if (chkAll) chkAll.checked = false;
    document.querySelectorAll('.batch-checkbox-row').forEach(cb => cb.checked = false);
    actualizarBarraAccionesPorLote();
}

async function ejecutarPromocionPorLote(estadoOrigen, estadoDestino) {
    if (selectedFilesForBatch.size === 0) return;

    const listaLote = Array.from(selectedFilesForBatch.values());
    const confirmMsg = `¿Confirma promover este lote de ${listaLote.length} entregable(s) a ${estadoDestino}?\n\nSe emitirá UN SOLO correo estructurado para todo el paquete.`;
    if (!confirm(confirmMsg)) return;

    mostrarProgresoCircular(35, `Promoviendo lote de ${listaLote.length} entregable(s) hacia ${estadoDestino}...`);

    const payload = {
        accion: "PROMOVER_LOTE",
        proyecto_id: activeProjectId,
        codigo_proyecto: activeProjectCode,
        estado_origen: estadoOrigen,
        estado_destino: estadoDestino,
        usuario_email: currentUser.email,
        usuario_nombre: currentUser.nombre_completo,
        archivos: listaLote
    };

    try {
        const res = await fetch(WEBHOOK_APPS_SCRIPT, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify(payload)
        });
        const responseData = await res.json();
        mostrarProgresoCircular(100, "Promoción en lote completada");
        setTimeout(ocultarProgresoCircular, 250);

        if (responseData.status === "success") {
            alert(`✅ ¡Lote de ${listaLote.length} entregable(s) promovido exitosamente con notificación única!`);
            selectedFilesForBatch.clear();
            actualizarBarraAccionesPorLote();
            loadFiles();
            cargarTimelineActividad();
        } else {
            alert("⚠️ " + responseData.message);
        }
    } catch (err) {
        ocultarProgresoCircular();
        alert("Error de comunicación: " + err.message);
    }
}

async function promoverArchivo(nombreArchivo, estadoOrigen, estadoDestino) {
    if (nombreArchivo.toUpperCase().includes("_REP_")) {
        alert("🔒 Este informe de observaciones (REP) es inmutable y no puede ser promovido ni modificado.");
        return;
    }

    let nuevoEstadoISO = (estadoDestino === "02_SHARED") ? "S1" : "A1";
    let nuevoNombreCalculado = recalcularEstadoEnNombre(nombreArchivo, nuevoEstadoISO);

    if (!confirm(`¿Confirma promover el archivo "${nombreArchivo}" a ${estadoDestino} como "${nuevoNombreCalculado}"?`)) return;

    mostrarProgresoCircular(40, `Promoviendo "${nombreArchivo}" hacia ${estadoDestino}...`);

    const payload = {
        accion: "PROMOVER_ARCHIVO",
        proyecto_id: activeProjectId,
        codigo_proyecto: activeProjectCode,
        nombre_archivo: nombreArchivo,
        nuevo_nombre_archivo: nuevoNombreCalculado,
        estado_origen: estadoOrigen,
        estado_destino: estadoDestino,
        usuario_email: currentUser.email,
        usuario_nombre: currentUser.nombre_completo
    };

    try {
        const res = await fetch(WEBHOOK_APPS_SCRIPT, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify(payload)
        });
        const responseData = await res.json();
        mostrarProgresoCircular(100, "Promoción completada");
        setTimeout(ocultarProgresoCircular, 250);

        if (responseData.status === "success") {
            alert("¡Promoción física en Drive procesada exitosamente!");
            loadFiles();
            cargarTimelineActividad();
        } else {
            alert("⚠️ Error de promoción: " + responseData.message);
        }
    } catch (err) {
        ocultarProgresoCircular();
        alert("Error de comunicación: " + err.message);
    }
}

async function archivarEntregableDirecto(nombreArchivo, estadoOrigen) {
    if (nombreArchivo.toUpperCase().includes("_REP_")) {
        alert("🔒 Este informe de observaciones (REP) es inmutable y no puede enviarse a ARCHIVED.");
        return;
    }

    const motivo = prompt(`¿Confirma retirar y mover a ARCHIVED el entregable "${nombreArchivo}"?\n\nEscriba el motivo técnico del retiro (obligatorio):`);
    if (!motivo || motivo.trim() === "") {
        alert("⚠️ Es obligatorio registrar una justificación técnica para enviar un documento a ARCHIVED.");
        return;
    }

    mostrarProgresoCircular(45, `Retirando y resguardando "${nombreArchivo}" en 04_ARCHIVED...`);

    const payload = {
        accion: "ARCHIVAR_ENTREGABLE",
        proyecto_id: activeProjectId,
        codigo_proyecto: activeProjectCode,
        nombre_archivo: nombreArchivo,
        estado_origen: estadoOrigen,
        motivo: motivo.trim(),
        usuario_email: currentUser.email,
        usuario_nombre: currentUser.nombre_completo
    };

    try {
        const res = await fetch(WEBHOOK_APPS_SCRIPT, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify(payload)
        });
        const responseData = await res.json();
        mostrarProgresoCircular(100, "Entregable archivado");
        setTimeout(ocultarProgresoCircular, 220);

        if (responseData.status === "success") {
            alert("✅ Entregable retirado y resguardado en 04_ARCHIVED.");
            loadFiles();
            cargarTimelineActividad();
        } else {
            alert("⚠️ Error al archivar: " + responseData.message);
        }
    } catch (err) {
        ocultarProgresoCircular();
        alert("Error de comunicación: " + err.message);
    }
}

// ==============================================================================
// RENDERIZADO DE ENTREGABLES + INMUTABILIDAD REP (v3.3)
// ==============================================================================
function actualizarContadoresPestanas(files) {
    const sets = {
        "01_WIP": new Set(),
        "02_SHARED": new Set(),
        "03_PUBLISHED": new Set()
    };
    let countArchived = 0;

    (files || []).forEach(f => {
        const nom = f.archivo_nombre || "";
        const eDestino = f.estado_destino || "";

        if (nom === "RETIRO_ENTREGABLE" || nom === "RETIRO_LOTE_ENTREGABLES") return;

        if (eDestino === "04_ARCHIVED" || nom.includes("_OLD_") || nom.includes("_RETIRED_")) {
            countArchived++;
            return;
        }

        if (
            nom.startsWith("ACTA_DECISION_CLIENTE") ||
            nom.startsWith("NOTA_TECNICA_") ||
            nom.startsWith("CARGA DE ENTREGABLE") ||
            nom.startsWith("PROMOCIÓN_") ||
            nom.startsWith("CARGA_LOTE_ENTREGABLES") ||
            nom.startsWith("EXPORTACION_BITACORA")
        ) return;

        const partes = nom.split("_");
        let rawSexto = (partes.length >= 6) ? partes[5].split(".")[0].toUpperCase() : "";
        const codigoEstado = rawSexto.split('-')[0];
        const estadosValidosPublished = ["CR", "ACT", "AP", "CON"];

        if (eDestino === "01_WIP" && (codigoEstado === "S0" || codigoEstado.startsWith("P0"))) {
            sets["01_WIP"].add(nom);
        } else if (eDestino === "02_SHARED" && codigoEstado.startsWith("S") && codigoEstado !== "S0") {
            sets["02_SHARED"].add(nom);
        } else if (eDestino === "03_PUBLISHED" && (codigoEstado.startsWith("A") || estadosValidosPublished.includes(codigoEstado))) {
            sets["03_PUBLISHED"].add(nom);
        }
    });

    const elWip = document.getElementById("countTabWip");
    const elShared = document.getElementById("countTabShared");
    const elPub = document.getElementById("countTabPublished");
    const elArch = document.getElementById("countTabArchived");

    if (elWip) elWip.innerText = `(${sets["01_WIP"].size})`;
    if (elShared) elShared.innerText = `(${sets["02_SHARED"].size})`;
    if (elPub) elPub.innerText = `(${sets["03_PUBLISHED"].size})`;
    if (elArch) elArch.innerText = `(${countArchived})`;
}

async function loadFiles() {
    const tbody = document.getElementById("filesTableBody");
    if (!tbody || !activeProjectId) return;

    if (!validarAccesoPestana(activeTab)) {
        tbody.innerHTML = `<tr><td colspan="6" style="color:#ef4444; font-weight:bold;">⛔ Acceso restringido a ${activeTab}.</td></tr>`;
        return;
    }

    const { data: files, error } = await supabaseClient
        .from("audit_logs")
        .select("*")
        .eq("proyecto_id", activeProjectId)
        .eq("activo", true)
        .order("id", { ascending: false });

    tbody.innerHTML = "";
    if (error) {
        tbody.innerHTML = `<tr><td colspan="6" style="color:#ef4444;">Error al cargar datos: ${error.message}</td></tr>`;
        return;
    }

    actualizarContadoresPestanas(files || []);

    if (!files || files.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6">No hay entregables activos en esta carpeta.</td></tr>`;
        return;
    }

    let listaAProcesar = [];

    if (activeTab === "04_ARCHIVED") {
        listaAProcesar = files.filter(f => {
            const nom = f.archivo_nombre || "";
            if (nom === "RETIRO_ENTREGABLE" || nom === "RETIRO_LOTE_ENTREGABLES") return false;
            return f.estado_destino === "04_ARCHIVED" || nom.includes("_OLD_") || nom.includes("_RETIRED_");
        });
    } else {
        const mapaUnicos = new Map();
        files.forEach(f => {
            if (
                f.archivo_nombre.startsWith("ACTA_DECISION_CLIENTE") || 
                f.archivo_nombre.startsWith("NOTA_TECNICA_") ||
                f.archivo_nombre.startsWith("CARGA DE ENTREGABLE") ||
                f.archivo_nombre.startsWith("PROMOCIÓN_") ||
                f.archivo_nombre.startsWith("CARGA_LOTE_ENTREGABLES") ||
                f.archivo_nombre.startsWith("EXPORTACION_BITACORA")
            ) return;

            if (f.archivo_nombre.includes("_OLD_") || f.archivo_nombre.includes("_RETIRED_") || f.estado_destino === "04_ARCHIVED") return;

            const eDestino = f.estado_destino || "";
            const partes = f.archivo_nombre.split("_");
            let rawSexto = (partes.length >= 6) ? partes[5].split(".")[0].toUpperCase() : "";
            const codigoEstado = rawSexto.split('-')[0];
            const estadosValidosPublished = ["CR", "ACT", "AP", "CON"];

            let cumpleNormaPestana = false;

            if (activeTab === "01_WIP") {
                cumpleNormaPestana = (eDestino === "01_WIP") && (codigoEstado === "S0" || codigoEstado.startsWith("P0"));
            } else if (activeTab === "02_SHARED") {
                cumpleNormaPestana = (eDestino === "02_SHARED") && codigoEstado.startsWith("S") && codigoEstado !== "S0";
            } else if (activeTab === "03_PUBLISHED") {
                cumpleNormaPestana = (eDestino === "03_PUBLISHED") && (codigoEstado.startsWith("A") || estadosValidosPublished.includes(codigoEstado));
            }

            if (cumpleNormaPestana && !mapaUnicos.has(f.archivo_nombre)) {
                mapaUnicos.set(f.archivo_nombre, f);
            }
        });

        listaAProcesar = Array.from(mapaUnicos.values());
    }

    if (activeSubfolder !== "TODAS" && activeTab !== "04_ARCHIVED") {
        listaAProcesar = listaAProcesar.filter(f => {
            const nameUpper = f.archivo_nombre.toUpperCase();
            const nombreSinExt = nameUpper.split('.').slice(0, -1).join('.');
            const partes = nombreSinExt.split('_');
            const tipoISO = (partes.length >= 6) ? partes[3].toUpperCase() : "";
            const discISO = (partes.length >= 6) ? partes[4].toUpperCase() : "";

            const esInstalacion = ["MEP", "HID", "SAN", "ELE", "MEC", "PCI", "GAS", "VAC"].includes(discISO);

            if (activeTab === "01_WIP") {
                if (activeSubfolder === "ARQ_Arquitectura") return discISO === "ARQ" || discISO === "DIS" || nameUpper.includes("_ARQ_");
                if (activeSubfolder === "EST_Estructura") return discISO === "EST" || nameUpper.includes("_EST_");
                if (activeSubfolder === "MEP_Instalaciones") return esInstalacion || ["_MEP_", "_HID_", "_SAN_", "_ELE_", "_MEC_", "_PCI_", "_GAS_", "_VAC_"].some(tag => nameUpper.includes(tag));
            } else if (activeTab === "02_SHARED") {
                if (activeSubfolder === "01_Modelos_3D") return tipoISO === "M3" || (!tipoISO && (nameUpper.endsWith(".IFC") || nameUpper.endsWith(".RVT")));
                if (activeSubfolder === "02_Planos_Coordinados") return tipoISO === "PL" || tipoISO === "DR" || (!tipoISO && (nameUpper.endsWith(".DWG") || nameUpper.endsWith(".DXF")));
                if (activeSubfolder === "03_Informes_Interferencias") return tipoISO === "REP" || tipoISO === "INF" || tipoISO === "MEM" || tipoISO === "VI" || tipoISO === "IM" || (!tipoISO && !nameUpper.endsWith(".IFC") && !nameUpper.endsWith(".RVT") && !nameUpper.endsWith(".DWG"));
            } else if (activeTab === "03_PUBLISHED") {
                if (activeSubfolder === "01_Modelos_Aprobados") return tipoISO === "M3" || (!tipoISO && (nameUpper.endsWith(".IFC") || nameUpper.endsWith(".RVT")));
                if (activeSubfolder === "02_Planos_Contractuales") return tipoISO === "PL" || tipoISO === "DR" || (!tipoISO && (nameUpper.endsWith(".DWG") || nameUpper.endsWith(".DXF")));
                if (activeSubfolder === "03_Actas_y_Memorias") return tipoISO === "REP" || tipoISO === "ACT" || tipoISO === "CON" || tipoISO === "BEP" || tipoISO === "OC" || tipoISO === "INF" || tipoISO === "MEM" || tipoISO === "VI" || tipoISO === "IM" || nameUpper.includes("ACTA");
            }
            return true;
        });
    }

    listaAProcesar.sort((a, b) => {
        const timeA = new Date(a.version).getTime() || 0;
        const timeB = new Date(b.version).getTime() || 0;
        if (timeB !== timeA) return timeB - timeA;
        return (b.id || 0) - (a.id || 0);
    });

    if (listaAProcesar.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6">No hay entregables en ${activeTab} ${activeSubfolder !== "TODAS" ? `(${activeSubfolder.replace(/_/g, " ")})` : ''}.</td></tr>`;
        return;
    }

    const esAdminLote = currentUser && (
        currentUser.cargo.includes("SUPER_ADMIN") ||
        currentUser.cargo.includes("BIM Manager") ||
        currentUser.cargo.includes("Director General")
    );
    const esModeladorOSuperAdmin = currentUser && (
        currentUser.cargo.includes("MODELADOR") ||
        currentUser.cargo.includes("SUPER_ADMIN") ||
        currentUser.cargo.includes("BIM Manager") ||
        currentUser.cargo.includes("Director General")
    );
    const permiteLote = currentUser && currentUser.cargo !== "CLIENTE" && (
        activeTab === "01_WIP" ||
        activeTab === "02_SHARED" ||
        (activeTab === "03_PUBLISHED" && esAdminLote)
    );
    const estadoDestinoDefault = (activeTab === "01_WIP") ? "02_SHARED" : "03_PUBLISHED";

    const puedeArchivar = currentUser && (
        currentUser.cargo.includes("SUPER_ADMIN") || 
        currentUser.cargo.includes("BIM Manager") || 
        currentUser.cargo.includes("Director General") ||
        currentUser.cargo.includes("REVISOR")
    );

    listaAProcesar.forEach(f => {
        const nombreCompleto = f.archivo_nombre || "";
        const parts = nombreCompleto.split("_");
        const esValidoISO = parts.length >= 6;
        const tipoISO = esValidoISO ? parts[3].toUpperCase() : "";
        const esInformeInmutable = (tipoISO === "REP") || nombreCompleto.toUpperCase().includes("_REP_");
        const esHistorico = activeTab === "04_ARCHIVED" || nombreCompleto.includes("_RETIRED_") || nombreCompleto.includes("_OLD_");
        const disciplina = esValidoISO ? parts[4] : (esHistorico ? "HISTÓRICO" : "SIN_FORMATO");
        const estadoISO = esValidoISO
            ? parts[5].split(".")[0]
            : (nombreCompleto.includes("_RETIRED_") ? "RETIRED" : (nombreCompleto.includes("_OLD_") ? "OLD" : activeTab));
        const ext = nombreCompleto.split('.').pop().toLowerCase();
        const esVisualizable = ["pdf", "png", "jpg", "jpeg", "webp", "html", "htm", "mp4", "webm", "mov", "ifc"].includes(ext);
        const fechaUltimaModificacion = f.version || "N/A";
        const isChecked = selectedFilesForBatch.has(nombreCompleto);

        if (activeTab === "04_ARCHIVED") {
            tbody.innerHTML += `
                <tr style="opacity: 0.85;">
                    <td style="width:36px; text-align:center; color:#64748b;">—</td>
                    <td style="font-size:0.85rem;">${nombreCompleto}</td>
                    <td><strong>${disciplina}</strong></td>
                    <td><span class="badge" style="background:#64748b;">${estadoISO}</span></td>
                    <td><small style="color:var(--text-muted); font-size:0.75rem;">${fechaUltimaModificacion}</small></td>
                    <td>
                        ${esVisualizable ? `<button class="btn-secondary" style="font-size:0.75rem; padding:0.25rem 0.5rem;" onclick="openViewerModal('${f.drive_file_url}', '${nombreCompleto}')">Ver</button>` : ''}
                        <a href="${f.drive_file_url}" target="_blank" class="btn-primary" style="text-decoration:none; font-size: 0.75rem; padding: 0.25rem 0.5rem;">Descargar</a>
                    </td>
                </tr>
            `;
            return;
        }

        // Documentos REP: inmutables, sin checkbox de lote, sin Promover ni Archivar
        let celdaCheckbox = `<td style="width:36px; text-align:center;">${esInformeInmutable ? '🔒' : '—'}</td>`;
        if (permiteLote && !esInformeInmutable) {
            celdaCheckbox = `
                <td style="width:36px; text-align:center;">
                    <input 
                        type="checkbox" 
                        class="batch-checkbox-row" 
                        data-nombre="${nombreCompleto}" 
                        data-origen="${activeTab}" 
                        data-destino="${estadoDestinoDefault}"
                        ${isChecked ? 'checked' : ''} 
                        onchange="alternarSeleccionFila('${nombreCompleto}', '${activeTab}', '${estadoDestinoDefault}')"
                        style="cursor:pointer;"
                    >
                </td>
            `;
        }

        let botonPromocion = "";
        let botonArchivar = "";
        let botonesRespuestaRep = "";

        if (esInformeInmutable) {
            if (esModeladorOSuperAdmin) {
                botonesRespuestaRep += `<button class="btn-secondary" style="font-size:0.72rem; padding:0.25rem 0.5rem; border-color:#10b981; color:#10b981;" onclick="abrirRespuestaConSolucionREP('${nombreCompleto}')" title="Emitir nuevo informe PDF con captura de la solución">📸 Responder</button>`;
            }
            if (esAdminLote) {
                const payloadEscalar = encodeURIComponent(JSON.stringify({
                    logId: f.id,
                    asunto: `Escalamiento desde ${nombreCompleto}`,
                    detalle: `Informe de observaciones inmutable (${nombreCompleto})`,
                    enlaceReporte: f.drive_file_url || "",
                    fecha: fechaUltimaModificacion
                }));
                botonesRespuestaRep += ` <button class="btn-secondary" style="font-size:0.72rem; padding:0.25rem 0.5rem; border-color:#d97706; color:#fbbf24;" onclick="escalarObservacionAOrdenCambio('${payloadEscalar}')" title="Escalar este requerimiento a Orden de Cambio">⚠️ OC</button>`;
            }
        } else if (currentUser && currentUser.cargo !== "CLIENTE") {
            if (activeTab === "01_WIP" && (currentUser.cargo.includes("MODELADOR") || currentUser.cargo.includes("SUPER_ADMIN") || currentUser.cargo.includes("BIM Manager"))) {
                botonPromocion = `<button class="btn-secondary" style="font-size:0.75rem; padding:0.25rem 0.5rem;" onclick="promoverArchivo('${nombreCompleto}', '01_WIP', '02_SHARED')">Promover a SHARED</button>`;
            } else if (activeTab === "02_SHARED" && (currentUser.cargo.includes("REVISOR") || currentUser.cargo.includes("SUPER_ADMIN") || currentUser.cargo.includes("BIM Manager"))) {
                botonPromocion = `<button class="btn-secondary" style="font-size:0.75rem; padding:0.25rem 0.5rem; background:#10b981; color:#fff;" onclick="promoverArchivo('${nombreCompleto}', '02_SHARED', '03_PUBLISHED')">Publicar a Cliente</button>`;
            }

            if (puedeArchivar && (activeTab === "02_SHARED" || activeTab === "03_PUBLISHED")) {
                botonArchivar = `<button class="btn-secondary" style="font-size:0.75rem; padding:0.25rem 0.5rem; background:#334155; color:#cbd5e1; border-color:#475569;" onclick="archivarEntregableDirecto('${nombreCompleto}', '${activeTab}')">📦 Archivar</button>`;
            }
        }

        if (esValidoISO || ext === "html") {
            tbody.innerHTML += `
                <tr>
                    ${celdaCheckbox}
                    <td style="font-size:0.85rem;">${nombreCompleto} ${esInformeInmutable ? '<span class="badge" style="background:#d97706; color:#fff; margin-left:4px;">Inmutable</span>' : ''}</td>
                    <td><strong>${disciplina}</strong></td>
                    <td><span class="badge">${estadoISO}</span></td>
                    <td><small style="color:var(--text-muted); font-size:0.75rem;">${fechaUltimaModificacion}</small></td>
                    <td>
                        ${esVisualizable ? `<button class="btn-secondary" style="font-size:0.75rem; padding:0.25rem 0.5rem;" onclick="openViewerModal('${f.drive_file_url}', '${nombreCompleto}')">Ver</button>` : ''}
                        <a href="${f.drive_file_url}" target="_blank" class="btn-primary" style="text-decoration:none; font-size: 0.75rem; padding: 0.25rem 0.5rem;">Descargar</a>
                        ${botonPromocion}
                        ${botonArchivar}
                        ${botonesRespuestaRep}
                    </td>
                </tr>
            `;
        } else {
            tbody.innerHTML += `
                <tr style="background-color: rgba(239, 68, 68, 0.05);">
                    <td style="width:36px; text-align:center;">—</td>
                    <td style="color: #ef4444; font-size:0.85rem;">${nombreCompleto}</td>
                    <td><strong style="color: #ef4444;">${disciplina}</strong></td>
                    <td><span class="badge" style="background: #ef4444;">NO_CONFORME</span></td>
                    <td><small style="color:#ef4444; font-size:0.75rem;">${fechaUltimaModificacion}</small></td>
                    <td><small style="color: #ef4444;">⚠️ Renombrar bajo ISO 19650</small></td>
                </tr>
            `;
        }
    });

    filtrarTablaEntregablesLocal();
    actualizarBarraAccionesPorLote();
}

// ==============================================================================
// ASISTENTE DE CREACIÓN DE PROYECTO + BEP/TIDP + PERMISOS UNIFICADOS
// ==============================================================================
let wizardCurrentStep = 1;
let wizardTidpRows = [];
let wizardTeamList = [];
let wizardDirectoryUsersCache = [];

const PLANTILLAS_BEP_PRESETS = {
    "ViviendaRural": {
        coordenadas: "MAGNA-SIRGAS / Origen Nacional (EPSG:9377)",
        unidades: "Metros (m) — Precisión 0.001",
        lod: "LOD 350 (ARQ) / LOD 200-300 (Coordinación Espacial EST/MEP)",
        clash: "10 mm críticas / 25 mm menores",
        software: "Revit, AutoCAD, IFC 2x3 / IFC 4",
        niveles: "SB1, ZZ, 01, 02, RF",
        rondas: 2,
        alcance: "Diseño arquitectónico paramétrico, predimensionamiento estructural espacial, ruteo tridimensional hidrosanitario/pluvial y distribución de salidas eléctricas bajo ISO 19650-2.",
        hitos: [
            { fase: "Hito 1: Esquema Básico", sufijoIso: "INNO_ZZ_PL_ARQ", desc: "Plantas preliminares y volumetría base", meta: "02_SHARED", diaPct: 0.30, disc: "ARQ" },
            { fase: "Hito 2: Coordinación 3D", sufijoIso: "INNO_ZZ_M3_ARQ", desc: "Modelo OpenBIM (.ifc) coordinado ARQ + EST + MEP", meta: "03_PUBLISHED", diaPct: 0.65, disc: "ARQ" },
            { fase: "Hito 2: Coordinación 3D", sufijoIso: "INNO_ZZ_IM_ARQ", desc: "Renders exteriores e interiores de validación volumétrica", meta: "03_PUBLISHED", diaPct: 0.65, disc: "ARQ" },
            { fase: "Hito 3: Entrega Ejecutiva", sufijoIso: "INNO_ZZ_PL_ARQ", desc: "Expediente planimétrico ejecutivo (Plantas, Cortes, Fachadas)", meta: "03_PUBLISHED", diaPct: 0.92, disc: "ARQ" },
            { fase: "Hito 3: Entrega Ejecutiva", sufijoIso: "INNO_ZZ_PL_MEP", desc: "Esquemas isométricos y plantas hidrosanitarias/eléctricas", meta: "03_PUBLISHED", diaPct: 0.92, disc: "MEP" },
            { fase: "Hito 3: Cierre Contractual", sufijoIso: "INNO_ZZ_ACT_CLI", desc: "Acta de Recibo a Satisfacción y Certificado de Bitácora", meta: "03_PUBLISHED", diaPct: 1.00, disc: "COOR" }
        ]
    },
    "EdificioResidencial": {
        coordenadas: "MAGNA-SIRGAS / Origen Nacional (EPSG:9377)",
        unidades: "Metros (m) — Precisión 0.001",
        lod: "LOD 350 — Documentación Ejecutiva y Coordinación Multidisciplinar",
        clash: "10 mm críticas / 20 mm menores",
        software: "Revit, Civil 3D, Navisworks, IFC 4",
        niveles: "SB1, ZZ, 01, 02, 03, 04, RF",
        rondas: 2,
        alcance: "Modelado federado multidisciplinar (ARQ, EST, MEP), detección de interferencias y extracción de planimetría contractual bajo ISO 19650-2.",
        hitos: [
            { fase: "Fase 1: Anteproyecto", sufijoIso: "INNO_ZZ_M3_ARQ", desc: "Modelo arquitectónico de implantación y cabida", meta: "02_SHARED", diaPct: 0.25, disc: "ARQ" },
            { fase: "Fase 2: Coordinación BIM", sufijoIso: "INNO_ZZ_M3_EST", desc: "Modelo estructural coordinado con arquitectura", meta: "02_SHARED", diaPct: 0.55, disc: "EST" },
            { fase: "Fase 2: Coordinación BIM", sufijoIso: "INNO_ZZ_M3_MEP", desc: "Modelo de redes hidrosanitarias, eléctricas y PCI", meta: "02_SHARED", diaPct: 0.65, disc: "MEP" },
            { fase: "Fase 2: Coordinación BIM", sufijoIso: "INNO_ZZ_INF_COOR", desc: "Informe de detección de interferencias (Clash Detection)", meta: "02_SHARED", diaPct: 0.70, disc: "COOR" },
            { fase: "Fase 3: Proyecto Ejecutivo", sufijoIso: "INNO_ZZ_PL_ARQ", desc: "Planos arquitectónicos ejecutivos aprobados", meta: "03_PUBLISHED", diaPct: 0.95, disc: "ARQ" },
            { fase: "Fase 3: Cierre Contractual", sufijoIso: "INNO_ZZ_ACT_CLI", desc: "Acta de Recibo a Satisfacción y cierre de hito", meta: "03_PUBLISHED", diaPct: 1.00, disc: "COOR" }
        ]
    },
    "InfraestructuraVial": {
        coordenadas: "MAGNA-SIRGAS / Origen Nacional (EPSG:9377)",
        unidades: "Metros (m) — Precisión 0.001",
        lod: "LOD 300 — Diseño Geométrico Vial y Obras Hidráulicas",
        clash: "25 mm redes subterráneas / estructuras",
        software: "AutoCAD Civil 3D, InfraWorks, IFC 4x3",
        niveles: "ZZ, EXT",
        rondas: 2,
        alcance: "Modelado CIM de corredor vial, superficie topográfica, secciones transversales, obras de drenaje y señalización bajo ISO 19650.",
        hitos: [
            { fase: "Hito 1: Topografía y Trazado", sufijoIso: "INNO_EXT_PL_CIV", desc: "Planta perfil y diseño geométrico preliminar", meta: "02_SHARED", diaPct: 0.35, disc: "CIV" },
            { fase: "Hito 2: Modelo Corredor CIM", sufijoIso: "INNO_EXT_M3_CIV", desc: "Modelo 3D de corredor vial y obras de arte", meta: "03_PUBLISHED", diaPct: 0.75, disc: "CIV" },
            { fase: "Hito 3: Dossier Final Vial", sufijoIso: "INNO_EXT_MEM_CIV", desc: "Memorias de diseño geométrico, carteras y planos", meta: "03_PUBLISHED", diaPct: 0.95, disc: "CIV" },
            { fase: "Hito 3: Cierre Contractual", sufijoIso: "INNO_ZZ_ACT_CLI", desc: "Acta de Recibo a Satisfacción", meta: "03_PUBLISHED", diaPct: 1.00, disc: "COOR" }
        ]
    },
    "EquipamientoEducativo": {
        coordenadas: "MAGNA-SIRGAS / Origen Nacional (EPSG:9377)",
        unidades: "Metros (m) — Precisión 0.001",
        lod: "LOD 350 — Normativa NTC 4595 / NSR-10",
        clash: "10 mm críticas / 20 mm menores",
        software: "Revit, Civil 3D, IFC 4",
        niveles: "ZZ, 01, 02, RF, EXT",
        rondas: 2,
        alcance: "Estructuración BIM de equipamiento institucional/educativo con coordinación arquitectónica, estructural y redes técnicas.",
        hitos: [
            { fase: "Hito 1: Implantación y Cabida", sufijoIso: "INNO_ZZ_PL_ARQ", desc: "Implantación general y zonificación normativa", meta: "02_SHARED", diaPct: 0.30, disc: "ARQ" },
            { fase: "Hito 2: Coordinación Técnica", sufijoIso: "INNO_ZZ_M3_ARQ", desc: "Modelo BIM coordinado multidisciplinar", meta: "03_PUBLISHED", diaPct: 0.70, disc: "ARQ" },
            { fase: "Hito 3: Entrega Contractual", sufijoIso: "INNO_ZZ_PL_ARQ", desc: "Planos ejecutivos y memorias técnicas", meta: "03_PUBLISHED", diaPct: 0.95, disc: "ARQ" },
            { fase: "Hito 3: Cierre Contractual", sufijoIso: "INNO_ZZ_ACT_CLI", desc: "Acta de Recibo a Satisfacción", meta: "03_PUBLISHED", diaPct: 1.00, disc: "COOR" }
        ]
    },
    "Remodelacion": {
        coordenadas: "Coordenadas Locales de Proyecto / Levantamiento Existente",
        unidades: "Metros (m) — Precisión 0.001",
        lod: "LOD 300 — Estado Existente, Demolición y Obra Nueva",
        clash: "10 mm elementos existentes vs nuevos",
        software: "Revit, AutoCAD, IFC 2x3 / IFC 4",
        niveles: "ZZ, 01, 02",
        rondas: 2,
        alcance: "Levantamiento BIM de estado existente, fases de intervención y planimetría de adecuación arquitectónica.",
        hitos: [
            { fase: "Hito 1: Levantamiento Existente", sufijoIso: "INNO_ZZ_M3_ARQ", desc: "Modelo estado actual y propuesta de intervención", meta: "02_SHARED", diaPct: 0.40, disc: "ARQ" },
            { fase: "Hito 2: Planimetría de Obra", sufijoIso: "INNO_ZZ_PL_ARQ", desc: "Planos de demolición, obra nueva y detalles", meta: "03_PUBLISHED", diaPct: 0.90, disc: "ARQ" },
            { fase: "Hito 3: Cierre Contractual", sufijoIso: "INNO_ZZ_ACT_CLI", desc: "Acta de Recibo a Satisfacción", meta: "03_PUBLISHED", diaPct: 1.00, disc: "COOR" }
        ]
    }
};

window.PLANTILLAS_BEP_PRESETS = PLANTILLAS_BEP_PRESETS;

function sumarDiasIsoFecha(fechaBaseStr, dias) {
    const base = fechaBaseStr ? new Date(fechaBaseStr + "T12:00:00") : new Date();
    base.setDate(base.getDate() + Math.max(1, Math.round(dias)));
    return base.toISOString().split("T")[0];
}

function irAPasoProyecto(step) {
    wizardCurrentStep = step;
    document.querySelectorAll(".wizard-step-btn").forEach(btn => {
        btn.classList.toggle("active", parseInt(btn.dataset.step, 10) === step);
    });
    document.querySelectorAll(".wizard-step-panel").forEach((panel, idx) => {
        panel.classList.toggle("active", idx + 1 === step);
    });

    const btnPrev = document.getElementById("btnWizardPrev");
    const btnNext = document.getElementById("btnWizardNext");
    const btnSub = document.getElementById("btnWizardSubmit");

    if (btnPrev) btnPrev.style.display = step > 1 ? "inline-block" : "none";
    if (btnNext) btnNext.style.display = step < 4 ? "inline-block" : "none";
    if (btnSub) btnSub.style.display = step === 4 ? "inline-block" : "none";

    if (step === 3) renderizarTablaTidpWizard();
    if (step === 4) renderizarTablaEquipoWizard();
}

function navegarPasoProyecto(delta) {
    if (delta > 0 && wizardCurrentStep === 1) {
        const cliente = document.getElementById("clienteProj")?.value.trim() || "";
        const ubic = obtenerValorCampo("ubicacionSelect", "ubicacionOtherInput");
        const tipo = obtenerValorCampo("tipoSelect", "tipoOtherInput");
        if (!esValidoTextoCampo(cliente) || !ubic || !tipo) {
            alert("⚠️ Complete Cliente, Ubicación y Tipo de Obra en el Paso 1 antes de continuar.");
            return;
        }
    }
    const nextStep = Math.min(4, Math.max(1, wizardCurrentStep + delta));
    irAPasoProyecto(nextStep);
}

function aplicarPlantillaBepAlFormulario(tipoSeleccionado) {
    const codigo = document.getElementById("codigoProj")?.value.trim() || "PRY2026-001";
    const fechaIni = document.getElementById("bepFechaInicio")?.value || new Date().toISOString().split("T")[0];
    const plazoTotal = parseInt(document.getElementById("bepPlazoDias")?.value || "30", 10) || 30;

    if (tipoSeleccionado === "Personalizado") {
        wizardTidpRows = [];
        renderizarTablaTidpWizard();
        return;
    }

    const preset = PLANTILLAS_BEP_PRESETS[tipoSeleccionado] || PLANTILLAS_BEP_PRESETS["EdificioResidencial"];

    if (document.getElementById("bepCoordenadas")) document.getElementById("bepCoordenadas").value = preset.coordenadas;
    if (document.getElementById("bepUnidades")) document.getElementById("bepUnidades").value = preset.unidades;
    if (document.getElementById("bepLod")) document.getElementById("bepLod").value = preset.lod;
    if (document.getElementById("bepClash")) document.getElementById("bepClash").value = preset.clash;
    if (document.getElementById("bepSoftware")) document.getElementById("bepSoftware").value = preset.software;
    if (document.getElementById("bepNiveles")) document.getElementById("bepNiveles").value = preset.niveles;
    if (document.getElementById("bepRondasMax")) document.getElementById("bepRondasMax").value = preset.rondas;
    if (document.getElementById("bepAlcance")) document.getElementById("bepAlcance").value = preset.alcance;

    wizardTidpRows = preset.hitos.map(h => ({
        activo: true,
        fase_hito: h.fase,
        raiz_iso_esperada: `${codigo}_${h.sufijoIso}`,
        descripcion_entregable: h.desc,
        disciplina: h.disc || "ARQ",
        contenedor_meta: h.meta,
        diaPct: h.diaPct,
        fecha_pactada: sumarDiasIsoFecha(fechaIni, Math.round(plazoTotal * h.diaPct))
    }));

    renderizarTablaTidpWizard();
}

function recalcularFechasPlantillaTidp() {
    const fechaIni = document.getElementById("bepFechaInicio")?.value || new Date().toISOString().split("T")[0];
    const plazoTotal = parseInt(document.getElementById("bepPlazoDias")?.value || "30", 10) || 30;
    wizardTidpRows.forEach(row => {
        if (row.diaPct) {
            row.fecha_pactada = sumarDiasIsoFecha(fechaIni, Math.round(plazoTotal * row.diaPct));
        }
    });
    renderizarTablaTidpWizard();
}

function renderizarTablaTidpWizard() {
    const tbody = document.getElementById("tidpWizardTableBody");
    if (!tbody) return;

    if (wizardTidpRows.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:#64748b; padding:12px;">Sin hitos cargados. Pulse "➕ Añadir Hito Manual" para configurar entregas.</td></tr>`;
        return;
    }

    tbody.innerHTML = "";
    wizardTidpRows.forEach((r, idx) => {
        tbody.innerHTML += `
            <tr style="border-bottom:1px solid #1e293b; opacity:${r.activo ? '1' : '0.45'};">
                <td style="padding:5px; text-align:center;">
                    <input type="checkbox" ${r.activo ? "checked" : ""} onchange="wizardTidpRows[${idx}].activo = this.checked; renderizarTablaTidpWizard();">
                </td>
                <td style="padding:5px;">
                    <input type="text" value="${r.fase_hito}" onchange="wizardTidpRows[${idx}].fase_hito = this.value" style="font-size:0.72rem; padding:4px; width:125px;">
                </td>
                <td style="padding:5px;">
                    <input type="text" value="${r.raiz_iso_esperada}" onchange="wizardTidpRows[${idx}].raiz_iso_esperada = this.value.toUpperCase()" style="font-size:0.72rem; padding:4px; width:165px; color:#38bdf8; font-weight:bold;">
                </td>
                <td style="padding:5px;">
                    <input type="text" value="${r.descripcion_entregable}" onchange="wizardTidpRows[${idx}].descripcion_entregable = this.value" style="font-size:0.72rem; padding:4px; width:170px;">
                </td>
                <td style="padding:5px;">
                    <select onchange="wizardTidpRows[${idx}].contenedor_meta = this.value" style="font-size:0.72rem; padding:4px;">
                        <option value="02_SHARED" ${r.contenedor_meta === "02_SHARED" ? "selected" : ""}>SHARED</option>
                        <option value="03_PUBLISHED" ${r.contenedor_meta === "03_PUBLISHED" ? "selected" : ""}>PUBLISHED</option>
                    </select>
                </td>
                <td style="padding:5px;">
                    <input type="date" value="${r.fecha_pactada}" onchange="wizardTidpRows[${idx}].fecha_pactada = this.value" style="font-size:0.72rem; padding:4px;">
                </td>
                <td style="padding:5px; text-align:center;">
                    <button type="button" onclick="wizardTidpRows.splice(${idx}, 1); renderizarTablaTidpWizard();" style="background:none; border:none; color:#ef4444; cursor:pointer;">🗑️</button>
                </td>
            </tr>
        `;
    });
}

function agregarFilaTidpWizard() {
    const codigo = document.getElementById("codigoProj")?.value.trim() || "PRY2026-001";
    const fechaIni = document.getElementById("bepFechaInicio")?.value || new Date().toISOString().split("T")[0];
    const plazoTotal = parseInt(document.getElementById("bepPlazoDias")?.value || "30", 10) || 30;

    wizardTidpRows.push({
        activo: true,
        fase_hito: `Hito ${wizardTidpRows.length + 1}: Entrega Técnica`,
        raiz_iso_esperada: `${codigo}_INNO_ZZ_PL_ARQ`,
        descripcion_entregable: "Entregable contractual programado",
        disciplina: "ARQ",
        contenedor_meta: "03_PUBLISHED",
        fecha_pactada: sumarDiasIsoFecha(fechaIni, plazoTotal)
    });
    renderizarTablaTidpWizard();
}

function limpiarTablaTidpWizard() {
    wizardTidpRows = [];
    renderizarTablaTidpWizard();
}

async function cargarDirectorioUsuariosParaWizard() {
    const select = document.getElementById("wizardExistingUserSelect");
    if (!select) return;

    const { data: users } = await supabaseClient
        .from("usuarios")
        .select("id, nombre_completo, email, empresa, cargo")
        .order("nombre_completo", { ascending: true });

    wizardDirectoryUsersCache = users || [];
    select.innerHTML = '<option value="">-- Seleccionar usuario existente en CDE --</option>';
    wizardDirectoryUsersCache.forEach(u => {
        select.innerHTML += `<option value="${u.email}">${u.nombre_completo} (${u.email}) — ${u.empresa || 'Particular'}</option>`;
    });
}

function vincularUsuarioExistenteWizard() {
    const select = document.getElementById("wizardExistingUserSelect");
    const roleSelect = document.getElementById("wizardExistingUserRole");
    if (!select || !select.value) return;

    const email = select.value.toLowerCase();
    const rol = roleSelect ? roleSelect.value : "CLIENTE";
    const uObj = wizardDirectoryUsersCache.find(u => (u.email || "").toLowerCase() === email);
    if (!uObj) return;

    const idxExistente = wizardTeamList.findIndex(item => item.email === email);
    if (idxExistente >= 0) {
        wizardTeamList[idxExistente].rol = rol;
    } else {
        wizardTeamList.push({
            nombre_completo: uObj.nombre_completo,
            email: email,
            empresa: uObj.empresa || "Particular",
            rol: rol,
            esTitular: false
        });
    }
    select.value = "";
    renderizarTablaEquipoWizard();
}

function agregarNuevoUsuarioWizard() {
    const nombre = document.getElementById("wizNewUserName")?.value.trim() || "";
    const email = document.getElementById("wizNewUserEmail")?.value.trim().toLowerCase() || "";
    const empresa = document.getElementById("wizNewUserCompany")?.value.trim() || "Particular";
    const rol = document.getElementById("wizNewUserRole")?.value || "CLIENTE";

    if (!nombre || !email || !email.includes("@")) {
        alert("⚠️ Ingrese nombre completo y un correo electrónico válido para habilitar su acceso OTP.");
        return;
    }

    const idxExistente = wizardTeamList.findIndex(item => item.email === email);
    if (idxExistente >= 0) {
        wizardTeamList[idxExistente] = { nombre_completo: nombre, email, empresa, rol, esTitular: wizardTeamList[idxExistente].esTitular };
    } else {
        wizardTeamList.push({ nombre_completo: nombre, email, empresa, rol, esTitular: false });
    }

    document.getElementById("wizNewUserName").value = "";
    document.getElementById("wizNewUserEmail").value = "";
    document.getElementById("wizNewUserCompany").value = "";
    renderizarTablaEquipoWizard();
}

function obtenerEtiquetaContenedoresPorRol(rol) {
    if (rol === "SUPER_ADMIN") return "WIP · SHARED · PUBLISHED · ARCHIVED";
    if (rol === "MODELADOR") return "01_WIP · 02_SHARED";
    if (rol === "REVISOR_EXTERNO") return "02_SHARED · 03_PUBLISHED";
    return "03_PUBLISHED (Consulta y Firma)";
}

function renderizarTablaEquipoWizard() {
    const tbody = document.getElementById("wizardTeamTableBody");
    if (!tbody) return;

    tbody.innerHTML = "";
    wizardTeamList.forEach((m, idx) => {
        tbody.innerHTML += `
            <tr style="border-bottom:1px solid #1e293b;">
                <td style="padding:5px; font-weight:bold; color:#f8fafc;">${m.nombre_completo}</td>
                <td style="padding:5px; color:#38bdf8;">${m.email}</td>
                <td style="padding:5px; color:#cbd5e1;">${m.empresa}</td>
                <td style="padding:5px;"><span class="badge">${m.rol}</span></td>
                <td style="padding:5px; font-size:0.68rem; color:#10b981;">${obtenerEtiquetaContenedoresPorRol(m.rol)}</td>
                <td style="padding:5px; text-align:center;">
                    ${m.esTitular ? '<small style="color:#d97706;">Titular</small>' : `<button type="button" onclick="wizardTeamList.splice(${idx}, 1); renderizarTablaEquipoWizard();" style="background:none; border:none; color:#ef4444; cursor:pointer;">🗑️</button>`}
                </td>
            </tr>
        `;
    });
}

async function asignarPermisosListaUsuarios(proyectoId, listaParticipantes) {
    for (const p of listaParticipantes) {
        const email = p.email.trim().toLowerCase();
        const rol = p.rol;
        const permisoWip = (rol === "MODELADOR" || rol === "SUPER_ADMIN");
        const permisoShared = (rol === "MODELADOR" || rol === "REVISOR_EXTERNO" || rol === "SUPER_ADMIN");
        const permisoPublished = (rol === "CLIENTE" || rol === "REVISOR_EXTERNO" || rol === "SUPER_ADMIN");

        let { data: usuarioData } = await supabaseClient
            .from("usuarios")
            .select("*")
            .eq("email", email)
            .single();

        if (!usuarioData) {
            const { data: nuevoUsuario, error: errInsU } = await supabaseClient
                .from("usuarios")
                .insert([{
                    nombre_completo: p.nombre_completo,
                    email: email,
                    empresa: p.empresa || "Particular",
                    cargo: rol
                }])
                .select();
            if (errInsU) throw errInsU;
            usuarioData = nuevoUsuario[0];
        } else if (!p.esTitular) {
            await supabaseClient
                .from("usuarios")
                .update({
                    nombre_completo: p.nombre_completo,
                    empresa: p.empresa || usuarioData.empresa || "Particular"
                })
                .eq("id", usuarioData.id);
        }

        const { data: permExistente } = await supabaseClient
            .from("permisos_proyecto")
            .select("id")
            .eq("usuario_id", usuarioData.id)
            .eq("proyecto_id", proyectoId)
            .single();

        if (permExistente) {
            await supabaseClient
                .from("permisos_proyecto")
                .update({
                    rol: rol,
                    permiso_wip: permisoWip,
                    permiso_shared: permisoShared,
                    permiso_published: permisoPublished
                })
                .eq("id", permExistente.id);
        } else {
            await supabaseClient
                .from("permisos_proyecto")
                .insert([{
                    usuario_id: usuarioData.id,
                    proyecto_id: proyectoId,
                    rol: rol,
                    permiso_wip: permisoWip,
                    permiso_shared: permisoShared,
                    permiso_published: permisoPublished
                }]);
        }
    }
}

async function prepareAndOpenProjectModal() {
    registrarAperturaModalEnHistorial("projectModal");
    const yearCurrent = new Date().getFullYear();
    const prefix = `PRY${yearCurrent}`;

    const { data: proyectos } = await supabaseClient.from("proyectos").select("codigo_proyecto");
    let maxNum = 0;
    if (proyectos && proyectos.length > 0) {
        proyectos.forEach(p => {
            if (p.codigo_proyecto && p.codigo_proyecto.startsWith(prefix)) {
                const parts = p.codigo_proyecto.split("-");
                if (parts.length > 1) {
                    const num = parseInt(parts[1], 10);
                    if (!isNaN(num) && num > maxNum) maxNum = num;
                }
            }
        });
    }

    const nextNum = String(maxNum + 1).padStart(3, '0');
    const autoCode = `${prefix}-${nextNum}`;
    const inputCodigo = document.getElementById("codigoProj");
    if (inputCodigo) {
        inputCodigo.value = autoCode;
        inputCodigo.readOnly = true;
    }

    const inputFechaIni = document.getElementById("bepFechaInicio");
    if (inputFechaIni && !inputFechaIni.value) {
        inputFechaIni.value = new Date().toISOString().split("T")[0];
    }

    wizardTeamList = [];
    if (currentUser) {
        wizardTeamList.push({
            nombre_completo: currentUser.nombre_completo,
            email: currentUser.email.toLowerCase(),
            empresa: currentUser.empresa || "InnovArqZ Soluciones Integrales",
            rol: "SUPER_ADMIN",
            esTitular: true
        });
    }

    await cargarDirectorioUsuariosParaWizard();
    irAPasoProyecto(1);

    const modal = document.getElementById("projectModal");
    if (modal) {
        modal.style.display = "flex";
        modal.classList.remove("modal-hidden");
        modal.classList.add("modal-overlay");
    }
}

function setupDropdownWithOther(selectId, otherInputId) {
    const select = document.getElementById(selectId);
    const otherInput = document.getElementById(otherInputId);
    if (!select || !otherInput) return;

    select.addEventListener("change", (e) => {
        if (e.target.value === "OTRO") {
            otherInput.style.display = "block";
            otherInput.required = true;
        } else {
            otherInput.style.display = "none";
            otherInput.required = false;
            otherInput.value = "";
        }

        if (selectId === "tipoSelect" && e.target.value && e.target.value !== "OTRO") {
            aplicarPlantillaBepAlFormulario(e.target.value);
        }
    });
}

function obtenerValorCampo(selectId, otherInputId) {
    const select = document.getElementById(selectId);
    if (!select) return "";
    if (select.value === "OTRO") {
        const otherInput = document.getElementById(otherInputId);
        return otherInput ? otherInput.value.trim() : "";
    }
    return select.value;
}

function esValidoTextoCampo(val) {
    return !(!val || val.length < 3 || /^\d+$/.test(val));
}

async function handleCreateProject(e) {
    e.preventDefault();
    const btnSubmit = document.getElementById("btnWizardSubmit");
    if (btnSubmit && btnSubmit.disabled) return;

    const codigo = document.getElementById("codigoProj").value.trim();
    const cliente = document.getElementById("clienteProj").value.trim();
    const ubicacion = obtenerValorCampo("ubicacionSelect", "ubicacionOtherInput");
    const tipoObra = obtenerValorCampo("tipoSelect", "tipoOtherInput");

    if (!esValidoTextoCampo(cliente)) {
        alert("⚠️ El cliente ingresado no es válido.");
        irAPasoProyecto(1);
        return;
    }

    if (btnSubmit) btnSubmit.disabled = true;

    try {
        mostrarProgresoCircular(20, `1/4 Creando estructura ISO 19650 en Drive para ${codigo}...`);
        const payload = {
            accion: "CREAR_PROYECTO",
            codigo_proyecto: codigo,
            cliente: cliente.replace(/\s+/g, ''),
            ubicacion: ubicacion.replace(/\s+/g, ''),
            tipo_obra: tipoObra.replace(/\s+/g, '')
        };

        const res = await fetch(WEBHOOK_APPS_SCRIPT, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify(payload)
        });
        const responseData = await res.json();
        if (responseData.status !== "success") {
            throw new Error(responseData.message || "Error al crear estructura en Drive.");
        }

        const { data: proyectoRow, error: errProy } = await supabaseClient
            .from("proyectos")
            .select("*")
            .eq("codigo_proyecto", codigo)
            .single();

        if (errProy || !proyectoRow) {
            throw new Error("El proyecto se creó en Drive pero no se pudo recuperar su ID en Supabase.");
        }

        const proyectoId = proyectoRow.id;

        mostrarProgresoCircular(42, "2/4 Guardando parámetros del Plan de Ejecución BIM (BEP)...");
        const nivelesArray = (document.getElementById("bepNiveles")?.value || "ZZ, 01, RF")
            .split(",")
            .map(s => s.trim().toUpperCase())
            .filter(Boolean);

        const bepData = {
            proyecto_id: proyectoId,
            version_bep: "A1",
            plantilla_tipo: tipoObra,
            sistema_coordenadas: document.getElementById("bepCoordenadas")?.value.trim() || "MAGNA-SIRGAS / Origen Nacional (EPSG:9377)",
            unidades_modelado: document.getElementById("bepUnidades")?.value.trim() || "Metros (m) — Precisión 0.001",
            lod_objetivo: document.getElementById("bepLod")?.value.trim() || "LOD 300 / LOD 350",
            tolerancia_clash: document.getElementById("bepClash")?.value.trim() || "10 mm críticas / 25 mm menores",
            software_autorizado: document.getElementById("bepSoftware")?.value.trim() || "Revit, AutoCAD, Civil 3D, IFC 2x3 / IFC 4",
            niveles_oficiales: nivelesArray,
            alcance_general: document.getElementById("bepAlcance")?.value.trim() || "",
            rondas_ajuste_max: parseInt(document.getElementById("bepRondasMax")?.value || "2", 10) || 2
        };

        await supabaseClient.from("project_bep").upsert([bepData], { onConflict: "proyecto_id" });

        mostrarProgresoCircular(60, "3/4 Configurando cronograma de hitos (TIDP)...");
        const hitosActivos = wizardTidpRows.filter(h => h.activo && h.raiz_iso_esperada && h.fecha_pactada);
        if (hitosActivos.length > 0) {
            const filasMilestones = hitosActivos.map(h => {
                const partesRaiz = h.raiz_iso_esperada.trim().toUpperCase().split("_");
                const discDetectada = partesRaiz.length >= 5 ? partesRaiz[4] : (h.disciplina || "ARQ");
                return {
                    proyecto_id: proyectoId,
                    fase_hito: h.fase_hito.trim(),
                    descripcion_entregable: h.descripcion_entregable.trim(),
                    raiz_iso_esperada: h.raiz_iso_esperada.trim().toUpperCase(),
                    disciplina: discDetectada,
                    contenedor_meta: h.contenedor_meta || "03_PUBLISHED",
                    fecha_pactada: h.fecha_pactada,
                    fecha_pactada_original: h.fecha_pactada
                };
            });
            await supabaseClient.from("project_milestones").insert(filasMilestones);
        }

        mostrarProgresoCircular(75, "4/4 Activando accesos OTP y permisos del equipo...");
        await asignarPermisosListaUsuarios(proyectoId, wizardTeamList);

        const generarPdfBep = document.getElementById("bepGenerarPdfCheck")?.checked;
        if (generarPdfBep && window.BepGenerator && typeof window.BepGenerator.generarDocumentoBEP === "function") {
            mostrarProgresoCircular(88, "Compilando PDF oficial del BEP en 03_PUBLISHED...");
            const bepPdf = await window.BepGenerator.generarDocumentoBEP({
                proyecto: {
                    codigo_proyecto: codigo,
                    nombre: proyectoRow.nombre,
                    cliente: cliente,
                    ubicacion: ubicacion
                },
                bep: bepData,
                milestones: hitosActivos,
                participantes: wizardTeamList,
                director: currentUser || {}
            });

            const resBepUpload = await fetch(WEBHOOK_APPS_SCRIPT, {
                method: "POST",
                headers: { "Content-Type": "text/plain;charset=utf-8" },
                body: JSON.stringify({
                    accion: "IMPORTAR_LOTE",
                    proyecto_id: proyectoId,
                    codigo_proyecto: codigo,
                    usuario_nombre: currentUser?.nombre_completo || "Director BIM",
                    items: [{
                        nombre_iso: bepPdf.fileName,
                        estado_destino: "03_PUBLISHED",
                        tipo_carga: "DIRECTA",
                        file_base64: bepPdf.base64,
                        mime_type: "application/pdf"
                    }]
                })
            });
            const dataBepUpload = await resBepUpload.json();
            if (dataBepUpload.status === "success") {
                const { data: logBep } = await supabaseClient
                    .from("audit_logs")
                    .select("drive_file_url")
                    .eq("proyecto_id", proyectoId)
                    .eq("archivo_nombre", bepPdf.fileName)
                    .order("id", { ascending: false })
                    .limit(1)
                    .single();
                if (logBep && logBep.drive_file_url) {
                    await supabaseClient
                        .from("project_bep")
                        .update({ url_pdf_bep: logBep.drive_file_url })
                        .eq("proyecto_id", proyectoId);
                }
            }
        }

        mostrarProgresoCircular(100, "¡Proyecto, BEP y Equipo activados!");
        setTimeout(ocultarProgresoCircular, 300);

        closeProjectModal();
        alert(`✅ ¡Proyecto "${proyectoRow.nombre}" creado con éxito!\n• BEP y Cronograma TIDP configurados.\n• ${wizardTeamList.length} participante(s) habilitados con acceso OTP.`);
        await loadProjects();

        const selectProy = document.getElementById("projectSelect");
        if (selectProy) {
            selectProy.value = proyectoId;
            selectProy.dispatchEvent(new Event("change"));
        }
    } catch (err) {
        ocultarProgresoCircular();
        alert("⚠️ Error en creación del proyecto: " + err.message);
    } finally {
        if (btnSubmit) btnSubmit.disabled = false;
    }
}

function closeProjectModal(triggerHistory = true) {
    const modal = document.getElementById("projectModal");
    if (modal) {
        modal.style.display = "none";
        modal.classList.remove("modal-overlay");
        modal.classList.add("modal-hidden");
    }
    modalActivoId = null;
    if (triggerHistory && window.history.state && window.history.state.modalOpen) {
        window.history.back();
    }
}

// ==============================================================================
// GESTIÓN RÁPIDA DE EQUIPO Y PERMISOS DEL PROYECTO ACTIVO
// ==============================================================================
async function abrirModalEquipoProyecto() {
    if (!activeProjectId) {
        alert("⚠️ Seleccione primero un proyecto activo.");
        return;
    }
    registrarAperturaModalEnHistorial("projectTeamModal");

    const modal = document.getElementById("projectTeamModal");
    const title = document.getElementById("projectTeamModalTitle");
    if (title) title.innerText = `👥 Equipo y Permisos — ${activeProjectCode || 'Proyecto'}`;

    if (modal) {
        modal.style.display = "flex";
        modal.classList.remove("modal-hidden");
        modal.classList.add("modal-overlay");
    }
    await cargarTablaEquipoProyectoActivo();
}

function closeProjectTeamModal(triggerHistory = true) {
    const modal = document.getElementById("projectTeamModal");
    if (modal) {
        modal.style.display = "none";
        modal.classList.remove("modal-overlay");
        modal.classList.add("modal-hidden");
    }
    if (triggerHistory && window.history.state && window.history.state.modalOpen) {
        window.history.back();
    }
}

async function cargarTablaEquipoProyectoActivo() {
    const tbody = document.getElementById("activeProjectTeamBody");
    if (!tbody || !activeProjectId) return;

    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color:#94a3b8; padding:10px;">Cargando equipo...</td></tr>';

    const { data: permisos, error } = await supabaseClient
        .from("permisos_proyecto")
        .select("id, rol, permiso_wip, permiso_shared, permiso_published, usuarios(nombre_completo, email, empresa)")
        .eq("proyecto_id", activeProjectId)
        .order("id", { ascending: false });

    if (error || !permisos || permisos.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color:#94a3b8; padding:10px;">No hay usuarios asignados específicamente a este proyecto.</td></tr>';
        return;
    }

    tbody.innerHTML = "";
    permisos.forEach(p => {
        const u = p.usuarios || {};
        tbody.innerHTML += `
            <tr style="border-bottom:1px solid #334155;">
                <td style="padding:6px; font-weight:bold; color:#f8fafc;">${u.nombre_completo || 'N/A'}</td>
                <td style="padding:6px; color:#38bdf8;">${u.email || 'N/A'}</td>
                <td style="padding:6px; color:#cbd5e1;">${u.empresa || 'Particular'}</td>
                <td style="padding:6px;"><span class="badge">${p.rol}</span></td>
                <td style="padding:6px; font-size:0.7rem; color:#10b981;">${obtenerEtiquetaContenedoresPorRol(p.rol)}</td>
                <td style="padding:6px;">
                    <button type="button" class="btn-secondary" style="font-size:0.68rem; padding:2px 6px; border-color:#ef4444; color:#fca5a5;" onclick="revocarPermisoProyectoActivo('${p.id}', '${u.nombre_completo}')">Revocar</button>
                </td>
            </tr>
        `;
    });
}

async function guardarPermisoProyectoActivo() {
    const nombre = document.getElementById("teamQuickName")?.value.trim() || "";
    const email = document.getElementById("teamQuickEmail")?.value.trim().toLowerCase() || "";
    const empresa = document.getElementById("teamQuickCompany")?.value.trim() || "Particular";
    const rol = document.getElementById("teamQuickRole")?.value || "CLIENTE";

    if (!nombre || !email || !email.includes("@")) {
        alert("⚠️ Ingrese nombre completo y correo válido.");
        return;
    }

    mostrarProgresoCircular(50, "Guardando usuario y permisos en el proyecto...");
    try {
        await asignarPermisosListaUsuarios(activeProjectId, [{
            nombre_completo: nombre,
            email: email,
            empresa: empresa,
            rol: rol,
            esTitular: false
        }]);
        mostrarProgresoCircular(100, "Acceso habilitado");
        setTimeout(ocultarProgresoCircular, 200);

        document.getElementById("teamQuickName").value = "";
        document.getElementById("teamQuickEmail").value = "";
        document.getElementById("teamQuickCompany").value = "";
        await cargarTablaEquipoProyectoActivo();
    } catch (err) {
        ocultarProgresoCircular();
        alert("⚠️ Error al asignar permiso: " + err.message);
    }
}

async function revocarPermisoProyectoActivo(permisoId, nombreUsuario) {
    if (!confirm(`¿Revocar el acceso de ${nombreUsuario} a este proyecto?`)) return;
    const { error } = await supabaseClient.from("permisos_proyecto").delete().eq("id", permisoId);
    if (error) {
        alert("Error al revocar: " + error.message);
    } else {
        await cargarTablaEquipoProyectoActivo();
    }
}
