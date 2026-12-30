// ==============================================================================
// MOTOR BIM OPEN SOURCE 3D (THREE.JS + WEB-IFC v0.0.78) — INNOVARQZ CDE v3.2
// Federación Multi-Modelo IFC, Materiales PBR con Texturas Procedurales, Psets y Clash Detection
// ==============================================================================
let ifcGlobalListenersConfigured = false;
let ifcScene = null;
let ifcRenderer = null;
let ifcCamera = null;
let ifcControls = null;
let ifcAnimationId = null;
let ifcApiInstance = null;
let ifcGridHelper = null;
let ifcMasterGroup = null;
let ifcGlobalOffset = null;
let ifcModelBounds = { center: new THREE.Vector3(), size: new THREE.Vector3(), maxDim: 30, minY: 0, maxY: 30 };

// Registro Multi-Modelo Federado v3.2
// Cada entrada: { modelID, fileName, disciplina, driveUrl, group, meshes, edges, visible, ghostMode }
const ifcFederatedModels = [];
let currentLoadedModelID = null;

// Iluminación, Entorno IBL y Calidad Visual PBR v3.2
let ifcPbrHighQuality = true;
let ifcDaylightMode = false;
let ifcSunLight = null;
let ifcHemiLight = null;
let ifcFillLight = null;
let ifcEnvMapTexture = null;

// Cachés PBR y materiales reutilizables v3.2
const ifcProceduralTexturesCache = new Map();
const ifcMaterialCache = new Map();
let ifcHighlightSelectMaterial = null;
let ifcClashMaterialA = null;
let ifcClashMaterialB = null;

let ifcBuildingStoreys = [];
const ifcCategoriesMap = {};

const DICCIONARIO_BILINGUE_IFC = {
    "WALL": { label: "Muro / Pared", en: "Wall", icon: "🧱" },
    "WALLSTANDARDCASE": { label: "Muro Estándar", en: "Standard Wall", icon: "🧱" },
    "SLAB": { label: "Piso / Losa", en: "Floor Slab", icon: "🔲" },
    "ROOF": { label: "Techo / Cubierta", en: "Roof", icon: "🏠" },
    "COVERING": { label: "Cielorraso / Acabado", en: "Ceiling / Covering", icon: "🌫️" },
    "COLUMN": { label: "Columna / Pilar", en: "Column", icon: "🏛️" },
    "BEAM": { label: "Viga", en: "Beam", icon: "🏗️" },
    "MEMBER": { label: "Elemento Estructural", en: "Structural Member", icon: "🔩" },
    "PLATE": { label: "Placa", en: "Plate", icon: "⬛" },
    "DOOR": { label: "Puerta", en: "Door", icon: "🚪" },
    "WINDOW": { label: "Ventana", en: "Window", icon: "🪟" },
    "STAIR": { label: "Escalera", en: "Stair", icon: "🪜" },
    "STAIRFLIGHT": { label: "Tramo de Escalera", en: "Stair Flight", icon: "🪜" },
    "RAMP": { label: "Rampa", en: "Ramp", icon: "📐" },
    "RAMPFLIGHT": { label: "Tramo de Rampa", en: "Ramp Flight", icon: "📐" },
    "RAILING": { label: "Baranda / Barandilla", en: "Railing", icon: "🛡️" },
    "CURTAINWALL": { label: "Muro Cortina", en: "Curtain Wall", icon: "🪟" },
    "FOOTING": { label: "Zapata / Cimentación", en: "Footing", icon: "⚓" },
    "PILE": { label: "Pilote", en: "Pile", icon: "📍" },
    "FLOWTERMINAL": { label: "Terminal MEP", en: "Flow Terminal", icon: "🚰" },
    "FLOWSEGMENT": { label: "Tramo Tubería / Ducto", en: "Flow Segment", icon: "🔧" },
    "FLOWFITTING": { label: "Accesorio MEP", en: "Flow Fitting", icon: "🔩" },
    "PIPESEGMENT": { label: "Tubería", en: "Pipe Segment", icon: "🚿" },
    "DUCTSEGMENT": { label: "Ducto de Ventilación", en: "Duct Segment", icon: "💨" },
    "SANITARYTERMINAL": { label: "Aparato Sanitario", en: "Sanitary Terminal", icon: "🚽" },
    "LIGHTFIXTURE": { label: "Luminaria", en: "Light Fixture", icon: "💡" },
    "ELECTRICALAPPLIANCE": { label: "Dispositivo Eléctrico", en: "Electrical Device", icon: "⚡" },
    "DISTRIBUTIONELEMENT": { label: "Elemento Distribución", en: "Distribution Element", icon: "🎛️" },
    "FURNISHINGELEMENT": { label: "Mobiliario", en: "Furnishing Element", icon: "🪑" },
    "FURNITURE": { label: "Mueble", en: "Furniture", icon: "🛋️" },
    "SITE": { label: "Terreno / Emplazamiento", en: "Site / Terrain", icon: "⛰️" },
    "SPACE": { label: "Espacio / Habitación", en: "Space", icon: "📦" },
    "OPENINGELEMENT": { label: "Hueco / Vano", en: "Opening", icon: "🕳️" },
    "BUILDINGELEMENTPROXY": { label: "Elemento Genérico", en: "Generic Proxy", icon: "🧩" }
};

function resolverMetadataCategoriaBIM(rawName) {
    let clean = String(rawName || "OTHER").trim().replace(/^IFC/i, "").toUpperCase();
    if (DICCIONARIO_BILINGUE_IFC[clean]) {
        const item = DICCIONARIO_BILINGUE_IFC[clean];
        return {
            key: clean,
            label: `${item.icon} ${item.en} (${item.label})`,
            icon: item.icon
        };
    }
    const humanName = clean.charAt(0) + clean.slice(1).toLowerCase();
    return {
        key: clean,
        label: `📦 ${clean} (${humanName})`,
        icon: "📦"
    };
}

function detectarDisciplinaDesdeNombreISO(fileName) {
    const clean = String(fileName || "").toUpperCase();
    const parts = clean.split("_");
    if (parts.length >= 5 && parts[4].length >= 2 && parts[4].length <= 5) {
        return parts[4];
    }
    if (clean.includes("EST")) return "EST";
    if (clean.includes("MEP") || clean.includes("HID") || clean.includes("SAN") || clean.includes("ELE")) return "MEP";
    return "ARQ";
}

// ==============================================================================
// MOTOR PBR v3.2: BOX-UV + TEXTURAS PROCEDURALES + ENTORNO IBL (PMREM)
// ==============================================================================
function crearEntornoEstudioPBR(renderer) {
    if (ifcEnvMapTexture) return ifcEnvMapTexture;
    if (!renderer || typeof THREE.PMREMGenerator === "undefined") return null;

    try {
        const pmrem = new THREE.PMREMGenerator(renderer);
        pmrem.compileEquirectangularShader();

        const envScene = new THREE.Scene();
        envScene.background = new THREE.Color(ifcDaylightMode ? 0xdbeafe : 0x334155);

        const skyGeo = new THREE.SphereGeometry(20, 16, 12);
        const skyMat = new THREE.MeshBasicMaterial({
            color: ifcDaylightMode ? 0xe0f2fe : 0x94a3b8,
            side: THREE.BackSide
        });
        envScene.add(new THREE.Mesh(skyGeo, skyMat));

        const topLightGeo = new THREE.PlaneGeometry(18, 18);
        const topLightMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
        const topPanel = new THREE.Mesh(topLightGeo, topLightMat);
        topPanel.position.set(0, 12, 0);
        topPanel.rotation.x = Math.PI / 2;
        envScene.add(topPanel);

        const sideWarm = new THREE.Mesh(
            new THREE.PlaneGeometry(14, 10),
            new THREE.MeshBasicMaterial({ color: 0xfff7ed, side: THREE.DoubleSide })
        );
        sideWarm.position.set(14, 5, 8);
        sideWarm.lookAt(0, 0, 0);
        envScene.add(sideWarm);

        const sideCool = new THREE.Mesh(
            new THREE.PlaneGeometry(14, 10),
            new THREE.MeshBasicMaterial({ color: 0xbae6fd, side: THREE.DoubleSide })
        );
        sideCool.position.set(-14, 4, -8);
        sideCool.lookAt(0, 0, 0);
        envScene.add(sideCool);

        const rt = pmrem.fromScene(envScene, 0.04);
        ifcEnvMapTexture = rt.texture;

        skyGeo.dispose(); skyMat.dispose();
        topLightGeo.dispose(); topLightMat.dispose();
        pmrem.dispose();

        return ifcEnvMapTexture;
    } catch (e) {
        console.warn("No se pudo generar el mapa de entorno PMREM:", e);
        return null;
    }
}

function generarBoxUVs(geometry, escalaMetros = 2.0) {
    const pos = geometry.getAttribute("position");
    const norm = geometry.getAttribute("normal");
    if (!pos || !norm) return;

    const uvs = new Float32Array(pos.count * 2);
    const invScale = 1.0 / (escalaMetros || 2.0);

    for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const nx = Math.abs(norm.getX(i));
        const ny = Math.abs(norm.getY(i));
        const nz = Math.abs(norm.getZ(i));

        if (ny >= nx && ny >= nz) {
            uvs[i * 2] = x * invScale;
            uvs[i * 2 + 1] = z * invScale;
        } else if (nx >= ny && nx >= nz) {
            uvs[i * 2] = z * invScale;
            uvs[i * 2 + 1] = y * invScale;
        } else {
            uvs[i * 2] = x * invScale;
            uvs[i * 2 + 1] = y * invScale;
        }
    }

    geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
}

function obtenerTexturasProcedurales(perfil) {
    if (ifcProceduralTexturesCache.has(perfil)) {
        return ifcProceduralTexturesCache.get(perfil);
    }

    const size = 256;
    const canvasBump = document.createElement("canvas");
    canvasBump.width = size;
    canvasBump.height = size;
    const ctx = canvasBump.getContext("2d");

    ctx.fillStyle = "#808080";
    ctx.fillRect(0, 0, size, size);

    if (perfil === "CONCRETE") {
        for (let i = 0; i < 4500; i++) {
            const x = Math.random() * size;
            const y = Math.random() * size;
            const v = 105 + Math.floor(Math.random() * 55);
            ctx.fillStyle = `rgb(${v},${v},${v})`;
            ctx.fillRect(x, y, 2 + Math.random() * 3, 2 + Math.random() * 3);
        }
        ctx.strokeStyle = "rgba(65,65,65,0.28)";
        ctx.lineWidth = 1;
        ctx.strokeRect(0, 0, size, size / 2);
        ctx.strokeRect(0, size / 2, size, size / 2);
    } else if (perfil === "BRICK") {
        ctx.fillStyle = "#525252";
        ctx.fillRect(0, 0, size, size);
        const rows = 8;
        const cols = 4;
        const rh = size / rows;
        const cw = size / cols;
        for (let r = 0; r < rows; r++) {
            const offset = (r % 2 === 0) ? 0 : cw / 2;
            for (let c = -1; c <= cols; c++) {
                const v = 155 + Math.floor(Math.random() * 35);
                ctx.fillStyle = `rgb(${v},${v},${v})`;
                ctx.fillRect(c * cw + offset + 3, r * rh + 3, cw - 6, rh - 6);
            }
        }
    } else if (perfil === "WOOD") {
        for (let y = 0; y < size; y++) {
            const wave = Math.sin(y * 0.14) * 14 + Math.sin(y * 0.43) * 6;
            const v = Math.max(85, Math.min(185, 130 + Math.round(wave)));
            ctx.fillStyle = `rgb(${v},${v},${v})`;
            ctx.fillRect(0, y, size, 1);
        }
        ctx.fillStyle = "rgba(70,70,70,0.35)";
        ctx.fillRect(0, 0, size, 2);
        ctx.fillRect(0, size / 2, size, 2);
    } else if (perfil === "TILE") {
        ctx.fillStyle = "#626262";
        ctx.fillRect(0, 0, size, size);
        const step = size / 4;
        for (let x = 0; x < 4; x++) {
            for (let y = 0; y < 4; y++) {
                const v = 165 + Math.floor(Math.random() * 20);
                ctx.fillStyle = `rgb(${v},${v},${v})`;
                ctx.fillRect(x * step + 2, y * step + 2, step - 4, step - 4);
            }
        }
    } else if (perfil === "METAL") {
        for (let y = 0; y < size; y += 2) {
            const v = 115 + Math.floor(Math.random() * 28);
            ctx.fillStyle = `rgb(${v},${v},${v})`;
            ctx.fillRect(0, y, size, 1);
        }
    } else if (perfil === "GRASS") {
        for (let i = 0; i < 5500; i++) {
            const x = Math.random() * size;
            const y = Math.random() * size;
            const v = 80 + Math.floor(Math.random() * 110);
            ctx.fillStyle = `rgb(${v},${v},${v})`;
            ctx.fillRect(x, y, 2, 4);
        }
    } else {
        ifcProceduralTexturesCache.set(perfil, null);
        return null;
    }

    const bumpTex = new THREE.CanvasTexture(canvasBump);
    bumpTex.wrapS = THREE.RepeatWrapping;
    bumpTex.wrapT = THREE.RepeatWrapping;
    bumpTex.anisotropy = 4;

    const pack = { bumpMap: bumpTex };
    ifcProceduralTexturesCache.set(perfil, pack);
    return pack;
}

function detectarPerfilMaterialPBR(categoriaKey, hintTexto, transparent) {
    const t = String(hintTexto || "").toLowerCase();

    if (transparent || t.includes("vidr") || t.includes("glass") || t.includes("cristal") || t.includes("glaz") || categoriaKey === "WINDOW" || categoriaKey === "CURTAINWALL") {
        return { perfil: "GLASS", roughness: 0.08, metalness: 0.18, bumpScale: 0.0, envMapIntensity: 1.35 };
    }
    if (t.includes("agua") || t.includes("water") || t.includes("piscin")) {
        return { perfil: "WATER", roughness: 0.06, metalness: 0.12, bumpScale: 0.0, envMapIntensity: 1.3 };
    }
    if (t.includes("ladrill") || t.includes("brick") || t.includes("bloqu") || t.includes("mampost")) {
        return { perfil: "BRICK", roughness: 0.86, metalness: 0.02, bumpScale: 0.045, envMapIntensity: 0.55 };
    }
    if (t.includes("mader") || t.includes("wood") || t.includes("timber") || t.includes("roble") || t.includes("pino") || t.includes("cedro") || categoriaKey === "DOOR") {
        return { perfil: "WOOD", roughness: 0.62, metalness: 0.03, bumpScale: 0.022, envMapIntensity: 0.65 };
    }
    if (t.includes("acer") || t.includes("steel") || t.includes("alumin") || t.includes("iron") || t.includes("metal") || t.includes("cobre") || ["FLOWSEGMENT", "PIPESEGMENT", "DUCTSEGMENT", "FLOWFITTING", "RAILING", "PLATE", "MEMBER"].includes(categoriaKey)) {
        return { perfil: "METAL", roughness: 0.30, metalness: 0.58, bumpScale: 0.012, envMapIntensity: 1.15 };
    }
    if (t.includes("ceram") || t.includes("porcelan") || t.includes("baldosa") || t.includes("tile") || t.includes("enchap")) {
        return { perfil: "TILE", roughness: 0.38, metalness: 0.05, bumpScale: 0.025, envMapIntensity: 0.85 };
    }
    if (t.includes("cesped") || t.includes("césped") || t.includes("pasto") || t.includes("grass") || t.includes("jardin") || categoriaKey === "SITE") {
        return { perfil: "GRASS", roughness: 0.92, metalness: 0.01, bumpScale: 0.038, envMapIntensity: 0.45 };
    }
    if (["COLUMN", "BEAM", "SLAB", "FOOTING", "WALL", "WALLSTANDARDCASE", "PILE"].includes(categoriaKey) || t.includes("concret") || t.includes("hormig") || t.includes("cement")) {
        return { perfil: "CONCRETE", roughness: 0.82, metalness: 0.03, bumpScale: 0.026, envMapIntensity: 0.60 };
    }
    if (["ROOF", "COVERING"].includes(categoriaKey)) {
        return { perfil: "ROOF", roughness: 0.62, metalness: 0.06, bumpScale: 0.015, envMapIntensity: 0.65 };
    }
    return { perfil: "DEFAULT", roughness: 0.68, metalness: 0.05, bumpScale: 0.0, envMapIntensity: 0.65 };
}

function crearMaterialPBRCalibrado(col, categoriaKey, hintTexto = "") {
    const baseColor = new THREE.Color(col.x, col.y, col.z);
    const opacity = (col.w !== undefined && col.w !== null) ? col.w : 1.0;
    const transparent = opacity < 0.98;
    const cfg = detectarPerfilMaterialPBR(categoriaKey, hintTexto, transparent);

    const cacheKey = `${baseColor.getHexString()}|${opacity.toFixed(2)}|${cfg.perfil}|${ifcPbrHighQuality ? 'H' : 'L'}`;
    if (ifcMaterialCache.has(cacheKey)) {
        return ifcMaterialCache.get(cacheKey);
    }

    const texPack = (ifcPbrHighQuality && cfg.bumpScale > 0) ? obtenerTexturasProcedurales(cfg.perfil) : null;

    const mat = new THREE.MeshStandardMaterial({
        color: baseColor,
        opacity: opacity,
        transparent: transparent,
        roughness: cfg.roughness,
        metalness: cfg.metalness,
        envMapIntensity: cfg.envMapIntensity,
        bumpMap: texPack ? texPack.bumpMap : null,
        bumpScale: texPack ? cfg.bumpScale : 0,
        side: THREE.DoubleSide,
        depthWrite: !transparent,
        clippingPlanes: [ifcClippingPlane],
        clipShadows: true,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1
    });
    mat.userData = {
        origOpacity: opacity,
        origTransparent: transparent,
        pbrPerfil: cfg.perfil,
        origBumpMap: (cfg.bumpScale > 0) ? (obtenerTexturasProcedurales(cfg.perfil)?.bumpMap || null) : null,
        origBumpScale: cfg.bumpScale
    };

    ifcMaterialCache.set(cacheKey, mat);
    return mat;
}

function obtenerMaterialesResaltadoReutilizables() {
    if (!ifcHighlightSelectMaterial) {
        ifcHighlightSelectMaterial = new THREE.MeshStandardMaterial({
            color: 0xd97706,
            roughness: 0.22,
            metalness: 0.12,
            side: THREE.DoubleSide,
            clippingPlanes: [ifcClippingPlane]
        });
    } else {
        ifcHighlightSelectMaterial.clippingPlanes = [ifcClippingPlane];
    }

    if (!ifcClashMaterialA) {
        ifcClashMaterialA = new THREE.MeshStandardMaterial({
            color: 0xef4444,
            roughness: 0.25,
            metalness: 0.1,
            side: THREE.DoubleSide,
            clippingPlanes: [ifcClippingPlane]
        });
    } else {
        ifcClashMaterialA.clippingPlanes = [ifcClippingPlane];
    }

    if (!ifcClashMaterialB) {
        ifcClashMaterialB = new THREE.MeshStandardMaterial({
            color: 0xf59e0b,
            roughness: 0.25,
            metalness: 0.1,
            side: THREE.DoubleSide,
            clippingPlanes: [ifcClippingPlane]
        });
    } else {
        ifcClashMaterialB.clippingPlanes = [ifcClippingPlane];
    }
}

let ifcClippingPlane = null;
let ifcClipInverted = false;
let ifcClipAxis = 'Y';
let isSectionToolActive = false;

const ifcEdgesList = [];
let ifcEdgesVisible = true;

let isMeasureToolActive = false;
let wasWalkingBeforeMeasure = false;
let measurePoints = [];
const measureVisualObjects = [];

let isWalkModeActive = false;
let isPickSlabModeActive = false;
const walkMovement = { forward: false, backward: false, left: false, right: false };
const walkClock = new THREE.Clock();
const walkSpeed = 3.8;
let walkPitch = 0;
let walkYaw = 0;
let walkFixedY = 1.65;
let walkLastKnownPosition = null;
let walkIsDraggingLook = false;
let walkLastMousePos = { x: 0, y: 0 };
let walkListenersConfigured = false;
const highlightedSlabs = [];

const capturasBandeja = [];

let raycaster = null;
let mousePointer = null;
let highlightedMesh = null;
let originalMaterial = null;
let lastClickedMesh = null;
const ifcMeshesList = [];

// Estado Clash Detection v3.2
let detectedClashesList = [];
const clashHighlightedMeshes = new Map();

let pointerDownPos = { x: 0, y: 0 };

async function obtenerConstructorIfcAPI() {
    if (window.WebIFC && window.WebIFC.IfcAPI) return window.WebIFC.IfcAPI;
    if (window.IfcAPI) return window.IfcAPI;

    try {
        const modulo = await import("https://cdn.jsdelivr.net/npm/web-ifc@0.0.78/web-ifc-api.js");
        if (modulo && modulo.IfcAPI) return modulo.IfcAPI;
        if (modulo && modulo.default && modulo.default.IfcAPI) return modulo.default.IfcAPI;
    } catch (e) {
        console.warn("Fallback dynamic import v0.0.78 no disponible:", e);
    }
    throw new Error("No se pudo cargar la librería WebIFC v0.0.78 en el navegador.");
}

async function inicializarVisorIFC(fileUrl, container, onProgress) {
    const reportProgress = (pct, text) => {
        if (typeof onProgress === "function") onProgress(pct, text);
    };

    reportProgress(5, "Inicializando escena WebGL 3D PBR...");

    if (ifcRenderer && ifcRenderer.domElement && ifcRenderer.domElement.parentNode === container) {
        container.removeChild(ifcRenderer.domElement);
    }
    ifcMeshesList.length = 0;
    ifcEdgesList.length = 0;
    ifcFederatedModels.length = 0;
    ifcBuildingStoreys = [];
    ifcMaterialCache.clear();
    lastClickedMesh = null;
    walkLastKnownPosition = null;
    wasWalkingBeforeMeasure = false;
    ifcGlobalOffset = null;
    detectedClashesList = [];
    clashHighlightedMeshes.clear();

    Object.keys(ifcCategoriesMap).forEach(k => delete ifcCategoriesMap[k]);

    limpiarMedicionIFC();
    cancelarHerramientaActiva();
    cerrarPanelNivelesIFC();
    cerrarPanelVisibilidadBIM();
    cerrarPanelFederacionIFC();
    cerrarPanelClashIFC();
    cerrarPanelSolarIFC();
    ocultarMenuHerramientasIFC();
    ocultarMenuContextualIFC();

    const chkDup = document.getElementById("chkOcultarEstEnArq");
    if (chkDup) chkDup.checked = false;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 550;

    ifcScene = new THREE.Scene();
    ifcScene.background = new THREE.Color(ifcDaylightMode ? 0xdbe4ee : 0x162032);

    ifcCamera = new THREE.PerspectiveCamera(45, width / height, 0.1, 3000);
    ifcCamera.position.set(35, 25, 35);

    ifcRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true });
    ifcRenderer.setSize(width, height);
    ifcRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    ifcRenderer.outputEncoding = THREE.sRGBEncoding;
    ifcRenderer.toneMapping = THREE.ACESFilmicToneMapping;
    ifcRenderer.toneMappingExposure = 0.94;
    ifcRenderer.shadowMap.enabled = ifcPbrHighQuality;
    ifcRenderer.shadowMap.type = THREE.PCFSoftShadowMap;
    ifcRenderer.localClippingEnabled = true;
    container.insertBefore(ifcRenderer.domElement, container.firstChild);

    // Entorno IBL para reflejos realistas en vidrio y metales
    const envTex = crearEntornoEstudioPBR(ifcRenderer);
    if (envTex) ifcScene.environment = envTex;

    ifcControls = new THREE.OrbitControls(ifcCamera, ifcRenderer.domElement);
    ifcControls.enableDamping = true;
    ifcControls.dampingFactor = 0.08;

    ifcControls.mouseButtons = {
        LEFT: THREE.MOUSE.NONE,
        MIDDLE: THREE.MOUSE.PAN,
        RIGHT: THREE.MOUSE.NONE
    };

    // Iluminación arquitectónica PBR calibrada (Hemisférica + Solar con sombras + Relleno)
    ifcHemiLight = new THREE.HemisphereLight(0xf8fafc, 0x334155, 0.65);
    ifcHemiLight.position.set(0, 80, 0);
    ifcScene.add(ifcHemiLight);

    ifcSunLight = new THREE.DirectionalLight(0xfffbeb, 0.75);
    ifcSunLight.position.set(55, 85, 45);
    ifcSunLight.castShadow = ifcPbrHighQuality;
    ifcSunLight.shadow.mapSize.width = 2048;
    ifcSunLight.shadow.mapSize.height = 2048;
    ifcSunLight.shadow.camera.near = 1;
    ifcSunLight.shadow.camera.far = 300;
    const dShadow = 45;
    ifcSunLight.shadow.camera.left = -dShadow;
    ifcSunLight.shadow.camera.right = dShadow;
    ifcSunLight.shadow.camera.top = dShadow;
    ifcSunLight.shadow.camera.bottom = -dShadow;
    ifcSunLight.shadow.bias = -0.0005;
    ifcScene.add(ifcSunLight);

    ifcFillLight = new THREE.DirectionalLight(0x93c5fd, 0.35);
    ifcFillLight.position.set(-50, 25, -40);
    ifcScene.add(ifcFillLight);

    ifcMasterGroup = new THREE.Group();
    ifcScene.add(ifcMasterGroup);

    ifcClippingPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1000);
    obtenerMaterialesResaltadoReutilizables();

    raycaster = new THREE.Raycaster();
    mousePointer = new THREE.Vector2();

    container.oncontextmenu = (e) => {
        e.preventDefault();
        e.stopPropagation();
        desplegarMenuContextualIFC(e);
    };

    if (!ifcGlobalListenersConfigured) {
        ifcGlobalListenersConfigured = true;

        // ESCAPE EN CASCADA (fase de captura): cubre menús, modales, modos, selección, clash, corte y bandeja lateral
        window.addEventListener('keydown', (e) => {
            if (e.key !== 'Escape') return;

            const modalViewer = document.getElementById("viewerModal");
            if (modalViewer && modalViewer.style.display === "none") return;

            // 1. Modal de capturas consolidadas (si está abierto encima del visor)
            const modalCapturas = document.getElementById("capturaConsolidadaModal");
            if (modalCapturas && modalCapturas.style.display !== "none" && !modalCapturas.classList.contains("modal-hidden")) {
                cerrarModalCapturasConsolidadas();
                e.preventDefault();
                e.stopPropagation();
                return;
            }

            // 2. Menú contextual o menú desplegable de herramientas
            const menuCtx = document.getElementById("ifcContextMenu");
            if (menuCtx && menuCtx.style.display === "flex") {
                ocultarMenuContextualIFC();
                e.preventDefault();
                e.stopPropagation();
                return;
            }

            const menuTools = document.getElementById("ifcToolsDropdownMenu");
            if (menuTools && menuTools.style.display === "block") {
                ocultarMenuHerramientasIFC();
                e.preventDefault();
                e.stopPropagation();
                return;
            }

            // 3. Modos interactivos (Medición 3D, Caminar o Selección de losa)
            if (isMeasureToolActive) {
                desactivarModoMedicion();
                e.preventDefault();
                e.stopPropagation();
                return;
            }
            if (isWalkModeActive) {
                desactivarModoCaminar();
                e.preventDefault();
                e.stopPropagation();
                return;
            }
            if (isPickSlabModeActive) {
                desactivarSeleccionLosa();
                ocultarGuiaContextual();
                e.preventDefault();
                e.stopPropagation();
                return;
            }

            // 4. Elemento seleccionado / tarjeta de propiedades
            const propCard = document.getElementById("ifcPropertyCard");
            const hayPropCardAbierta = propCard && propCard.style.display !== "none" && propCard.style.display !== "";
            if (highlightedMesh || hayPropCardAbierta) {
                cerrarCardPropiedadesIFC();
                lastClickedMesh = null;
                e.preventDefault();
                e.stopPropagation();
                return;
            }

            // 5. Resaltado de Clash activo
            if (clashHighlightedMeshes.size > 0) {
                limpiarResaltadoClashIFC();
                e.preventDefault();
                e.stopPropagation();
                return;
            }

            // 6. Herramienta de Corte / Sección activa
            if (isSectionToolActive) {
                alternarPanelCorteIFC();
                e.preventDefault();
                e.stopPropagation();
                return;
            }

            // 7. Cualquier otra tarjeta abierta en la bandeja lateral
            const tarjetasBandeja = [
                { id: "ifcLevelsCard", fn: cerrarPanelNivelesIFC },
                { id: "ifcFederationCard", fn: cerrarPanelFederacionIFC },
                { id: "ifcClashCard", fn: cerrarPanelClashIFC },
                { id: "ifcVisibilityCard", fn: cerrarPanelVisibilidadBIM },
                { id: "ifcSolarCard", fn: cerrarPanelSolarIFC }
            ];
            let cerroAlgunaTarjeta = false;
            tarjetasBandeja.forEach(item => {
                const el = document.getElementById(item.id);
                if (el && el.style.display === "block") {
                    item.fn();
                    cerroAlgunaTarjeta = true;
                }
            });
            if (cerroAlgunaTarjeta) {
                ocultarGuiaContextual();
                e.preventDefault();
                e.stopPropagation();
                return;
            }
        }, true);

        window.addEventListener('click', (e) => {
            const menuCtx = document.getElementById("ifcContextMenu");
            if (menuCtx && menuCtx.style.display === "flex" && !menuCtx.contains(e.target)) {
                ocultarMenuContextualIFC();
            }

            const menuTools = document.getElementById("ifcToolsDropdownMenu");
            const btnToggleTools = document.getElementById("btnToggleToolMenu");
            if (menuTools && menuTools.style.display === "block") {
                if (!menuTools.contains(e.target) && btnToggleTools && !btnToggleTools.contains(e.target)) {
                    ocultarMenuHerramientasIFC();
                }
            }
        });

        let isMiddleShiftOrbit = false;
        let lastMiddlePos = { x: 0, y: 0 };

        window.addEventListener('mousedown', (e) => {
            if (e.button === 1 && e.shiftKey && !isWalkModeActive) {
                isMiddleShiftOrbit = true;
                lastMiddlePos.x = e.clientX;
                lastMiddlePos.y = e.clientY;
                e.preventDefault();
            }
        });

        window.addEventListener('mousemove', (e) => {
            if (isMiddleShiftOrbit && ifcControls && !isWalkModeActive) {
                const deltaX = e.clientX - lastMiddlePos.x;
                const deltaY = e.clientY - lastMiddlePos.y;
                lastMiddlePos.x = e.clientX;
                lastMiddlePos.y = e.clientY;

                const rotateSpeed = 0.005;
                const offset = ifcCamera.position.clone().sub(ifcControls.target);
                let radius = offset.length();
                let theta = Math.atan2(offset.x, offset.z);
                let phi = Math.acos(Math.max(-1, Math.min(1, offset.y / radius)));

                theta -= deltaX * rotateSpeed;
                phi -= deltaY * rotateSpeed;
                phi = Math.max(0.01, Math.min(Math.PI - 0.01, phi));

                offset.x = radius * Math.sin(phi) * Math.sin(theta);
                offset.y = radius * Math.cos(phi);
                offset.z = radius * Math.sin(phi) * Math.cos(theta);

                ifcCamera.position.copy(ifcControls.target).add(offset);
                ifcCamera.lookAt(ifcControls.target);
            }
        });

        window.addEventListener('mouseup', (e) => {
            if (e.button === 1) isMiddleShiftOrbit = false;
        });

        window.addEventListener('pointermove', (e) => {
            if (isWalkModeActive && walkIsDraggingLook && !isPickSlabModeActive) {
                const deltaX = e.clientX - walkLastMousePos.x;
                const deltaY = e.clientY - walkLastMousePos.y;
                walkLastMousePos.x = e.clientX;
                walkLastMousePos.y = e.clientY;

                const factorSensibilidad = (e.pointerType === 'touch') ? 0.0125 : 0.0035;

                walkYaw -= deltaX * factorSensibilidad;
                walkPitch -= deltaY * factorSensibilidad;
                walkPitch = Math.max(-Math.PI / 2.2, Math.min(Math.PI / 2.2, walkPitch));

                aplicarRotacionCaminar();
            }
        });

        window.addEventListener('pointerup', (e) => {
            if (isWalkModeActive && (e.button === 0 || e.pointerType === 'touch')) {
                walkIsDraggingLook = false;
            }

            const deltaX = Math.abs(e.clientX - pointerDownPos.x);
            const deltaY = Math.abs(e.clientY - pointerDownPos.y);

            if (deltaX < 6 && deltaY < 6 && (e.button === 0 || e.pointerType === 'touch')) {
                if (ifcRenderer && e.target === ifcRenderer.domElement) {
                    if (isMeasureToolActive || isPickSlabModeActive || !isWalkModeActive) {
                        onIfcModelClick(e);
                    }
                }
            }
        });
    }

    ifcRenderer.domElement.addEventListener('pointerdown', (e) => {
        pointerDownPos.x = e.clientX;
        pointerDownPos.y = e.clientY;

        if (isWalkModeActive && !isPickSlabModeActive && (e.button === 0 || e.pointerType === 'touch')) {
            walkIsDraggingLook = true;
            walkLastMousePos.x = e.clientX;
            walkLastMousePos.y = e.clientY;
        }
    });

    const _lastRendererSize = new THREE.Vector2();

    function animate() {
        ifcAnimationId = requestAnimationFrame(animate);

        if (container && ifcRenderer && ifcCamera) {
            const cw = container.clientWidth;
            const ch = container.clientHeight;
            ifcRenderer.getSize(_lastRendererSize);
            if (cw > 0 && ch > 0 && (_lastRendererSize.x !== cw || _lastRendererSize.y !== ch)) {
                ifcCamera.aspect = cw / ch;
                ifcCamera.updateProjectionMatrix();
                ifcRenderer.setSize(cw, ch, false);
            }
        }

        if (isWalkModeActive && !isPickSlabModeActive) {
            actualizarFisicaCaminar(walkClock.getDelta());
        } else if (ifcControls && !isWalkModeActive) {
            ifcControls.update();
        }

        if (ifcRenderer && ifcScene && ifcCamera) {
            ifcRenderer.render(ifcScene, ifcCamera);
        }
    }
    walkClock.start();
    animate();

    reportProgress(12, "Cargando motor Web-IFC WASM...");

    if (ifcApiInstance) {
        try {
            ifcFederatedModels.forEach(m => {
                try { ifcApiInstance.CloseModel(m.modelID); } catch (e) {}
            });
        } catch (e) {}
    }
    ifcApiInstance = null;

    const IfcAPIClass = await obtenerConstructorIfcAPI();
    ifcApiInstance = new IfcAPIClass();
    ifcApiInstance.SetWasmPath("https://cdn.jsdelivr.net/npm/web-ifc@0.0.78/");
    await ifcApiInstance.Init();

    const titleEl = document.getElementById("viewerTitle");
    const nombreBase = titleEl ? titleEl.innerText.replace("Previsualizando BIM 3D:", "").trim() : "Modelo_Principal.ifc";

    await cargarModeloEnEscenaFederada(fileUrl, nombreBase, true, reportProgress);
    await cargarListaIfcDisponiblesParaFederar();
}

// ==============================================================================
// NÚCLEO DE CARGA ADITIVA PARA FEDERACIÓN MULTI-MODELO IFC (v3.2)
// ==============================================================================
async function cargarModeloEnEscenaFederada(fileUrl, fileName, esModeloBase = false, reportProgress = null) {
    const notify = (pct, msg) => {
        if (typeof reportProgress === "function") reportProgress(pct, msg);
        else if (typeof mostrarProgresoCircular === "function") mostrarProgresoCircular(pct, msg);
    };

    let fileId = "";
    const match = fileUrl.match(/[-\w]{25,}/);
    if (match) fileId = match[0];
    if (!fileId) throw new Error("No se pudo detectar el ID del archivo en Google Drive.");

    notify(18, `Descargando ${fileName} desde Google Drive...`);

    const directApiUrl = `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media&key=${GOOGLE_DRIVE_API_KEY}`;
    const response = await fetch(directApiUrl);
    if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Error en Google Drive API (${response.status}): ${errorText}`);
    }

    let bytesArray;
    const contentLength = parseInt(response.headers.get("content-length") || "0", 10);

    if (response.body && response.body.getReader) {
        const reader = response.body.getReader();
        const chunks = [];
        let received = 0;

        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            chunks.push(value);
            received += value.length;

            if (contentLength > 0) {
                const dlRatio = Math.min(1, received / contentLength);
                const pct = Math.round(18 + dlRatio * 55);
                const mbRec = (received / (1024 * 1024)).toFixed(1);
                const mbTot = (contentLength / (1024 * 1024)).toFixed(1);
                notify(pct, `Descargando ${fileName} (${mbRec} / ${mbTot} MB)...`);
            } else {
                const mbRec = (received / (1024 * 1024)).toFixed(1);
                const pseudoPct = Math.min(72, 20 + Math.round(received / 200000));
                notify(pseudoPct, `Descargando flujo binario (${mbRec} MB)...`);
            }
        }

        bytesArray = new Uint8Array(received);
        let offset = 0;
        for (const chunk of chunks) {
            bytesArray.set(chunk, offset);
            offset += chunk.length;
        }
    } else {
        const buffer = await response.arrayBuffer();
        bytesArray = new Uint8Array(buffer);
    }

    notify(78, `Construyendo geometrías PBR para ${fileName}...`);
    await new Promise(r => setTimeout(r, 30));

    const modelSettings = {
        COORDINATE_TO_ORIGIN: false,
        USE_FAST_BOOLS: true
    };

    const modelID = ifcApiInstance.OpenModel(bytesArray, modelSettings);
    if (modelID === -1) {
        throw new Error(
            `No se pudo abrir "${fileName}". El archivo IFC puede estar corrupto, incompleto o tener un esquema incompatible.`
        );
    }
    currentLoadedModelID = modelID;

    // Declaradas fuera del try para mantener el alcance tras el catch
    const disciplina = detectarDisciplinaDesdeNombreISO(fileName);
    const subGroup = new THREE.Group();
    const modelMeshes = [];
    const modelEdges = [];

    try {
        const edgeLineMaterial = new THREE.LineBasicMaterial({
            color: 0x334155,
            transparent: true,
            opacity: 0.36,
            clippingPlanes: [ifcClippingPlane]
        });

        ifcApiInstance.StreamAllMeshes(modelID, (flatMesh) => {
            const placedGeometries = flatMesh.geometries;
            const realElementExpressID = flatMesh.expressID;

            let rawClass = "OTHER";
            let hintMaterialTexto = "";
            try {
                const lineaData = ifcApiInstance.GetLine(modelID, realElementExpressID);
                if (lineaData && lineaData.__proto__ && lineaData.__proto__.constructor) {
                    rawClass = String(lineaData.__proto__.constructor.name).toUpperCase();
                }
                if (lineaData) {
                    const nom = lineaData.Name?.value || "";
                    const objType = lineaData.ObjectType?.value || "";
                    hintMaterialTexto = `${nom} ${objType}`;
                }
            } catch (errParse) {}

            const metaCat = resolverMetadataCategoriaBIM(rawClass);
            const categoriaKey = metaCat.key;

            if (!ifcCategoriesMap[categoriaKey]) {
                ifcCategoriesMap[categoriaKey] = {
                    label: metaCat.label,
                    meshes: [],
                    visible: true
                };
            }

            for (let i = 0; i < placedGeometries.size(); i++) {
                const placedGeometry = placedGeometries.get(i);
                const meshGeometry = ifcApiInstance.GetGeometry(modelID, placedGeometry.geometryExpressID);

                const verts = ifcApiInstance.GetVertexArray(meshGeometry.GetVertexData(), meshGeometry.GetVertexDataSize());
                const indices = ifcApiInstance.GetIndexArray(meshGeometry.GetIndexData(), meshGeometry.GetIndexDataSize());

                if (verts.length === 0 || indices.length === 0) continue;

                const bufferGeometry = new THREE.BufferGeometry();
                const posFloats = new Float32Array(verts.length / 2);
                for (let j = 0; j < verts.length; j += 6) {
                    posFloats[j / 2]     = verts[j];
                    posFloats[j / 2 + 1] = verts[j + 1];
                    posFloats[j / 2 + 2] = verts[j + 2];
                }

                bufferGeometry.setAttribute('position', new THREE.BufferAttribute(posFloats, 3));
                bufferGeometry.setIndex(new THREE.BufferAttribute(indices, 1));
                bufferGeometry.computeVertexNormals();
                generarBoxUVs(bufferGeometry, 2.0);

                const col = placedGeometry.color;
                const material = crearMaterialPBRCalibrado(col, categoriaKey, hintMaterialTexto);

                const mesh = new THREE.Mesh(bufferGeometry, material);
                const matrix = new THREE.Matrix4().fromArray(placedGeometry.flatTransformation);
                mesh.applyMatrix4(matrix);
                mesh.castShadow = ifcPbrHighQuality && !material.transparent;
                mesh.receiveShadow = ifcPbrHighQuality;

                mesh.userData = {
                    expressID: realElementExpressID,
                    geometryExpressID: placedGeometry.geometryExpressID,
                    modelID: modelID,
                    fileName: fileName,
                    disciplina: disciplina,
                    esPuerta: (categoriaKey === "DOOR"),
                    esLosa: (categoriaKey === "SLAB"),
                    categoriaBIM: categoriaKey
                };

                ifcCategoriesMap[categoriaKey].meshes.push(mesh);

                if (!material.transparent && posFloats.length < 6000) {
                    const edges = new THREE.EdgesGeometry(bufferGeometry, 24);
                    const lineSegments = new THREE.LineSegments(edges, edgeLineMaterial);
                    lineSegments.visible = ifcEdgesVisible;
                    mesh.add(lineSegments);
                    ifcEdgesList.push(lineSegments);
                    modelEdges.push(lineSegments);
                }

                subGroup.add(mesh);
                ifcMeshesList.push(mesh);
                modelMeshes.push(mesh);
            }
        });
    } catch (err) {
        try { ifcApiInstance.CloseModel(modelID); } catch (e) {}
        if (currentLoadedModelID === modelID) currentLoadedModelID = null;
        throw err;
    }

    notify(92, "Alineando coordenadas y actualizando entorno federado...");

    if (!ifcGlobalOffset) {
        const boxInicial = new THREE.Box3().setFromObject(subGroup);
        const centerInicial = boxInicial.getCenter(new THREE.Vector3());
        ifcGlobalOffset = new THREE.Vector3(-centerInicial.x, 0, -centerInicial.z);
    }

    subGroup.position.copy(ifcGlobalOffset);
    ifcMasterGroup.add(subGroup);

    ifcFederatedModels.push({
        modelID,
        fileName,
        disciplina,
        driveUrl: fileUrl,
        group: subGroup,
        meshes: modelMeshes,
        edges: modelEdges,
        visible: true,
        ghostMode: false
    });

    recalcularEntornoGlobalFederado(esModeloBase);
    renderizarListaModelosFederados();
    renderizarTogglesCategoriasBIM();

    const chkDup = document.getElementById("chkOcultarEstEnArq");
    if (chkDup && chkDup.checked) {
        alternarEstructuraEnArqIFC(true);
    }

    if (esModeloBase) {
        extraerNivelesDelModeloIFC();
        configurarEscuchadoresVisorDiferidos();
        configurarPlanoCorte();
        ajustarVistaModeloIFC();
        notify(100, "Modelo BIM PBR listo");
    } else {
        if (typeof ocultarProgresoCircular === "function") ocultarProgresoCircular();
        actualizarTituloVisorFederado();
    }
}

function recalcularEntornoGlobalFederado(esInicial = false) {
    if (!ifcMasterGroup || ifcFederatedModels.length === 0) return;

    const box = new THREE.Box3().setFromObject(ifcMasterGroup);
    if (box.isEmpty()) return;

    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());

    ifcModelBounds.center.copy(center);
    ifcModelBounds.size.copy(size);
    ifcModelBounds.maxDim = Math.max(size.x, size.y, size.z, 15);
    ifcModelBounds.minY = box.min.y;
    ifcModelBounds.maxY = box.max.y;

    if (ifcGridHelper) {
        ifcScene.remove(ifcGridHelper);
        if (ifcGridHelper.geometry) ifcGridHelper.geometry.dispose();
        if (ifcGridHelper.material) ifcGridHelper.material.dispose();
    }
    ifcGridHelper = new THREE.GridHelper(Math.max(size.x, size.z) * 1.6, 50, 0x475569, 0x334155);
    ifcGridHelper.position.y = box.min.y - 0.05;
    ifcScene.add(ifcGridHelper);

    if (ifcSunLight) {
        const dShadow = Math.max(size.x, size.z, 30) * 0.9;
        ifcSunLight.shadow.camera.left = -dShadow;
        ifcSunLight.shadow.camera.right = dShadow;
        ifcSunLight.shadow.camera.top = dShadow;
        ifcSunLight.shadow.camera.bottom = -dShadow;
        ifcSunLight.shadow.camera.updateProjectionMatrix();
    }

    if (!esInicial && isSectionToolActive) {
        configurarPlanoCorte();
    }
    actualizarPosicionSolarIFC();
}

function actualizarTituloVisorFederado() {
    const titleEl = document.getElementById("viewerTitle");
    if (!titleEl) return;
    if (ifcFederatedModels.length <= 1) {
        const nom = ifcFederatedModels[0]?.fileName || "Modelo BIM";
        titleEl.innerText = `Previsualizando BIM 3D: ${nom}`;
    } else {
        const discs = [...new Set(ifcFederatedModels.map(m => m.disciplina))].join(" + ");
        titleEl.innerText = `Federación BIM 3D (${ifcFederatedModels.length} modelos: ${discs})`;
    }
}

// ==============================================================================
// GESTOR DE MODELOS FEDERADOS, MODO TRANSLÚCIDO Y FILTRO DUPLICADOS ARQ/EST
// ==============================================================================
async function cargarListaIfcDisponiblesParaFederar() {
    const select = document.getElementById("ifcFederateSelect");
    if (!select) return;

    const proyId = typeof activeProjectId !== "undefined" ? activeProjectId : window.activeProjectId;
    const db = typeof supabaseClient !== "undefined" ? supabaseClient : window.supabaseClient;
    if (!proyId || !db) return;

    const { data: logs } = await db
        .from("audit_logs")
        .select("archivo_nombre, drive_file_url, estado_destino")
        .eq("proyecto_id", proyId)
        .eq("activo", true)
        .ilike("archivo_nombre", "%.ifc")
        .order("id", { ascending: false });

    const unicos = new Map();
    (logs || []).forEach(l => {
        const nom = l.archivo_nombre || "";
        if (nom.includes("_OLD_") || nom.includes("_RETIRED_") || l.estado_destino === "04_ARCHIVED") return;
        if (!unicos.has(nom)) unicos.set(nom, l);
    });

    select.innerHTML = `<option value="">-- Añadir modelo .ifc del proyecto --</option>`;
    unicos.forEach((item, nom) => {
        const yaCargado = ifcFederatedModels.some(m => m.fileName === nom);
        if (!yaCargado) {
            select.innerHTML += `<option value="${encodeURIComponent(JSON.stringify(item))}">[${item.estado_destino}] ${nom}</option>`;
        }
    });
}

async function federarModeloSeleccionadoIFC() {
    const select = document.getElementById("ifcFederateSelect");
    if (!select || !select.value) {
        alert("⚠️ Seleccione un archivo .ifc disponible en el desplegable para sumarlo a la escena.");
        return;
    }

    try {
        const item = JSON.parse(decodeURIComponent(select.value));
        if (ifcFederatedModels.some(m => m.fileName === item.archivo_nombre)) {
            alert("Este modelo ya está cargado en la escena federada.");
            return;
        }
        await cargarModeloEnEscenaFederada(item.drive_file_url, item.archivo_nombre, false);
        await cargarListaIfcDisponiblesParaFederar();
        mostrarGuiaContextual(`🏗️ <strong>Modelo federado:</strong> ${item.archivo_nombre} incorporado a la escena.`);
    } catch (err) {
        if (typeof ocultarProgresoCircular === "function") ocultarProgresoCircular();
        alert("⚠️ Error al federar modelo IFC: " + err.message);
    }
}

function renderizarListaModelosFederados() {
    const listDiv = document.getElementById("ifcFederatedModelsList");
    if (!listDiv) return;

    if (ifcFederatedModels.length === 0) {
        listDiv.innerHTML = `<small style="color:#64748b;">Sin modelos cargados.</small>`;
        return;
    }

    let html = "";
    ifcFederatedModels.forEach((m) => {
        const btnRemove = ifcFederatedModels.length > 1
            ? `<button type="button" class="btn-fed-ctrl" style="color:#fca5a5; border-color:#ef4444; flex:0 0 26px;" onclick="removerModeloFederadoIFC(${m.modelID})" title="Quitar de la escena">✕</button>`
            : "";

        html += `
            <div class="fed-model-item">
                <div class="fed-model-header">
                    <span class="fed-disc-badge">${m.disciplina}</span>
                    <span style="font-size:0.7rem; color:#f8fafc; font-weight:bold; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; flex:1;" title="${m.fileName}">${m.fileName}</span>
                </div>
                <div class="fed-model-controls">
                    <button type="button" class="btn-fed-ctrl ${!m.visible ? 'active-hidden' : ''}" onclick="alternarVisibilidadModeloFederado(${m.modelID})">
                        ${m.visible ? '👁️ Visible' : '🚫 Oculto'}
                    </button>
                    <button type="button" class="btn-fed-ctrl ${m.ghostMode ? 'active-ghost' : ''}" onclick="alternarModoFantasmaModelo(${m.modelID})">
                        ${m.ghostMode ? '👻 Translúcido' : '🧊 Sólido'}
                    </button>
                    <button type="button" class="btn-fed-ctrl" onclick="aislarModeloFederado(${m.modelID})" title="Aislar esta disciplina">
                        🎯 Aislar
                    </button>
                    ${btnRemove}
                </div>
            </div>
        `;
    });

    listDiv.innerHTML = html;
}

function alternarVisibilidadModeloFederado(modelID) {
    const mod = ifcFederatedModels.find(m => m.modelID === modelID);
    if (!mod) return;
    mod.visible = !mod.visible;
    mod.group.visible = mod.visible;
    renderizarListaModelosFederados();
}

function alternarModoFantasmaModelo(modelID, forceState = null) {
    const mod = ifcFederatedModels.find(m => m.modelID === modelID);
    if (!mod) return;
    mod.ghostMode = (forceState !== null) ? forceState : !mod.ghostMode;

    mod.meshes.forEach(mesh => {
        if (!mesh || !mesh.material) return;
        if (clashHighlightedMeshes.has(mesh)) return;

        if (mod.ghostMode) {
            mesh.material.transparent = true;
            mesh.material.opacity = 0.16;
            mesh.material.depthWrite = false;
        } else {
            const origOp = mesh.material.userData?.origOpacity ?? 1;
            const origTr = mesh.material.userData?.origTransparent ?? false;
            mesh.material.opacity = origOp;
            mesh.material.transparent = origTr;
            mesh.material.depthWrite = !origTr;
        }
        mesh.material.needsUpdate = true;
    });

    renderizarListaModelosFederados();
}

function aislarModeloFederado(modelID) {
    ifcFederatedModels.forEach(m => {
        const esTarget = (m.modelID === modelID);
        m.visible = esTarget;
        m.group.visible = esTarget;
    });
    renderizarListaModelosFederados();
}

function removerModeloFederadoIFC(modelID) {
    const idx = ifcFederatedModels.findIndex(m => m.modelID === modelID);
    if (idx === -1 || ifcFederatedModels.length <= 1) return;

    const mod = ifcFederatedModels[idx];
    if (ifcMasterGroup && mod.group) {
        ifcMasterGroup.remove(mod.group);
    }

    mod.meshes.forEach(mesh => {
        const gIdx = ifcMeshesList.indexOf(mesh);
        if (gIdx !== -1) ifcMeshesList.splice(gIdx, 1);

        Object.keys(ifcCategoriesMap).forEach(k => {
            const cIdx = ifcCategoriesMap[k].meshes.indexOf(mesh);
            if (cIdx !== -1) ifcCategoriesMap[k].meshes.splice(cIdx, 1);
        });

        if (mesh.geometry) mesh.geometry.dispose();
    });

    mod.edges.forEach(edge => {
        const eIdx = ifcEdgesList.indexOf(edge);
        if (eIdx !== -1) ifcEdgesList.splice(eIdx, 1);
        if (edge.geometry) edge.geometry.dispose();
    });

    if (ifcApiInstance) {
        try { ifcApiInstance.CloseModel(modelID); } catch (e) {}
    }

    ifcFederatedModels.splice(idx, 1);
    recalcularEntornoGlobalFederado(false);
    actualizarTituloVisorFederado();
    renderizarListaModelosFederados();
    renderizarTogglesCategoriasBIM();
    cargarListaIfcDisponiblesParaFederar();
}

function alternarEstructuraEnArqIFC(ocultar) {
    const categoriasEst = new Set(["COLUMN", "BEAM", "SLAB", "FOOTING", "PILE", "MEMBER"]);
    ifcFederatedModels.forEach(mod => {
        if (mod.disciplina === "ARQ") {
            mod.meshes.forEach(mesh => {
                if (categoriasEst.has(mesh.userData.categoriaBIM)) {
                    mesh.visible = !ocultar;
                }
            });
        }
    });
}

function alternarPanelFederacionIFC() {
    const card = document.getElementById("ifcFederationCard");
    if (!card) return;
    if (card.style.display === "block") {
        cerrarPanelFederacionIFC();
    } else {
        abrirHerramientaEnBandeja("ifcFederationCard");
        renderizarListaModelosFederados();
        cargarListaIfcDisponiblesParaFederar();
    }
}

function cerrarPanelFederacionIFC() {
    cerrarHerramientaDeBandeja("ifcFederationCard");
}

function alternarPanelSolarIFC() {
    const card = document.getElementById("ifcSolarCard");
    if (!card) return;
    if (card.style.display === "block") {
        cerrarPanelSolarIFC();
    } else {
        if (!ifcPbrHighQuality) alternarCalidadVisualPBR();
        abrirHerramientaEnBandeja("ifcSolarCard");
        actualizarPosicionSolarIFC();
    }
}

function cerrarPanelSolarIFC() {
    cerrarHerramientaDeBandeja("ifcSolarCard");
}

function obtenerCardinalDesdeGrados(deg) {
    const dirs = ["N", "NE", "E", "SE", "S", "SO", "O", "NO"];
    const idx = Math.round(((deg % 360) / 45)) % 8;
    return dirs[idx];
}

function formatearHoraSolar(horaDecimal) {
    const h = Math.floor(horaDecimal);
    const m = Math.round((horaDecimal - h) * 60);
    const ampm = h >= 12 ? "PM" : "AM";
    const h12 = h > 12 ? h - 12 : (h === 0 ? 12 : h);
    return `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${ampm}`;
}

function actualizarPosicionSolarIFC() {
    if (!ifcSunLight) return;
    const azimutDeg = parseFloat(document.getElementById("solarAzimutSlider")?.value || "45");
    const hora = parseFloat(document.getElementById("solarHourSlider")?.value || "10.5");

    const lblAz = document.getElementById("solarAzimutLabel");
    const lblHr = document.getElementById("solarHourLabel");
    if (lblAz) lblAz.innerText = `${Math.round(azimutDeg)}° (${obtenerCardinalDesdeGrados(azimutDeg)})`;
    if (lblHr) lblHr.innerText = formatearHoraSolar(hora);

    const progresoDia = (hora - 6) / 12;
    const elevacionRad = Math.max(0.08, Math.sin(progresoDia * Math.PI) * (Math.PI * 0.44));
    const arcoHorizontalRad = ((azimutDeg - 90) + progresoDia * 180) * (Math.PI / 180);

    const radio = Math.max(ifcModelBounds.maxDim || 35, 35) * 2.2;
    const cx = ifcModelBounds.center.x || 0;
    const cy = ifcModelBounds.center.y || 0;
    const cz = ifcModelBounds.center.z || 0;

    const horizDist = radio * Math.cos(elevacionRad);
    ifcSunLight.position.set(
        cx + horizDist * Math.sin(arcoHorizontalRad),
        cy + radio * Math.sin(elevacionRad),
        cz - horizDist * Math.cos(arcoHorizontalRad)
    );
    ifcSunLight.target.position.set(cx, cy, cz);
    ifcSunLight.target.updateMatrixWorld();

    const factorCenit = Math.sin(progresoDia * Math.PI);
    ifcSunLight.color.setHSL(0.08 + factorCenit * 0.04, 0.75 - factorCenit * 0.55, 0.68 + factorCenit * 0.25);
    ifcSunLight.intensity = 0.45 + factorCenit * 0.42;
}

function restablecerEstudioSolarIFC() {
    const az = document.getElementById("solarAzimutSlider");
    const hr = document.getElementById("solarHourSlider");
    if (az) az.value = "45";
    if (hr) hr.value = "10.5";
    actualizarPosicionSolarIFC();
}

function alternarAmbienteVisorIFC() {
    ifcDaylightMode = !ifcDaylightMode;
    const lbl = document.getElementById("lblEnvTheme");
    if (lbl) {
        lbl.innerText = ifcDaylightMode ? "Luz Día" : "Estudio Oscuro";
        lbl.style.color = ifcDaylightMode ? "#fbbf24" : "#38bdf8";
    }
    if (ifcScene) {
        ifcScene.background = new THREE.Color(ifcDaylightMode ? 0xdbe4ee : 0x162032);
    }
    if (ifcHemiLight) {
        ifcHemiLight.color.setHex(ifcDaylightMode ? 0xffffff : 0xf8fafc);
        ifcHemiLight.groundColor.setHex(ifcDaylightMode ? 0x94a3b8 : 0x334155);
        ifcHemiLight.intensity = ifcDaylightMode ? 0.72 : 0.65;
    }
    if (ifcSunLight) {
        ifcSunLight.intensity = ifcDaylightMode ? 0.80 : 0.75;
    }
}

function alternarCalidadVisualPBR() {
    ifcPbrHighQuality = !ifcPbrHighQuality;
    const lbl = document.getElementById("lblPbrQuality");
    if (lbl) {
        lbl.innerText = ifcPbrHighQuality ? "PBR Alto" : "Ligero";
        lbl.style.color = ifcPbrHighQuality ? "#10b981" : "#94a3b8";
    }
    if (ifcRenderer) {
        ifcRenderer.shadowMap.enabled = ifcPbrHighQuality;
        ifcRenderer.toneMappingExposure = ifcPbrHighQuality ? 0.94 : 0.90;
    }
    if (ifcSunLight) {
        ifcSunLight.castShadow = ifcPbrHighQuality;
    }
    ifcMaterialCache.forEach(mat => {
        if (mat.userData && mat.userData.origBumpMap) {
            mat.bumpMap = ifcPbrHighQuality ? mat.userData.origBumpMap : null;
            mat.bumpScale = ifcPbrHighQuality ? mat.userData.origBumpScale : 0;
            mat.needsUpdate = true;
        }
    });
    ifcMeshesList.forEach(m => {
        if (m && m.material) {
            m.castShadow = ifcPbrHighQuality && !m.material.transparent;
            m.receiveShadow = ifcPbrHighQuality;
        }
    });
}

// ==============================================================================
// DETECCIÓN DE CRUCES Y DUPLICIDADES ENTRE DISCIPLINAS (CLASH DETECTION v3.2)
// ==============================================================================
function alternarPanelClashIFC() {
    const card = document.getElementById("ifcClashCard");
    if (!card) return;
    if (card.style.display === "block") {
        cerrarPanelClashIFC();
    } else {
        abrirHerramientaEnBandeja("ifcClashCard");
    }
}

function cerrarPanelClashIFC() {
    cerrarHerramientaDeBandeja("ifcClashCard");
}

function limpiarResaltadoClashIFC() {
    clashHighlightedMeshes.forEach((origMat, mesh) => {
        if (mesh && origMat) mesh.material = origMat;
    });
    clashHighlightedMeshes.clear();

    ifcFederatedModels.forEach(m => {
        if (m.ghostMode) alternarModoFantasmaModelo(m.modelID, false);
    });
}

function ejecutarAnalisisClashIFC() {
    const listDiv = document.getElementById("ifcClashResultsList");
    const summaryEl = document.getElementById("clashSummaryText");
    const pairFilter = document.getElementById("clashPairSelect")?.value || "ALL";

    if (ifcFederatedModels.length < 2) {
        if (summaryEl) summaryEl.innerText = "⚠️ Cargue al menos 2 modelos (.ifc) en 'Federación' para comparar.";
        if (listDiv) listDiv.innerHTML = "";
        return;
    }

    limpiarResaltadoClashIFC();
    detectedClashesList = [];

    const categoriasIgnoradas = new Set(["SPACE", "OPENINGELEMENT", "FURNITURE", "FURNISHINGELEMENT", "COVERING"]);
    const tolMm = parseFloat(document.getElementById("clashToleranceMmInput")?.value || "12");
    const tolerancia = (isNaN(tolMm) || tolMm < 0 ? 12 : tolMm) / 1000;

    const itemsEvaluables = [];
    ifcFederatedModels.forEach(mod => {
        if (!mod.visible) return;
        mod.meshes.forEach(mesh => {
            if (!mesh.visible) return;
            const cat = mesh.userData.categoriaBIM || "OTHER";
            if (categoriasIgnoradas.has(cat)) return;
            mesh.updateWorldMatrix(true, false);
            const box = new THREE.Box3().setFromObject(mesh);
            if (box.isEmpty()) return;
            itemsEvaluables.push({
                mesh,
                modelID: mod.modelID,
                disciplina: mod.disciplina,
                categoria: cat,
                expressID: mesh.userData.expressID,
                box
            });
        });
    });

    for (let i = 0; i < itemsEvaluables.length; i++) {
        const a = itemsEvaluables[i];
        for (let j = i + 1; j < itemsEvaluables.length; j++) {
            const b = itemsEvaluables[j];
            if (a.modelID === b.modelID) continue;

            if (pairFilter !== "ALL") {
                const par = `${a.disciplina}_${b.disciplina}`;
                const parInv = `${b.disciplina}_${a.disciplina}`;
                if (par !== pairFilter && parInv !== pairFilter) continue;
            }

            const inter = a.box.clone().intersect(b.box);
            if (inter.isEmpty()) continue;

            const interSize = inter.getSize(new THREE.Vector3());
            if (interSize.x <= tolerancia || interSize.y <= tolerancia || interSize.z <= tolerancia) {
                continue;
            }

            const volInter = interSize.x * interSize.y * interSize.z;
            const sizeA = a.box.getSize(new THREE.Vector3());
            const sizeB = b.box.getSize(new THREE.Vector3());
            const volMin = Math.min(sizeA.x * sizeA.y * sizeA.z, sizeB.x * sizeB.y * sizeB.z);
            const ratioSolape = volMin > 0 ? (volInter / volMin) : 0;

            const esDuplicidad = (a.categoria === b.categoria) && (ratioSolape > 0.55);

            detectedClashesList.push({
                id: detectedClashesList.length + 1,
                tipo: esDuplicidad ? "DUPLICIDAD" : "CHOQUE",
                itemA: a,
                itemB: b,
                centro: inter.getCenter(new THREE.Vector3()),
                penetracionMm: Math.round(Math.min(interSize.x, interSize.y, interSize.z) * 1000)
            });

            if (detectedClashesList.length >= 60) break;
        }
        if (detectedClashesList.length >= 60) break;
    }

    const totalChoque = detectedClashesList.filter(c => c.tipo === "CHOQUE").length;
    const totalDup = detectedClashesList.filter(c => c.tipo === "DUPLICIDAD").length;

    if (summaryEl) {
        summaryEl.innerHTML = `Hallazgos: <strong style="color:#ef4444;">${totalChoque} choques</strong> · <strong style="color:#fbbf24;">${totalDup} duplicados</strong>`;
    }

    if (!listDiv) return;
    if (detectedClashesList.length === 0) {
        listDiv.innerHTML = `<div style="padding:8px; color:#10b981; font-size:0.72rem;">✅ No se detectaron superposiciones críticas entre las disciplinas evaluadas.</div>`;
        return;
    }

    let html = "";
    detectedClashesList.forEach((c, idx) => {
        const esDup = c.tipo === "DUPLICIDAD";
        const badge = esDup
            ? `<span style="color:#fbbf24; font-weight:bold;">⚠️ Duplicado (${c.itemA.categoria})</span>`
            : `<span style="color:#f87171; font-weight:bold;">🔴 Choque (${c.penetracionMm} mm)</span>`;

        html += `
            <div class="clash-item-row ${esDup ? 'clash-dup' : ''}" onclick="enfocarHallazgoClashIFC(${idx})">
                <div style="display:flex; justify-content:space-between; font-size:0.68rem;">
                    ${badge}
                    <span style="color:#94a3b8;">#${c.id}</span>
                </div>
                <div style="font-size:0.68rem; color:#e2e8f0; margin-top:2px;">
                    <strong>${c.itemA.disciplina}</strong> (${c.itemA.categoria} #${c.itemA.expressID}) ↔ <strong>${c.itemB.disciplina}</strong> (${c.itemB.categoria} #${c.itemB.expressID})
                </div>
            </div>
        `;
    });
    listDiv.innerHTML = html;
}

function enfocarHallazgoClashIFC(idx) {
    const clash = detectedClashesList[idx];
    if (!clash || !ifcCamera || !ifcControls) return;

    limpiarResaltadoClashIFC();
    obtenerMaterialesResaltadoReutilizables();

    ifcFederatedModels.forEach(m => alternarModoFantasmaModelo(m.modelID, true));

    clashHighlightedMeshes.set(clash.itemA.mesh, clash.itemA.mesh.material);
    clashHighlightedMeshes.set(clash.itemB.mesh, clash.itemB.mesh.material);

    clash.itemA.mesh.material = ifcClashMaterialA;
    clash.itemB.mesh.material = ifcClashMaterialB;

    const target = clash.centro.clone();
    ifcControls.target.copy(target);
    ifcCamera.position.set(target.x + 3.2, target.y + 2.2, target.z + 3.2);
    ifcControls.update();

    mostrarGuiaContextual(`⚡ <strong>Hallazgo #${clash.id}:</strong> ${clash.itemA.disciplina} vs ${clash.itemB.disciplina}. Puedes tomar captura 📸 para reportarlo.`);
}

function limpiarRecursosIFC(ifcCont) {
    ocultarMenuHerramientasIFC();
    ocultarMenuContextualIFC();
    cerrarCardPropiedadesIFC();
    cancelarHerramientaActiva();
    cerrarPanelNivelesIFC();
    cerrarPanelFederacionIFC();
    cerrarPanelClashIFC();
    cerrarPanelSolarIFC();

    if (ifcAnimationId) {
        cancelAnimationFrame(ifcAnimationId);
        ifcAnimationId = null;
    }
    if (ifcRenderer) {
        if (ifcRenderer.domElement && ifcRenderer.domElement.parentNode) {
            ifcRenderer.domElement.parentNode.removeChild(ifcRenderer.domElement);
        }
        ifcRenderer.dispose();
        ifcRenderer = null;
    }
    if (ifcCont) ifcCont.style.display = "none";

    ifcMaterialCache.forEach(mat => { try { mat.dispose(); } catch (e) {} });
    ifcMaterialCache.clear();

    if (ifcApiInstance) {
        ifcFederatedModels.forEach(m => {
            try { ifcApiInstance.CloseModel(m.modelID); } catch (e) {}
        });
    }
    ifcFederatedModels.length = 0;
    currentLoadedModelID = null;
}

function abrirHerramientaEnBandeja(panelId) {
    const sideTray = document.getElementById("ifcSideTray");
    const panel = document.getElementById(panelId);
    if (!panel) return;

    if (sideTray) sideTray.style.setProperty("display", "flex", "important");
    panel.style.setProperty("display", "block", "important");

    const body = panel.querySelector(".tray-card-body");
    const toggleIcon = panel.querySelector(".btn-tray-toggle");
    if (body) body.style.display = "block";
    if (toggleIcon) toggleIcon.innerText = "▾";
}

function cerrarHerramientaDeBandeja(panelId) {
    const panel = document.getElementById(panelId);
    if (panel) panel.style.display = "none";

    const sideTray = document.getElementById("ifcSideTray");
    if (sideTray) {
        const panelesAbiertos = Array.from(sideTray.querySelectorAll(".ifc-tray-card"))
            .filter(card => card.style.display !== "none");
        if (panelesAbiertos.length === 0) {
            sideTray.style.display = "none";
        }
    }
}

function alternarColapsoBandejaCard(headerEl) {
    const card = headerEl.closest(".ifc-tray-card");
    if (!card) return;
    const body = card.querySelector(".tray-card-body");
    const toggleBtn = card.querySelector(".btn-tray-toggle");
    if (!body) return;

    const estaColapsado = (body.style.display === "none");
    body.style.display = estaColapsado ? "block" : "none";
    if (toggleBtn) toggleBtn.innerText = estaColapsado ? "▾" : "▸";
}

function alternarPanelVisibilidadBIM() {
    const card = document.getElementById("ifcVisibilityCard");
    if (!card) return;

    const estaVisible = (card.style.display === "block");
    if (estaVisible) {
        cerrarPanelVisibilidadBIM();
    } else {
        abrirHerramientaEnBandeja("ifcVisibilityCard");
        renderizarTogglesCategoriasBIM();
    }
}

function cerrarPanelVisibilidadBIM() {
    cerrarHerramientaDeBandeja("ifcVisibilityCard");
}

function renderizarTogglesCategoriasBIM() {
    const container = document.getElementById("ifcCategoryTogglesList");
    if (!container) return;
    container.innerHTML = "";

    const keys = Object.keys(ifcCategoriesMap).sort((a, b) => {
        return ifcCategoriesMap[b].meshes.length - ifcCategoriesMap[a].meshes.length;
    });

    if (keys.length === 0) {
        container.innerHTML = `<small style="color: #64748b;">No hay categorías presentes en este modelo.</small>`;
        return;
    }

    keys.forEach(key => {
        const cat = ifcCategoriesMap[key];
        if (!cat.meshes || cat.meshes.length === 0) return;

        const row = document.createElement("div");
        row.style.cssText = "display: flex; justify-content: space-between; align-items: center; background: rgba(30, 41, 59, 0.6); padding: 5px 8px; border-radius: 4px; font-size: 0.74rem;";
        row.innerHTML = `
            <span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 195px;" title="${cat.label}">
                ${cat.label} <small style="color: #94a3b8;">(${cat.meshes.length})</small>
            </span>
            <button type="button" onclick="alternarCategoriaBIM('${key}')" id="btnCat_${key}" style="border: none; padding: 3px 8px; border-radius: 4px; font-size: 0.68rem; font-weight: bold; cursor: pointer; flex-shrink: 0; ${cat.visible ? 'background: #0284c7; color: #fff;' : 'background: #334155; color: #94a3b8;'}">
                ${cat.visible ? 'Visible' : 'Oculto'}
            </button>
        `;
        container.appendChild(row);
    });
}

function alternarCategoriaBIM(key) {
    const cat = ifcCategoriesMap[key];
    if (!cat) return;
    cat.visible = !cat.visible;

    cat.meshes.forEach(mesh => {
        if (mesh) mesh.visible = cat.visible;
    });

    const btn = document.getElementById(`btnCat_${key}`);
    if (btn) {
        btn.innerText = cat.visible ? "Visible" : "Oculto";
        btn.style.background = cat.visible ? "#0284c7" : "#334155";
        btn.style.color = cat.visible ? "#fff" : "#94a3b8";
    }
}

function ocultarElementoActual() {
    if (lastClickedMesh) {
        lastClickedMesh.visible = false;
        const nombreElem = document.getElementById("visElemNombre");
        if (nombreElem) nombreElem.innerText = "Elemento ocultado";
        const btn = document.getElementById("btnVisOcultarSeleccionado");
        if (btn) {
            btn.disabled = true;
            btn.style.cursor = "not-allowed";
        }
        cerrarCardPropiedadesIFC();
    }
}

function restablecerVisibilidadIFC() {
    ocultarMenuContextualIFC();
    limpiarResaltadoClashIFC();

    ifcFederatedModels.forEach(m => {
        m.visible = true;
        m.group.visible = true;
        if (m.ghostMode) alternarModoFantasmaModelo(m.modelID, false);
    });

    ifcMeshesList.forEach(mesh => {
        if (mesh) mesh.visible = true;
    });

    const chkDup = document.getElementById("chkOcultarEstEnArq");
    if (chkDup) chkDup.checked = false;

    Object.keys(ifcCategoriesMap).forEach(key => {
        ifcCategoriesMap[key].visible = true;
        const btn = document.getElementById(`btnCat_${key}`);
        if (btn) {
            btn.innerText = "Visible";
            btn.style.background = "#0284c7";
            btn.style.color = "#fff";
        }
    });

    renderizarListaModelosFederados();
    const nombreElem = document.getElementById("visElemNombre");
    if (nombreElem) nombreElem.innerText = "Todos los elementos visibles";
}

function alternarMenuHerramientasIFC(event) {
    if (event) {
        event.preventDefault();
        event.stopPropagation();
    }
    const menu = document.getElementById("ifcToolsDropdownMenu");
    if (!menu) return;
    const estaVisible = (menu.style.display === "block");
    menu.style.display = estaVisible ? "none" : "block";
}

function ocultarMenuHerramientasIFC() {
    const menu = document.getElementById("ifcToolsDropdownMenu");
    if (menu) menu.style.display = "none";
}

function mostrarGuiaContextual(textoInstruccion) {
    const bar = document.getElementById("ifcContextGuideBar");
    const textEl = document.getElementById("ifcGuideText");
    if (bar && textEl) {
        textEl.innerHTML = textoInstruccion;
        bar.style.display = "flex";
    }
}

function ocultarGuiaContextual() {
    const bar = document.getElementById("ifcContextGuideBar");
    if (bar) bar.style.display = "none";
}

function cancelarHerramientaActiva() {
    if (isMeasureToolActive) {
        desactivarModoMedicion();
        return;
    }
    if (isWalkModeActive) {
        desactivarModoCaminar();
        return;
    }
    if (isPickSlabModeActive) {
        desactivarSeleccionLosa();
        ocultarGuiaContextual();
        return;
    }
    if (isSectionToolActive) alternarPanelCorteIFC();
    cerrarPanelNivelesIFC();
    cerrarPanelVisibilidadBIM();
    cerrarPanelFederacionIFC();
    cerrarPanelClashIFC();
    cerrarPanelSolarIFC();
    cerrarCardPropiedadesIFC();
    ocultarGuiaContextual();
}

function ejecutarHerramientaIFC(herramienta) {
    ocultarMenuHerramientasIFC();

    if (herramienta === 'ISO') cambiarVistaIFC('ISO');
    else if (herramienta === 'FRONTAL') cambiarVistaIFC('FRONTAL');
    else if (herramienta === 'POSTERIOR') cambiarVistaIFC('POSTERIOR');
    else if (herramienta === 'LATERAL_IZQ') cambiarVistaIFC('LATERAL_IZQ');
    else if (herramienta === 'LATERAL_DER') cambiarVistaIFC('LATERAL_DER');
    else if (herramienta === 'PLANTA') cambiarVistaIFC('PLANTA');
    else if (herramienta === 'CORTE') alternarPanelCorteIFC();
    else if (herramienta === 'MEDIR') alternarModoMedicionIFC();
    else if (herramienta === 'NIVELES') alternarPanelNivelesIFC();
    else if (herramienta === 'FEDERACION') alternarPanelFederacionIFC();
    else if (herramienta === 'CLASH') alternarPanelClashIFC();
    else if (herramienta === 'VISIBILIDAD') alternarPanelVisibilidadBIM();
    else if (herramienta === 'CAMINAR') activarSeleccionLosaCaminar();
    else if (herramienta === 'LINEAS') alternarAristasIFC();
    else if (herramienta === 'REJILLA') alternarCuadriculaIFC();
    else if (herramienta === 'PBR_QUALITY') alternarCalidadVisualPBR();
    else if (herramienta === 'ENV_THEME') alternarAmbienteVisorIFC();
    else if (herramienta === 'SOLAR') alternarPanelSolarIFC();
}

function desplegarMenuContextualIFC(event) {
    const menu = document.getElementById("ifcContextMenu");
    const container = document.getElementById("modalIfcContainer");
    if (!menu || !container) return;

    const rect = ifcRenderer.domElement.getBoundingClientRect();
    mousePointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mousePointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(mousePointer, ifcCamera);
    const mallasValidas = ifcMeshesList.filter(m => m.visible);
    const intersects = raycaster.intersectObjects(mallasValidas, false);

    const btnOcultar = document.getElementById("menuOcultarElemento");
    if (intersects.length > 0) {
        lastClickedMesh = intersects[0].object;
        if (btnOcultar) btnOcultar.style.display = "flex";
    } else {
        lastClickedMesh = null;
        if (btnOcultar) btnOcultar.style.display = "none";
    }

    const contRect = container.getBoundingClientRect();
    let posX = event.clientX - contRect.left;
    let posY = event.clientY - contRect.top;

    if (posX + 200 > contRect.width) posX = contRect.width - 205;
    if (posY + 160 > contRect.height) posY = contRect.height - 165;

    menu.style.left = `${posX}px`;
    menu.style.top = `${posY}px`;
    menu.style.display = "flex";
}

function ocultarMenuContextualIFC() {
    const menu = document.getElementById("ifcContextMenu");
    if (menu) menu.style.display = "none";
}

function ocultarElementoSeleccionadoIFC() {
    ocultarMenuContextualIFC();
    if (lastClickedMesh) {
        lastClickedMesh.visible = false;
        cerrarCardPropiedadesIFC();
    }
}

function agregarCapturaABandejaIFC() {
    ocultarMenuContextualIFC();
    ocultarMenuHerramientasIFC();
    if (!ifcRenderer || !ifcScene || !ifcCamera) return;

    ifcRenderer.render(ifcScene, ifcCamera);
    const dataUrl = ifcRenderer.domElement.toDataURL("image/png");

    capturasBandeja.push(dataUrl);
    actualizarBotonBandejaCapturas();

    const btnBandeja = document.getElementById("btnBandejaCapturas");
    if (btnBandeja) {
        btnBandeja.style.transform = "scale(1.15)";
        setTimeout(() => { btnBandeja.style.transform = "scale(1)"; }, 200);
    }

    mostrarGuiaContextual(`📸 <strong>Captura guardada</strong> (${capturasBandeja.length} en bandeja). Haz clic en "Observación" para compilar el informe PDF.`);
}

function actualizarBotonBandejaCapturas() {
    const btn = document.getElementById("btnBandejaCapturas");
    const countSpan = document.getElementById("trayCounter");
    if (!btn) return;

    if (capturasBandeja.length > 0) {
        btn.style.display = "flex";
        if (countSpan) countSpan.innerText = capturasBandeja.length;
    } else {
        btn.style.display = "none";
    }
}

function abrirModalCapturasConsolidadas() {
    if (capturasBandeja.length === 0) return;

    const modal = document.getElementById("capturaConsolidadaModal");
    const countLabel = document.getElementById("capturasCountLabel");
    const checkSubsanacion = document.getElementById("checkSubsanacionGroup");

    if (countLabel) countLabel.innerText = capturasBandeja.length;

    if (checkSubsanacion && currentUser) {
        const esMod = currentUser.cargo.includes("MODELADOR") || currentUser.cargo.includes("SUPER_ADMIN");
        checkSubsanacion.style.display = esMod ? "block" : "none";
    }

    renderizarMiniaturasBandeja();

    if (modal) {
        modal.style.setProperty("display", "flex", "important");
        modal.classList.remove("modal-hidden");
        modal.classList.add("modal-overlay");
    }
}

function renderizarMiniaturasBandeja() {
    const container = document.getElementById("galeriaThumbsContainer");
    const countLabel = document.getElementById("capturasCountLabel");
    if (!container) return;

    container.innerHTML = "";
    if (countLabel) countLabel.innerText = capturasBandeja.length;

    capturasBandeja.forEach((dataUrl, idx) => {
        const item = document.createElement("div");
        item.className = "captura-thumb-item";
        item.innerHTML = `
            <img src="${dataUrl}" alt="Captura ${idx + 1}">
            <button type="button" class="btn-delete-thumb" onclick="eliminarCapturaDeBandeja(${idx})">✕</button>
        `;
        container.appendChild(item);
    });
}

function eliminarCapturaDeBandeja(index) {
    capturasBandeja.splice(index, 1);
    actualizarBotonBandejaCapturas();
    renderizarMiniaturasBandeja();

    if (capturasBandeja.length === 0) {
        cerrarModalCapturasConsolidadas();
    }
}

function cerrarModalCapturasConsolidadas() {
    const modal = document.getElementById("capturaConsolidadaModal");
    if (modal) {
        modal.style.display = "none";
        modal.classList.remove("modal-overlay");
        modal.classList.add("modal-hidden");
    }
}

async function guardarCapturasEnPCLocal() {
    if (capturasBandeja.length === 0) return;

    for (let i = 0; i < capturasBandeja.length; i++) {
        const dataUrl = capturasBandeja[i];
        const numSec = (i + 1 < 10) ? `0${i + 1}` : `${i + 1}`;
        const defaultName = `Captura_${activeProjectCode || 'BIM'}_${numSec}.png`;

        const blob = await (await fetch(dataUrl)).blob();

        if (window.showSaveFilePicker) {
            try {
                const handle = await window.showSaveFilePicker({
                    suggestedName: defaultName,
                    types: [{
                        description: 'Imagen PNG',
                        accept: { 'image/png': ['.png'] },
                    }],
                });
                const writable = await handle.createWritable();
                await writable.write(blob);
                await writable.close();
            } catch (err) {
                if (err.name !== 'AbortError') descargarBlobTradicional(blob, defaultName);
            }
        } else {
            descargarBlobTradicional(blob, defaultName);
        }
    }
}

function descargarBlobTradicional(blob, fileName) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

function extraerNivelesDelModeloIFC() {
    ifcBuildingStoreys = [];
    const baseModelId = ifcFederatedModels[0]?.modelID ?? currentLoadedModelID;
    if (!ifcApiInstance || baseModelId === null) return;

    const listaNivelesRaw = [];

    try {
        const TYPE_BUILDING_STOREY = (window.WebIFC && window.WebIFC.IFCBUILDINGSTOREY) 
            ? window.WebIFC.IFCBUILDINGSTOREY 
            : 3124254112;

        const storeyIDs = ifcApiInstance.GetLineIDsWithType(baseModelId, TYPE_BUILDING_STOREY);
        
        for (let i = 0; i < storeyIDs.size(); i++) {
            const id = storeyIDs.get(i);
            const storey = ifcApiInstance.GetLine(baseModelId, id);
            
            let nombre = `Nivel ${i + 1}`;
            if (storey.Name && storey.Name.value !== undefined) {
                nombre = String(storey.Name.value);
            } else if (storey.LongName && storey.LongName.value !== undefined) {
                nombre = String(storey.LongName.value);
            }

            let elevacionNativa = 0;
            if (storey.Elevation && storey.Elevation.value !== undefined) {
                elevacionNativa = parseFloat(storey.Elevation.value);
            }

            listaNivelesRaw.push({
                id: id,
                nombre: nombre,
                cotaNativa: elevacionNativa
            });
        }
    } catch (e) {
        console.warn("Consulta de IfcBuildingStorey falló:", e);
    }

    if (listaNivelesRaw.length > 0) {
        listaNivelesRaw.sort((a, b) => a.cotaNativa - b.cotaNativa);

        let factorEscala = 1.0;
        const cotaMaximaAbsoluta = Math.max(...listaNivelesRaw.map(n => Math.abs(n.cotaNativa)));
        if (cotaMaximaAbsoluta > 100.0) {
            factorEscala = 0.001;
        }

        ifcBuildingStoreys = listaNivelesRaw.map(lvl => {
            const cotaMetros = lvl.cotaNativa * factorEscala;
            return {
                id: lvl.id,
                nombre: lvl.nombre,
                cotaNativa: cotaMetros,
                cotaEscena: cotaMetros
            };
        });
    } else {
        const totalAltura = ifcModelBounds.size.y || 10;
        const pisosEstimados = Math.max(1, Math.round(totalAltura / 2.80));
        const pasoPiso = totalAltura / pisosEstimados;

        for (let p = 0; p < pisosEstimados; p++) {
            ifcBuildingStoreys.push({
                id: p,
                nombre: (p === 0) ? "1. Piso" : `Piso ${p + 1}`,
                cotaNativa: p * pasoPiso,
                cotaEscena: p * pasoPiso
            });
        }
    }

    renderizarListaNivelesIFC();
}

function renderizarListaNivelesIFC() {
    const listCont = document.getElementById("ifcLevelsList");
    if (!listCont) return;

    if (ifcBuildingStoreys.length === 0) {
        listCont.innerHTML = `<small style="color:#94a3b8;">No se detectaron niveles definidos en el IFC.</small>`;
        return;
    }

    let html = "";
    ifcBuildingStoreys.forEach((lvl) => {
        const cotaDisplay = (lvl.cotaNativa >= 0) ? `+${lvl.cotaNativa.toFixed(2)}` : `${lvl.cotaNativa.toFixed(2)}`;
        html += `
            <div class="ifc-level-item">
                <div>
                    <strong>${lvl.nombre}</strong><br>
                    <small style="color: #38bdf8;">Cota IFC: ${cotaDisplay} m</small>
                </div>
                <div class="ifc-level-actions">
                    <button type="button" class="btn-level-act" style="background: #0284c7; color:#fff;" onclick="cortarEnNivel(${lvl.cotaEscena})" title="Cortar sección en este piso">✂️ Cortar</button>
                    <button type="button" class="btn-level-act" style="background: #10b981; color:#fff;" onclick="caminarEnNivel(${lvl.cotaEscena})" title="Entrar a caminar en este piso">🚶 Entrar</button>
                </div>
            </div>
        `;
    });
    listCont.innerHTML = html;
}

function alternarPanelNivelesIFC() {
    const card = document.getElementById("ifcLevelsCard");
    if (!card) return;

    const visible = (card.style.display === "block");
    if (visible) {
        cerrarPanelNivelesIFC();
    } else {
        abrirHerramientaEnBandeja("ifcLevelsCard");
    }
}

function cerrarPanelNivelesIFC() {
    cerrarHerramientaDeBandeja("ifcLevelsCard");
}

function cortarEnNivel(cotaLosaEscena) {
    if (!ifcClippingPlane) return;

    isSectionToolActive = true;
    abrirHerramientaEnBandeja("ifcSectionToolPanel");

    const radios = document.getElementsByName("clipAxis");
    radios.forEach(r => { if (r.value === 'Y') r.checked = true; });
    ifcClipAxis = 'Y';
    ifcClipInverted = false;
    
    ifcClippingPlane.normal.set(0, -1, 0);
    const cotaCorte = cotaLosaEscena + 1.20;
    ifcClippingPlane.constant = cotaCorte;

    const min = ifcModelBounds.minY || -5;
    const max = ifcModelBounds.maxY || 25;
    const pct = Math.min(100, Math.max(0, ((cotaCorte - min) / (max - min)) * 100));
    const slider = document.getElementById("clipSlider");
    if (slider) slider.value = pct;

    mostrarGuiaContextual("✂️ <strong>Corte de Sección Activo:</strong> Ajuste el nivel o eje en el panel lateral.");
}

function caminarEnNivel(cotaLosaEscena) {
    cerrarPanelNivelesIFC();
    desactivarSeleccionLosa();

    const losasNivel = ifcMeshesList.filter(mesh => {
        if (!mesh.visible || mesh.userData.esPuerta) return false;
        mesh.updateWorldMatrix(true, false);
        const boxMesh = new THREE.Box3().setFromObject(mesh);
        return Math.abs(boxMesh.max.y - cotaLosaEscena) < 0.8;
    });

    let posX = 0;
    let posZ = 0.5;

    if (losasNivel.length > 0) {
        const boxPlanta = new THREE.Box3();
        losasNivel.forEach(m => boxPlanta.expandByObject(m));
        const centroPlanta = boxPlanta.getCenter(new THREE.Vector3());
        posX = centroPlanta.x;
        posZ = centroPlanta.z;
    } else if (ifcModelBounds && ifcModelBounds.center) {
        posX = ifcModelBounds.center.x;
        posZ = ifcModelBounds.center.z;
    }

    iniciarModoCaminarEnCoordenadas(posX, cotaLosaEscena, posZ);
}

function activarSeleccionLosaCaminar() {
    desactivarModoMedicion();
    cerrarCardPropiedadesIFC();
    cerrarPanelNivelesIFC();
    ocultarMenuHerramientasIFC();
    ocultarMenuContextualIFC();

    walkLastKnownPosition = null;
    wasWalkingBeforeMeasure = false;

    isPickSlabModeActive = !isPickSlabModeActive;
    const container = document.getElementById("modalIfcContainer");

    if (isPickSlabModeActive) {
        if (container) container.style.cursor = "pointer";
        mostrarGuiaContextual("🎯 <strong>Toca o haz clic sobre la losa resaltada</strong> para pararte...");
        resaltarLosasTransitables(true);
    } else {
        desactivarModoCaminar();
    }
}

function resaltarLosasTransitables(activar) {
    if (activar) {
        highlightedSlabs.length = 0;
        ifcMeshesList.forEach(mesh => {
            if (!mesh.visible || mesh.userData.esPuerta) return;
            
            const cat = mesh.userData.categoriaBIM || "";
            const esLosaTransitable = (cat === "SLAB" || mesh.userData.esLosa) && cat !== "ROOF" && cat !== "BEAM" && cat !== "COVERING" && cat !== "MEMBER";

            if (esLosaTransitable) {
                highlightedSlabs.push({ mesh: mesh, matOriginal: mesh.material });
                mesh.material = new THREE.MeshStandardMaterial({
                    color: 0x10b981,
                    roughness: 0.3,
                    metalness: 0.1,
                    transparent: true,
                    opacity: 0.65,
                    side: THREE.DoubleSide,
                    clippingPlanes: [ifcClippingPlane]
                });
            }
        });
    } else {
        highlightedSlabs.forEach(item => {
            if (item.mesh && item.matOriginal) {
                item.mesh.material = item.matOriginal;
            }
        });
        highlightedSlabs.length = 0;
    }
}

function desactivarSeleccionLosa() {
    isPickSlabModeActive = false;
    resaltarLosasTransitables(false);
}

function iniciarModoCaminarEnCoordenadas(x, yLosa, z) {
    isWalkModeActive = true;
    isPickSlabModeActive = false;
    resaltarLosasTransitables(false);

    const touchDpad = document.getElementById("walkTouchContainer");
    const container = document.getElementById("modalIfcContainer");
    const esDispositivoTactil = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0) || (window.innerWidth <= 1366);

    if (ifcCamera && ifcControls) {
        const direccionPrevia = new THREE.Vector3();
        ifcCamera.getWorldDirection(direccionPrevia);
        walkYaw = Math.atan2(-direccionPrevia.x, -direccionPrevia.z);
        walkPitch = 0;
    } else {
        walkYaw = Math.PI;
        walkPitch = 0;
    }

    if (ifcControls) {
        ifcControls.enabled = false;
        ifcControls.enableZoom = false;
    }

    walkFixedY = yLosa + 1.65;
    ifcCamera.position.set(x, walkFixedY, z);
    aplicarRotacionCaminar();

    walkLastKnownPosition = ifcCamera.position.clone();

    if (container) container.style.cursor = "move";

    if (esDispositivoTactil) {
        if (touchDpad) touchDpad.style.display = "flex";
        mostrarGuiaContextual("🚶 <strong>Caminata Activa:</strong> Usa el mando táctil para moverte y arrastra para mirar");
    } else {
        mostrarGuiaContextual("🚶 <strong>Modo Caminar:</strong> Usa <strong>W, A, S, D</strong> para moverte y arrastra el ratón para mirar");
    }

    configurarEscuchadoresVisorDiferidos();
}

function desactivarModoCaminar() {
    if (!wasWalkingBeforeMeasure) {
        walkLastKnownPosition = null;
    }

    isWalkModeActive = false;
    isPickSlabModeActive = false;
    resaltarLosasTransitables(false);
    walkMovement.forward = false;
    walkMovement.backward = false;
    walkMovement.left = false;
    walkMovement.right = false;
    walkIsDraggingLook = false;

    const touchDpad = document.getElementById("walkTouchContainer");
    const container = document.getElementById("modalIfcContainer");

    if (touchDpad) touchDpad.style.display = "none";
    if (container) container.style.cursor = "default";
    ocultarGuiaContextual();

    if (ifcControls) {
        ifcControls.enabled = true;
        ifcControls.enableZoom = true;
        const forward = new THREE.Vector3(0, 0, -1).applyEuler(ifcCamera.rotation);
        ifcControls.target.copy(ifcCamera.position).add(forward.multiplyScalar(5));
        ifcControls.update();
    }
}

function aplicarRotacionCaminar() {
    if (!ifcCamera) return;
    const euler = new THREE.Euler(0, 0, 0, 'YXZ');
    euler.x = walkPitch;
    euler.y = walkYaw;
    ifcCamera.quaternion.setFromEuler(euler);
}

function actualizarFisicaCaminar(delta) {
    if (!isWalkModeActive || !ifcCamera) return;

    const moveVector = new THREE.Vector3();
    const forward = new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), walkYaw);
    const right = new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), walkYaw);

    if (walkMovement.forward) moveVector.add(forward);
    if (walkMovement.backward) moveVector.sub(forward);
    if (walkMovement.left) moveVector.sub(right);
    if (walkMovement.right) moveVector.add(right);

    if (moveVector.lengthSq() > 0) {
        moveVector.normalize();
        const pasoDistancia = walkSpeed * delta;
        
        ifcCamera.position.x += moveVector.x * pasoDistancia;
        ifcCamera.position.z += moveVector.z * pasoDistancia;

        walkLastKnownPosition = ifcCamera.position.clone();
    }

    ifcCamera.position.y = walkFixedY;
}

function configurarEscuchadoresVisorDiferidos() {
    if (walkListenersConfigured) return;
    setupWalkKeyboardListeners();
    setupWalkTouchListeners();
    walkListenersConfigured = true;
}

function setupWalkKeyboardListeners() {
    window.addEventListener('keydown', (e) => {
        if (!isWalkModeActive || isPickSlabModeActive) return;
        const key = e.key.toLowerCase();
        if (key === 'w' || key === 'arrowup') walkMovement.forward = true;
        if (key === 's' || key === 'arrowdown') walkMovement.backward = true;
        if (key === 'a' || key === 'arrowleft') walkMovement.left = true;
        if (key === 'd' || key === 'arrowright') walkMovement.right = true;
    });

    window.addEventListener('keyup', (e) => {
        if (!isWalkModeActive || isPickSlabModeActive) return;
        const key = e.key.toLowerCase();
        if (key === 'w' || key === 'arrowup') walkMovement.forward = false;
        if (key === 's' || key === 'arrowdown') walkMovement.backward = false;
        if (key === 'a' || key === 'arrowleft') walkMovement.left = false;
        if (key === 'd' || key === 'arrowright') walkMovement.right = false;
    });
}

function setupWalkTouchListeners() {
    const bindBtn = (id, direction) => {
        const btn = document.getElementById(id);
        if (!btn) return;

        const start = (e) => {
            if (e.cancelable) e.preventDefault();
            e.stopPropagation();
            walkMovement[direction] = true;
        };

        const stop = (e) => {
            e.stopPropagation();
            walkMovement[direction] = false;
        };

        btn.addEventListener('pointerdown', start, { passive: false });
        btn.addEventListener('pointerup', stop, { passive: false });
        btn.addEventListener('pointercancel', stop, { passive: false });

        btn.addEventListener('touchstart', start, { passive: false });
        btn.addEventListener('touchend', stop, { passive: false });
        btn.addEventListener('touchcancel', stop, { passive: false });

        btn.addEventListener('mousedown', start);
        btn.addEventListener('mouseup', stop);
    };

    bindBtn('btnWalkForward', 'forward');
    bindBtn('btnWalkBackward', 'backward');
    bindBtn('btnWalkLeft', 'left');
    bindBtn('btnWalkRight', 'right');

    window.addEventListener('pointerup', () => {
        walkMovement.forward = false;
        walkMovement.backward = false;
        walkMovement.left = false;
        walkMovement.right = false;
    });
    window.addEventListener('touchend', () => {
        walkMovement.forward = false;
        walkMovement.backward = false;
        walkMovement.left = false;
        walkMovement.right = false;
    });
    window.addEventListener('mouseup', () => {
        walkMovement.forward = false;
        walkMovement.backward = false;
        walkMovement.left = false;
        walkMovement.right = false;
    });
}

function ajustarVistaModeloIFC() {
    if (!ifcCamera || !ifcControls) return;
    walkLastKnownPosition = null;
    wasWalkingBeforeMeasure = false;
    desactivarModoCaminar();
    if (isMeasureToolActive) desactivarModoMedicion();
    cerrarPanelNivelesIFC();
    ocultarMenuHerramientasIFC();
    ocultarMenuContextualIFC();
    const d = ifcModelBounds.maxDim || 25;
    const cx = ifcModelBounds.center.x;
    const cy = ifcModelBounds.center.y;
    const cz = ifcModelBounds.center.z;
    ifcCamera.position.set(cx + d * 1.3, cy + (d * 0.8), cz + d * 1.3);
    ifcControls.target.copy(ifcModelBounds.center);
    ifcControls.update();
}

function cambiarVistaIFC(tipo) {
    if (!ifcCamera || !ifcControls) return;
    walkLastKnownPosition = null;
    wasWalkingBeforeMeasure = false;
    desactivarModoCaminar();
    if (isMeasureToolActive) desactivarModoMedicion();
    cerrarPanelNivelesIFC();
    ocultarMenuHerramientasIFC();
    ocultarMenuContextualIFC();
    const d = ifcModelBounds.maxDim || 25;
    const cx = ifcModelBounds.center.x;
    const cy = ifcModelBounds.center.y;
    const cz = ifcModelBounds.center.z;

    if (tipo === 'ISO') {
        ifcCamera.position.set(cx + d * 1.3, cy + (d * 0.8), cz + d * 1.3);
    } else if (tipo === 'FRONTAL') {
        ifcCamera.position.set(cx, cy, cz + d * 1.8);
    } else if (tipo === 'POSTERIOR') {
        ifcCamera.position.set(cx, cy, cz - d * 1.8);
    } else if (tipo === 'LATERAL_IZQ') {
        ifcCamera.position.set(cx - d * 1.8, cy, cz);
    } else if (tipo === 'LATERAL_DER') {
        ifcCamera.position.set(cx + d * 1.8, cy, cz);
    } else if (tipo === 'PLANTA') {
        ifcCamera.position.set(cx, cy + (d * 2.2), cz + 0.001);
    } else if (tipo === 'INFERIOR') {
        ifcCamera.position.set(cx, cy - (d * 2.2), cz + 0.001);
    }

    ifcControls.target.copy(ifcModelBounds.center);
    ifcControls.update();
}

function alternarCuadriculaIFC() {
    if (ifcGridHelper) ifcGridHelper.visible = !ifcGridHelper.visible;
}

function alternarAristasIFC() {
    ifcEdgesVisible = !ifcEdgesVisible;
    ifcEdgesList.forEach(line => {
        if (line) line.visible = ifcEdgesVisible;
    });
}

function alternarModoMedicionIFC() {
    isMeasureToolActive = !isMeasureToolActive;
    const container = document.getElementById("modalIfcContainer");

    if (isMeasureToolActive) {
        wasWalkingBeforeMeasure = isWalkModeActive;
        walkMovement.forward = false;
        walkMovement.backward = false;
        walkMovement.left = false;
        walkMovement.right = false;
        walkIsDraggingLook = false;

        cerrarCardPropiedadesIFC();
        abrirHerramientaEnBandeja("ifcMeasureCard");
        if (container) container.style.cursor = "crosshair";
        limpiarMedicionIFC();
        mostrarGuiaContextual("📏 <strong>Medición 3D:</strong> Haz clic en el primer punto (A)...");
    } else {
        desactivarModoMedicion();
    }
}

function desactivarModoMedicion() {
    isMeasureToolActive = false;
    const container = document.getElementById("modalIfcContainer");
    const touchDpad = document.getElementById("walkTouchContainer");

    cerrarHerramientaDeBandeja("ifcMeasureCard");
    limpiarMedicionIFC();

    if (wasWalkingBeforeMeasure && isWalkModeActive) {
        if (container) container.style.cursor = "move";
        const esDispositivoTactil = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0) || (window.innerWidth <= 1366);
        if (esDispositivoTactil && touchDpad) {
            touchDpad.style.display = "flex";
            mostrarGuiaContextual("🚶 <strong>Caminata Activa:</strong> Usa el mando táctil para moverte y arrastra para mirar");
        } else {
            mostrarGuiaContextual("🚶 <strong>Modo Caminar:</strong> Usa <strong>W, A, S, D</strong> para moverte y arrastra el ratón para mirar");
        }
    } else {
        if (container && !isWalkModeActive) container.style.cursor = "default";
        ocultarGuiaContextual();
    }

    wasWalkingBeforeMeasure = false;
}

function limpiarMedicionIFC() {
    measurePoints = [];
    measureVisualObjects.forEach(obj => {
        if (ifcScene) ifcScene.remove(obj);
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) obj.material.dispose();
    });
    measureVisualObjects.length = 0;

    const status = document.getElementById("ifcMeasureStatus");
    const dataDiv = document.getElementById("ifcMeasureData");
    if (status) {
        status.innerText = "Toca o haz clic en el Punto A...";
        status.style.color = "#fbbf24";
    }
    if (dataDiv) dataDiv.style.display = "none";
}

function procesarClickMedicion(intersectPoint) {
    if (measurePoints.length >= 2) {
        limpiarMedicionIFC();
    }

    measurePoints.push(intersectPoint.clone());

    const esPuntoA = (measurePoints.length === 1);
    const colorEsfera = esPuntoA ? 0x38bdf8 : 0x10b981;

    const sphereGeo = new THREE.SphereGeometry(0.18, 16, 16);
    const sphereMat = new THREE.MeshBasicMaterial({ 
        color: colorEsfera, 
        depthTest: false,
        depthWrite: false 
    });
    const sphereMesh = new THREE.Mesh(sphereGeo, sphereMat);
    sphereMesh.renderOrder = 9999;
    sphereMesh.position.copy(intersectPoint);
    ifcScene.add(sphereMesh);
    measureVisualObjects.push(sphereMesh);

    const status = document.getElementById("ifcMeasureStatus");
    const dataDiv = document.getElementById("ifcMeasureData");

    if (esPuntoA) {
        if (status) {
            status.innerText = "📍 Punto A fijado. Toca el Punto B...";
            status.style.color = "#38bdf8";
        }
        mostrarGuiaContextual("📍 <strong>Punto A fijado:</strong> Haz clic en el segundo punto (B)...");
    } else {
        const p1 = measurePoints[0];
        const p2 = measurePoints[1];

        const lineGeo = new THREE.BufferGeometry().setFromPoints([p1, p2]);
        const lineMat = new THREE.LineBasicMaterial({ 
            color: 0x10b981, 
            depthTest: false,
            depthWrite: false 
        });
        const lineObj = new THREE.Line(lineGeo, lineMat);
        lineObj.renderOrder = 9998;
        ifcScene.add(lineObj);
        measureVisualObjects.push(lineObj);

        const distReal = p1.distanceTo(p2);
        const distY = Math.abs(p2.y - p1.y);
        const distXZ = Math.sqrt(Math.pow(p2.x - p1.x, 2) + Math.pow(p2.z - p1.z, 2));

        if (status) {
            status.innerText = "✅ Medición completada:";
            status.style.color = "#10b981";
        }
        if (dataDiv) {
            dataDiv.style.setProperty("display", "block", "important");
            const elReal = document.getElementById("measureDistReal");
            const elY = document.getElementById("measureDistY");
            const elXZ = document.getElementById("measureDistXZ");
            if (elReal) elReal.innerText = `${distReal.toFixed(2)} m`;
            if (elY) elY.innerText = `${distY.toFixed(2)} m`;
            if (elXZ) elXZ.innerText = `${distXZ.toFixed(2)} m`;
        }
        mostrarGuiaContextual(`✅ <strong>Distancia Real:</strong> ${distReal.toFixed(2)} m | ΔY: ${distY.toFixed(2)} m`);
    }
}

function alternarPanelCorteIFC() {
    const card = document.getElementById("ifcSectionToolPanel");
    if (!card) return;

    isSectionToolActive = !isSectionToolActive;
    if (isSectionToolActive) {
        abrirHerramientaEnBandeja("ifcSectionToolPanel");
        configurarPlanoCorte();
        mostrarGuiaContextual("✂️ <strong>Caja de Sección:</strong> Mueva la barra lateral para ajustar la cota de corte");
    } else {
        cerrarHerramientaDeBandeja("ifcSectionToolPanel");
        if (ifcClippingPlane) ifcClippingPlane.constant = 5000;
        ocultarGuiaContextual();
    }
}

function configurarPlanoCorte() {
    if (!ifcClippingPlane) return;
    const radios = document.getElementsByName("clipAxis");
    radios.forEach(r => { if (r.checked) ifcClipAxis = r.value; });

    let normal = new THREE.Vector3(0, -1, 0);
    if (ifcClipAxis === 'X') normal.set(-1, 0, 0);
    else if (ifcClipAxis === 'Z') normal.set(0, 0, -1);

    if (ifcClipInverted) normal.negate();
    ifcClippingPlane.normal.copy(normal);

    const slider = document.getElementById("clipSlider");
    if (slider) actualizarPosicionCorte(slider.value);
}

function actualizarPosicionCorte(valPercent) {
    if (!ifcClippingPlane) return;
    const pct = parseFloat(valPercent) / 100;
    let min = 0, max = 0;

    if (ifcClipAxis === 'Y') {
        min = ifcModelBounds.minY || -5;
        max = ifcModelBounds.maxY || 25;
    } else if (ifcClipAxis === 'X') {
        min = ifcModelBounds.center.x - (ifcModelBounds.size.x / 2);
        max = ifcModelBounds.center.x + (ifcModelBounds.size.x / 2);
    } else if (ifcClipAxis === 'Z') {
        min = ifcModelBounds.center.z - (ifcModelBounds.size.z / 2);
        max = ifcModelBounds.center.z + (ifcModelBounds.size.z / 2);
    }

    const currentPos = min + (max - min) * pct;
    ifcClippingPlane.constant = ifcClipInverted ? -currentPos : currentPos;
}

function invertirPlanoCorte() {
    ifcClipInverted = !ifcClipInverted;
    configurarPlanoCorte();
}

function onIfcModelClick(event) {
    if (!ifcRenderer || !ifcCamera) return;

    const rect = ifcRenderer.domElement.getBoundingClientRect();
    mousePointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mousePointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(mousePointer, ifcCamera);
    
    const mallasValidas = ifcMeshesList.filter(m => m.visible);
    const intersects = raycaster.intersectObjects(mallasValidas, false);

    if (intersects.length > 0) {
        let hit = null;

        for (let i = 0; i < intersects.length; i++) {
            const p = intersects[i].point;
            if (ifcClippingPlane && isSectionToolActive) {
                if (ifcClippingPlane.distanceToPoint(p) < 0) {
                    continue;
                }
            }
            hit = intersects[i];
            break;
        }

        if (!hit) return;

        if (isPickSlabModeActive) {
            iniciarModoCaminarEnCoordenadas(hit.point.x, hit.point.y, hit.point.z);
            return;
        }

        if (isMeasureToolActive) {
            procesarClickMedicion(hit.point);
            return;
        }

        lastClickedMesh = hit.object;

        const visNombre = document.getElementById("visElemNombre");
        const btnOcultarVis = document.getElementById("btnVisOcultarSeleccionado");
        if (visNombre) {
            const catLabel = ifcCategoriesMap[hit.object.userData.categoriaBIM]?.label || hit.object.userData.categoriaBIM;
            visNombre.innerText = `[${hit.object.userData.disciplina || 'BIM'}] ${catLabel} (ID: ${hit.object.userData.expressID || 'N/A'})`;
        }
        if (btnOcultarVis) {
            btnOcultarVis.disabled = false;
            btnOcultarVis.style.cursor = "pointer";
        }

        resaltarElementoIFC(hit.object);
        mostrarPropiedadesElementoIFC(hit.object.userData);
    }
}

function resaltarElementoIFC(mesh) {
    obtenerMaterialesResaltadoReutilizables();
    if (highlightedMesh && originalMaterial) {
        highlightedMesh.material = originalMaterial;
    }
    highlightedMesh = mesh;
    originalMaterial = mesh.material;
    mesh.material = ifcHighlightSelectMaterial;
}

async function mostrarPropiedadesElementoIFC(userData) {
    const card = document.getElementById("ifcPropertyCard");
    const title = document.getElementById("ifcPropTitle");
    const content = document.getElementById("ifcPropContent");
    if (!card || !content) return;

    abrirHerramientaEnBandeja("ifcPropertyCard");
    title.innerText = `[${userData.disciplina || 'BIM'}] Elemento (ID: ${userData.expressID || 'N/A'})`;

    let html = `
        <div style="margin-bottom: 4px;"><strong>Modelo Origen:</strong> <span style="color:#38bdf8;">${userData.fileName || 'Principal'}</span></div>
        <div style="margin-bottom: 4px;"><strong>Disciplina:</strong> ${userData.disciplina || 'ARQ'}</div>
        <div style="margin-bottom: 4px;"><strong>ExpressID:</strong> ${userData.expressID}</div>
        <div style="margin-bottom: 4px;"><strong>Familia BIM:</strong> ${ifcCategoriesMap[userData.categoriaBIM]?.label || userData.categoriaBIM}</div>
    `;

    if (ifcApiInstance && userData.modelID !== undefined && userData.expressID !== undefined) {
        try {
            const props = ifcApiInstance.GetLine(userData.modelID, userData.expressID);
            if (props) {
                const tipoClase = (props.__proto__ && props.__proto__.constructor) ? props.__proto__.constructor.name : 'IfcElement';
                html += `
                    <div style="margin-bottom: 4px;"><strong>Tipo IFC:</strong> ${tipoClase}</div>
                    ${props.Name && props.Name.value ? `<div style="margin-bottom: 4px;"><strong>Nombre:</strong> ${props.Name.value}</div>` : ''}
                    ${props.ObjectType && props.ObjectType.value ? `<div style="margin-bottom: 4px;"><strong>Objeto:</strong> ${props.ObjectType.value}</div>` : ''}
                    ${props.Tag && props.Tag.value ? `<div style="margin-bottom: 4px;"><strong>Tag / Marca:</strong> ${props.Tag.value}</div>` : ''}
                `;
            }

            if (typeof ifcApiInstance.properties !== "undefined" && typeof ifcApiInstance.properties.getPropertySets === "function") {
                const psets = await ifcApiInstance.properties.getPropertySets(userData.modelID, userData.expressID, true);
                if (psets && psets.length > 0) {
                    html += `<div style="margin-top:8px; padding-top:6px; border-top:1px solid #334155;"><strong style="color:#fbbf24; font-size:0.72rem;">Property Sets (Psets)</strong></div>`;
                    psets.slice(0, 6).forEach(pset => {
                        const psetName = pset.Name?.value || "Propiedades";
                        const hasProps = pset.HasProperties || [];
                        if (hasProps.length === 0) return;
                        html += `<div style="margin-top:4px; font-size:0.7rem; color:#38bdf8; font-weight:bold;">${psetName}</div>`;
                        hasProps.slice(0, 8).forEach(pr => {
                            const k = pr.Name?.value || "";
                            const v = pr.NominalValue?.value ?? "";
                            if (k && v !== "") {
                                html += `<div style="font-size:0.68rem; color:#cbd5e1; padding-left:6px;">• <strong>${k}:</strong> ${v}</div>`;
                            }
                        });
                    });
                }
            }
        } catch (e) {
            console.warn("Propiedad/Pset no consultable directamente:", e);
        }
    }

    content.innerHTML = html;
}

function cerrarCardPropiedadesIFC() {
    cerrarHerramientaDeBandeja("ifcPropertyCard");
    if (highlightedMesh && originalMaterial) {
        highlightedMesh.material = originalMaterial;
        highlightedMesh = null;
        originalMaterial = null;
    }
}
