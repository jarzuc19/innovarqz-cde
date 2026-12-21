/**
 * ============================================================================
 * MOTOR DE CRONOGRAMA TIDP, KPIs EN VIVO Y ÓRDENES DE CAMBIO (OC) - ISO 19650
 * Archivo: modules/tidp-kpi-engine.js
 * Versión: 3.0.1 (Fix scope global de variables CDE) - InnovArqZ Soluciones Integrales
 * ============================================================================
 */

(function () {
    "use strict";

    let cachedBep = null;
    let cachedMilestones = [];
    let cachedChangeOrders = [];
    let ocSignatureCanvas = null;
    let ocSignatureCtx = null;
    let isDrawingOcSig = false;
    let hasDrawnOcSig = false;
    let activeOcPendingApproval = null;
    let editTidpDraftRows = [];

    // Helpers seguros para leer variables de nivel superior de app.js
    function getDb() {
        return typeof supabaseClient !== "undefined" ? supabaseClient : window.supabaseClient;
    }
    function getWebhook() {
        return typeof WEBHOOK_APPS_SCRIPT !== "undefined" ? WEBHOOK_APPS_SCRIPT : window.WEBHOOK_APPS_SCRIPT;
    }
    function getUser() {
        return typeof currentUser !== "undefined" ? currentUser : window.currentUser;
    }
    function getProjectId() {
        return typeof activeProjectId !== "undefined" ? activeProjectId : window.activeProjectId;
    }
    function getProjectCode() {
        return typeof activeProjectCode !== "undefined" ? activeProjectCode : window.activeProjectCode;
    }

    function esDirectivoCDE() {
        const u = getUser();
        if (!u || !u.cargo) return false;
        const c = u.cargo;
        return c.includes("SUPER_ADMIN") || c.includes("Director General") || c.includes("BIM Manager");
    }

    function obtenerHoyIso() {
        return new Date().toISOString().split("T")[0];
    }

    function sumarDiasFecha(fechaStr, dias) {
        const base = new Date(fechaStr + "T12:00:00");
        base.setDate(base.getDate() + (parseInt(dias, 10) || 0));
        return base.toISOString().split("T")[0];
    }

    function calcularDiferenciaDias(fechaPactada, fechaComparacion) {
        const f1 = new Date(fechaPactada + "T12:00:00");
        const f2 = new Date(fechaComparacion + "T12:00:00");
        return Math.round((f2.getTime() - f1.getTime()) / (1000 * 60 * 60 * 24));
    }

    // =========================================================================
    // 1. CARGA Y CRUCE AUTOMÁTICO CONTRA BITÁCORA (audit_logs)
    // =========================================================================
    async function cargarYRenderizarTableroTidpKpi() {
        const container = document.getElementById("tidpKpiDashboardContainer");
        const proyId = getProjectId();
        const db = getDb();

        if (!container) return;
        if (!proyId || !db) {
            container.innerHTML = `<div style="padding:16px; text-align:center; color:#94a3b8; font-size:0.82rem;">Seleccione un proyecto activo en el menú superior para visualizar su BEP, cronograma TIDP y KPIs.</div>`;
            return;
        }

        container.innerHTML = `<div style="padding:16px; text-align:center; color:#94a3b8; font-size:0.82rem;">⏳ Analizando cumplimiento contractual BEP / TIDP y bitácora...</div>`;

        try {
            const [resBep, resMil, resOc, resLogs] = await Promise.all([
                db.from("project_bep").select("*").eq("proyecto_id", proyId).maybeSingle(),
                db.from("project_milestones").select("*").eq("proyecto_id", proyId).order("fecha_pactada", { ascending: true }),
                db.from("project_change_orders").select("*").eq("proyecto_id", proyId).order("creado_en", { ascending: false }),
                db.from("audit_logs").select("*").eq("proyecto_id", proyId).eq("activo", true).order("id", { ascending: false })
            ]);

            cachedBep = resBep.data || null;
            cachedMilestones = resMil.data || [];
            cachedChangeOrders = resOc.data || [];
            const logsActivos = resLogs.data || [];

            const entregablesReales = logsActivos.filter(f => {
                const nom = f.archivo_nombre || "";
                if (nom.includes("_OLD_") || nom.includes("_RETIRED_") || f.estado_destino === "04_ARCHIVED") return false;
                if (
                    nom.startsWith("ACTA_DECISION_CLIENTE") ||
                    nom.startsWith("NOTA_TECNICA_") ||
                    nom.startsWith("CARGA DE ENTREGABLE") ||
                    nom.startsWith("PROMOCIÓN_") ||
                    nom.startsWith("CARGA_LOTE_ENTREGABLES") ||
                    nom.startsWith("EXPORTACION_BITACORA")
                ) return false;
                return true;
            });

            const hoy = obtenerHoyIso();
            const raicesProgramadasSet = new Set();
            let cumplidosCount = 0;
            let enRevisionCount = 0;
            let retrasadosCount = 0;
            const statsDisciplina = {};

            const hitosEvaluados = cachedMilestones.map(m => {
                const raiz = (m.raiz_iso_esperada || "").trim().toUpperCase();
                raicesProgramadasSet.add(raiz);

                const disc = (m.disciplina || "ARQ").toUpperCase();
                if (!statsDisciplina[disc]) statsDisciplina[disc] = { total: 0, cumplidos: 0 };
                statsDisciplina[disc].total++;

                const coincidencias = entregablesReales.filter(f => {
                    const p = (f.archivo_nombre || "").split("_");
                    if (p.length < 6) return false;
                    return p.slice(0, 5).join("_").toUpperCase() === raiz;
                });

                const enPublished = coincidencias.find(f => f.estado_destino === "03_PUBLISHED");
                const enShared = coincidencias.find(f => f.estado_destino === "02_SHARED");
                const enWip = coincidencias.find(f => f.estado_destino === "01_WIP");

                let semaforo = "PENDIENTE";
                let badgeHtml = "";
                let fechaRealStr = "—";
                let desfaseTexto = "";

                if (m.estado_manual === "PAUSADO_OC") {
                    semaforo = "PAUSADO_OC";
                    badgeHtml = `<span class="badge" style="background:#f59e0b; color:#0f172a;">⏸️ Pausado por OC</span>`;
                } else if (m.contenedor_meta === "03_PUBLISHED" && enPublished) {
                    semaforo = "CUMPLIDO";
                    cumplidosCount++;
                    statsDisciplina[disc].cumplidos++;
                    fechaRealStr = (enPublished.version || "").split(" ")[0] || hoy;
                    const diff = calcularDiferenciaDias(m.fecha_pactada, fechaRealStr);
                    desfaseTexto = diff <= 0 ? `(${Math.abs(diff)}d adelanto)` : `(+${diff}d desfase)`;
                    badgeHtml = `<span class="badge" style="background:#10b981; color:#fff;">🟢 Aprobado</span>`;
                } else if (m.contenedor_meta === "02_SHARED" && (enShared || enPublished)) {
                    semaforo = "CUMPLIDO";
                    cumplidosCount++;
                    statsDisciplina[disc].cumplidos++;
                    const ref = enPublished || enShared;
                    fechaRealStr = (ref.version || "").split(" ")[0] || hoy;
                    const diff = calcularDiferenciaDias(m.fecha_pactada, fechaRealStr);
                    desfaseTexto = diff <= 0 ? `(${Math.abs(diff)}d adelanto)` : `(+${diff}d desfase)`;
                    badgeHtml = `<span class="badge" style="background:#10b981; color:#fff;">🟢 Entregado</span>`;
                } else if (enShared && m.contenedor_meta === "03_PUBLISHED") {
                    semaforo = "EN_REVISION";
                    enRevisionCount++;
                    fechaRealStr = (enShared.version || "").split(" ")[0] || "En SHARED";
                    badgeHtml = `<span class="badge" style="background:#0284c7; color:#fff;">🔵 En Revisión (SHARED)</span>`;
                } else {
                    const diasRestantes = calcularDiferenciaDias(hoy, m.fecha_pactada);
                    if (diasRestantes < 0) {
                        semaforo = "RETRASADO";
                        retrasadosCount++;
                        badgeHtml = `<span class="badge" style="background:#ef4444; color:#fff;">🔴 Retrasado (${Math.abs(diasRestantes)}d)</span>`;
                    } else if (diasRestantes <= 3) {
                        semaforo = "RIESGO";
                        badgeHtml = `<span class="badge" style="background:#d97706; color:#fff;">🟡 Vence en ${diasRestantes}d</span>`;
                    } else {
                        badgeHtml = `<span class="badge" style="background:#334155; color:#cbd5e1;">⏳ Programado (${diasRestantes}d)</span>`;
                    }
                    if (enWip) fechaRealStr = "En 01_WIP";
                }

                return {
                    ...m,
                    semaforo,
                    badgeHtml,
                    fechaRealStr,
                    desfaseTexto
                };
            });

            const adicionalesNoProgramados = entregablesReales.filter(f => {
                const p = (f.archivo_nombre || "").split("_");
                if (p.length < 6) return false;
                const raizF = p.slice(0, 5).join("_").toUpperCase();
                return !raicesProgramadasSet.has(raizF);
            });

            const totalHitos = hitosEvaluados.length;
            const pctAvanceGlobal = totalHitos > 0 ? Math.round((cumplidosCount / totalHitos) * 100) : 0;

            renderizarHtmlTablero({
                container,
                bep: cachedBep,
                hitosEvaluados,
                changeOrders: cachedChangeOrders,
                pctAvanceGlobal,
                cumplidosCount,
                totalHitos,
                enRevisionCount,
                retrasadosCount,
                statsDisciplina,
                adicionalesCount: adicionalesNoProgramados.length
            });
        } catch (err) {
            container.innerHTML = `<div style="padding:12px; color:#ef4444; font-size:0.8rem;">⚠️ Error al calcular KPIs/TIDP: ${err.message}</div>`;
        }
    }

    function renderizarHtmlTablero({
        container,
        bep,
        hitosEvaluados,
        changeOrders,
        pctAvanceGlobal,
        cumplidosCount,
        totalHitos,
        enRevisionCount,
        retrasadosCount,
        statsDisciplina,
        adicionalesCount
    }) {
        const esAdmin = esDirectivoCDE();
        const u = getUser();
        const esCliente = u && u.cargo === "CLIENTE";
        const ocPendiente = changeOrders.find(o => o.estado === "PENDIENTE");

        let html = "";

        if (ocPendiente && (esCliente || esAdmin)) {
            html += `
                <div style="background:rgba(217, 119, 6, 0.12); border:1px solid #d97706; border-left:4px solid #d97706; border-radius:8px; padding:12px; margin-bottom:12px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
                    <div>
                        <strong style="color:#fbbf24; font-size:0.86rem;">📑 Orden de Cambio Pendiente de Aprobación (${ocPendiente.numero_oc})</strong>
                        <div style="font-size:0.78rem; color:#f8fafc; margin-top:2px;">${ocPendiente.titulo}</div>
                        <small style="color:#cbd5e1;">Impacto Plazo: <strong>+${ocPendiente.dias_adicionales} días</strong> | Ajuste Económico: <strong>$ ${Number(ocPendiente.valor_adicional || 0).toLocaleString("es-CO")} COP</strong></small>
                    </div>
                    <div>
                        <button type="button" class="btn-primary" style="background:#10b981; font-size:0.76rem;" onclick="TidpKpiEngine.abrirModalFirmaOrdenCambio('${ocPendiente.id}')">✍️ Revisar y Firmar ${ocPendiente.numero_oc}</button>
                    </div>
                </div>
            `;
        }

        html += `
            <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap:8px; margin-bottom:12px;">
                <div style="background:#0f172a; border:1px solid #334155; border-radius:8px; padding:10px;">
                    <small style="color:#94a3b8; font-size:0.7rem;">CUMPLIMIENTO BEP / TIDP</small>
                    <div style="font-size:1.35rem; font-weight:bold; color:#10b981; margin:2px 0;">${pctAvanceGlobal}%</div>
                    <small style="color:#cbd5e1; font-size:0.72rem;">${cumplidosCount} de ${totalHitos} hitos aprobados</small>
                </div>
                <div style="background:#0f172a; border:1px solid #334155; border-radius:8px; padding:10px;">
                    <small style="color:#94a3b8; font-size:0.7rem;">EN REVISIÓN (SHARED)</small>
                    <div style="font-size:1.35rem; font-weight:bold; color:#38bdf8; margin:2px 0;">${enRevisionCount}</div>
                    <small style="color:#cbd5e1; font-size:0.72rem;">Esperando publicación A1</small>
                </div>
                <div style="background:#0f172a; border:1px solid #334155; border-radius:8px; padding:10px;">
                    <small style="color:#94a3b8; font-size:0.7rem;">HITOS VENCIDOS</small>
                    <div style="font-size:1.35rem; font-weight:bold; color:${retrasadosCount > 0 ? '#ef4444' : '#64748b'}; margin:2px 0;">${retrasadosCount}</div>
                    <small style="color:#cbd5e1; font-size:0.72rem;">Fuera de fecha pactada</small>
                </div>
                <div style="background:#0f172a; border:1px solid #334155; border-radius:8px; padding:10px;">
                    <small style="color:#94a3b8; font-size:0.7rem;">ENTREGABLES AUXILIARES</small>
                    <div style="font-size:1.35rem; font-weight:bold; color:#fbbf24; margin:2px 0;">+${adicionalesCount}</div>
                    <small style="color:#cbd5e1; font-size:0.72rem;">Fuera de matriz TIDP</small>
                </div>
            </div>
        `;

        let barrasDiscHtml = "";
        Object.keys(statsDisciplina).forEach(disc => {
            const st = statsDisciplina[disc];
            const pctD = st.total > 0 ? Math.round((st.cumplidos / st.total) * 100) : 0;
            barrasDiscHtml += `
                <div style="margin-bottom:6px;">
                    <div style="display:flex; justify-content:space-between; font-size:0.72rem; margin-bottom:2px;">
                        <strong style="color:#f8fafc;">${disc}</strong>
                        <span style="color:#38bdf8;">${st.cumplidos}/${st.total} (${pctD}%)</span>
                    </div>
                    <div style="width:100%; height:6px; background:#1e293b; border-radius:4px; overflow:hidden;">
                        <div style="width:${pctD}%; height:100%; background:#10b981; transition:width 0.3s;"></div>
                    </div>
                </div>
            `;
        });

        html += `
            <div style="background:#0f172a; border:1px solid #334155; border-radius:8px; padding:10px 12px; margin-bottom:12px;">
                <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
                    <div>
                        <strong style="color:#f8fafc; font-size:0.82rem;">📘 Línea Base BEP: <span style="color:#d97706;">Versión ${bep ? bep.version_bep : 'Sin BEP'}</span></strong>
                        ${bep && bep.url_pdf_bep ? `<a href="${bep.url_pdf_bep}" target="_blank" style="margin-left:8px; font-size:0.72rem; color:#38bdf8; text-decoration:none;">📄 Abrir PDF Oficial BEP</a>` : ''}
                    </div>
                    <div style="display:flex; gap:6px; flex-wrap:wrap;">
                        ${esAdmin ? `<button type="button" class="btn-secondary" style="font-size:0.72rem; padding:4px 10px; border-color:#38bdf8; color:#38bdf8;" onclick="TidpKpiEngine.abrirModalEditarBepTidp()">⚙️ Editar BEP / TIDP</button>` : ''}
                        ${esAdmin ? `<button type="button" class="btn-secondary" style="font-size:0.72rem; padding:4px 10px; border-color:#d97706; color:#fbbf24;" onclick="TidpKpiEngine.abrirModalNuevaOrdenCambio()">⚠️ Registrar Orden de Cambio (OC)</button>` : ''}
                    </div>
                </div>
                ${barrasDiscHtml ? `<div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap:10px; padding-top:6px; border-top:1px solid #1e293b;">${barrasDiscHtml}</div>` : ''}
            </div>
        `;

        html += `
            <div style="overflow-x:auto; border:1px solid #334155; border-radius:8px; background:#0b1120; margin-bottom:12px;">
                <table style="width:100%; border-collapse:collapse; font-size:0.75rem;">
                    <thead>
                        <tr style="background:#0f172a; color:#94a3b8; text-align:left;">
                            <th style="padding:7px;">Hito / Fase</th>
                            <th style="padding:7px;">Raíz ISO Esperada</th>
                            <th style="padding:7px;">Entregable</th>
                            <th style="padding:7px;">Meta</th>
                            <th style="padding:7px;">Fecha Pactada</th>
                            <th style="padding:7px;">Fecha Real</th>
                            <th style="padding:7px;">Estado ISO</th>
                        </tr>
                    </thead>
                    <tbody>
        `;

        if (hitosEvaluados.length === 0) {
            html += `<tr><td colspan="7" style="padding:14px; text-align:center; color:#64748b;">Este proyecto aún no tiene hitos TIDP configurados. Pulse "⚙️ Editar BEP / TIDP" para crearlos.</td></tr>`;
        } else {
            hitosEvaluados.forEach(h => {
                const reprogramadoBadge = (h.fecha_pactada_original && h.fecha_pactada !== h.fecha_pactada_original)
                    ? `<br><small style="color:#fbbf24; font-size:0.65rem;">Orig: ${h.fecha_pactada_original}</small>`
                    : "";
                html += `
                    <tr style="border-bottom:1px solid #1e293b;">
                        <td style="padding:7px; font-weight:bold; color:#f8fafc;">${h.fase_hito}</td>
                        <td style="padding:7px; color:#38bdf8; font-weight:bold;">${h.raiz_iso_esperada}</td>
                        <td style="padding:7px; color:#cbd5e1;">${h.descripcion_entregable}</td>
                        <td style="padding:7px;"><small style="color:#94a3b8;">${h.contenedor_meta === '02_SHARED' ? 'SHARED' : 'PUBLISHED'}</small></td>
                        <td style="padding:7px; color:#f8fafc; white-space:nowrap;">${h.fecha_pactada}${reprogramadoBadge}</td>
                        <td style="padding:7px; color:#cbd5e1; white-space:nowrap;">${h.fechaRealStr} <small style="color:#94a3b8;">${h.desfaseTexto}</small></td>
                        <td style="padding:7px;">${h.badgeHtml}</td>
                    </tr>
                `;
            });
        }
        html += `</tbody></table></div>`;

        if (changeOrders.length > 0) {
            html += `
                <div style="background:#0f172a; border:1px solid #334155; border-radius:8px; padding:10px 12px;">
                    <strong style="color:#fbbf24; font-size:0.8rem; display:block; margin-bottom:6px;">📑 Registro Histórico de Órdenes de Cambio (OC)</strong>
                    <table style="width:100%; border-collapse:collapse; font-size:0.74rem;">
                        <thead>
                            <tr style="border-bottom:1px solid #334155; color:#94a3b8; text-align:left;">
                                <th style="padding:5px;">Código</th>
                                <th style="padding:5px;">Requerimiento</th>
                                <th style="padding:5px;">Plazo</th>
                                <th style="padding:5px;">Valor</th>
                                <th style="padding:5px;">Estado</th>
                                <th style="padding:5px;">Documento</th>
                            </tr>
                        </thead>
                        <tbody>
            `;
            changeOrders.forEach(o => {
                const badgeOc = o.estado === "APROBADA"
                    ? `<span class="badge" style="background:#10b981;">✅ Aprobada</span>`
                    : (o.estado === "RECHAZADA" ? `<span class="badge" style="background:#ef4444;">❌ Rechazada</span>` : `<span class="badge" style="background:#d97706;">⏳ Pendiente Firma</span>`);
                const docLink = o.url_pdf_oc
                    ? `<a href="${o.url_pdf_oc}" target="_blank" style="color:#38bdf8; text-decoration:none;">📄 Ver PDF</a>`
                    : `<small style="color:#64748b;">En trámite</small>`;
                html += `
                    <tr style="border-bottom:1px solid #1e293b;">
                        <td style="padding:5px; font-weight:bold; color:#f8fafc;">${o.numero_oc}</td>
                        <td style="padding:5px; color:#cbd5e1;">${o.titulo}</td>
                        <td style="padding:5px; color:#fbbf24;">+${o.dias_adicionales}d</td>
                        <td style="padding:5px; color:#10b981;">$ ${Number(o.valor_adicional || 0).toLocaleString("es-CO")}</td>
                        <td style="padding:5px;">${badgeOc}</td>
                        <td style="padding:5px;">${docLink}</td>
                    </tr>
                `;
            });
            html += `</tbody></table></div>`;
        }

        container.innerHTML = html;
    }

    // =========================================================================
    // 2. CREACIÓN DE ORDEN DE CAMBIO (DIRECTOR / BIM MANAGER)
    // =========================================================================
    let cachedSoportesTecnicosOC = [];

    async function cargarOpcionesSoporteOC() {
        const select = document.getElementById("ocSoporteSelect");
        const proyId = getProjectId();
        const db = getDb();
        if (!select || !proyId || !db) return;

        select.innerHTML = `<option value="">-- Ninguno (Orden de Cambio directa sin informe previo) --</option>`;
        cachedSoportesTecnicosOC = [];

        const { data: logs } = await db
            .from("audit_logs")
            .select("*")
            .eq("proyecto_id", proyId)
            .eq("activo", true)
            .order("id", { ascending: false })
            .limit(40);

        (logs || []).forEach(l => {
            const nom = l.archivo_nombre || "";
            const url = l.drive_file_url || "";
            if (nom.includes("_OLD_") || nom.includes("_RETIRED_")) return;

            if (nom.startsWith("NOTA_TECNICA_AJUSTES_SOLICITADOS") || nom.startsWith("NOTA_TECNICA_CORRECCION_MODELADOR")) {
                const partes = url.split(" | Detalle: ");
                const asunto = partes[0] || nom;
                let detalle = partes[1] || "";
                let enlacePdf = "";
                if (detalle.includes(" | Reporte: ")) {
                    const sp = detalle.split(" | Reporte: ");
                    detalle = sp[0];
                    enlacePdf = sp[1];
                } else if (detalle.includes(" | Imagen: ")) {
                    const sp = detalle.split(" | Imagen: ");
                    detalle = sp[0];
                    enlacePdf = sp[1];
                }
                const itemId = `NOTA_${l.id}`;
                cachedSoportesTecnicosOC.push({
                    id: itemId,
                    etiqueta: `[Hilo Técnico] ${asunto} (${l.version || ""})`,
                    asunto: asunto,
                    detalle: detalle,
                    referencia: enlacePdf ? `Observacion Hilo (${l.version}) | Evidencia: ${enlacePdf}` : `Observacion Hilo (${l.version})`,
                    url: enlacePdf
                });
            }
            else if (nom.includes("_INF_") && !nom.includes("_INF_LOG_") && nom.toLowerCase().endsWith(".pdf")) {
                const itemId = `INF_${l.id}`;
                cachedSoportesTecnicosOC.push({
                    id: itemId,
                    etiqueta: `[Informe 3D PDF] ${nom} (${l.version || ""})`,
                    asunto: `Alcance derivado de informe técnico ${nom}`,
                    detalle: `Sustentado en el informe de inspección técnica ${nom} registrado el ${l.version || ""}.`,
                    referencia: `${nom} (${url})`,
                    url: url
                });
            }
        });

        cachedSoportesTecnicosOC.forEach(item => {
            select.innerHTML += `<option value="${item.id}">${item.etiqueta}</option>`;
        });
    }

    function alSeleccionarSoporteOC(itemId) {
        const hiddenUrl = document.getElementById("ocSoporteUrlHidden");
        const tituloInp = document.getElementById("ocTituloInput");
        const justInp = document.getElementById("ocJustificacionInput");

        if (!itemId) {
            if (hiddenUrl) hiddenUrl.value = "";
            return;
        }
        const found = cachedSoportesTecnicosOC.find(x => x.id === itemId);
        if (!found) return;

        if (hiddenUrl) hiddenUrl.value = found.referencia;
        if (tituloInp && !tituloInp.value.trim()) {
            tituloInp.value = found.asunto;
        }
        if (justInp) {
            const prefijo = `[Soporte Técnico: ${found.referencia}]\n`;
            if (!justInp.value.includes("[Soporte Técnico:")) {
                justInp.value = prefijo + (found.detalle || justInp.value);
            }
        }
    }

    async function abrirModalNuevaOrdenCambio(datosPrecarga = null) {
        if (!getProjectId()) return;
        if (typeof registrarAperturaModalEnHistorial === "function") {
            registrarAperturaModalEnHistorial("changeOrderCreateModal");
        }

        const nextNum = String(cachedChangeOrders.length + 1).padStart(2, "0");
        const inputNum = document.getElementById("ocNumeroInput");
        if (inputNum) inputNum.value = `OC-${nextNum}`;

        const tituloInp = document.getElementById("ocTituloInput");
        const justInp = document.getElementById("ocJustificacionInput");
        const hiddenUrl = document.getElementById("ocSoporteUrlHidden");
        if (tituloInp) tituloInp.value = "";
        if (justInp) justInp.value = "";
        if (hiddenUrl) hiddenUrl.value = "";

        const tbodyNewHitos = document.getElementById("ocNewMilestonesBody");
        if (tbodyNewHitos) tbodyNewHitos.innerHTML = "";

        await cargarOpcionesSoporteOC();

        if (datosPrecarga) {
            if (tituloInp && datosPrecarga.asunto) tituloInp.value = datosPrecarga.asunto;
            const refTexto = datosPrecarga.enlaceReporte
                ? `Observacion Hilo (${datosPrecarga.fecha || ""}) | Reporte: ${datosPrecarga.enlaceReporte}`
                : `Observacion Hilo (${datosPrecarga.fecha || ""})`;
            if (hiddenUrl) hiddenUrl.value = refTexto;
            if (justInp) {
                justInp.value = `[Soporte Técnico: ${refTexto}]\n${datosPrecarga.detalle || ""}`;
            }
            const select = document.getElementById("ocSoporteSelect");
            if (select && datosPrecarga.logId) {
                const targetVal = `NOTA_${datosPrecarga.logId}`;
                if (Array.from(select.options).some(o => o.value === targetVal)) {
                    select.value = targetVal;
                }
            }
        }

        const modal = document.getElementById("changeOrderCreateModal");
        if (modal) {
            modal.style.display = "flex";
            modal.classList.remove("modal-hidden");
            modal.classList.add("modal-overlay");
        }
    }

    function cerrarModalNuevaOrdenCambio(triggerHistory = true) {
        const modal = document.getElementById("changeOrderCreateModal");
        if (modal) {
            modal.style.display = "none";
            modal.classList.remove("modal-overlay");
            modal.classList.add("modal-hidden");
        }
        if (triggerHistory && window.history.state && window.history.state.modalOpen) {
            window.history.back();
        }
    }

    function agregarFilaEntregableOC() {
        const tbody = document.getElementById("ocNewMilestonesBody");
        if (!tbody) return;
        const codigo = getProjectCode() || "PRY2026-001";
        const fechaDef = sumarDiasFecha(obtenerHoyIso(), 10);

        const tr = document.createElement("tr");
        tr.style.borderBottom = "1px solid #1e293b";
        tr.innerHTML = `
            <td style="padding:4px;"><input type="text" class="oc-h-fase" value="Anexo OC" style="font-size:0.72rem; padding:4px; width:100px;"></td>
            <td style="padding:4px;"><input type="text" class="oc-h-raiz" value="${codigo}_INNO_ZZ_PL_ARQ" style="font-size:0.72rem; padding:4px; width:155px; color:#38bdf8; font-weight:bold;"></td>
            <td style="padding:4px;"><input type="text" class="oc-h-desc" placeholder="Descripción entregable adicional" style="font-size:0.72rem; padding:4px; width:165px;"></td>
            <td style="padding:4px;"><input type="date" class="oc-h-fecha" value="${fechaDef}" style="font-size:0.72rem; padding:4px;"></td>
            <td style="padding:4px;"><button type="button" onclick="this.closest('tr').remove()" style="background:none; border:none; color:#ef4444; cursor:pointer;">🗑️</button></td>
        `;
        tbody.appendChild(tr);
    }

    async function guardarNuevaOrdenCambio(e) {
        if (e) e.preventDefault();
        const proyId = getProjectId();
        const proyCode = getProjectCode();
        const db = getDb();

        const numeroOc = document.getElementById("ocNumeroInput")?.value.trim() || "OC-01";
        const titulo = document.getElementById("ocTituloInput")?.value.trim() || "";
        const justificacion = document.getElementById("ocJustificacionInput")?.value.trim() || "";
        const diasAdd = parseInt(document.getElementById("ocDiasInput")?.value || "0", 10) || 0;
        const valorAdd = parseFloat(document.getElementById("ocValorInput")?.value || "0") || 0;
        const pausarHitos = document.getElementById("ocPausarHitosCheck")?.checked || false;

        if (!titulo || !justificacion) {
            alert("⚠️ Complete el título y la justificación técnica de la Orden de Cambio.");
            return;
        }

        if (typeof mostrarProgresoCircular === "function") {
            mostrarProgresoCircular(40, `Registrando Orden de Cambio ${numeroOc}...`);
        }

        try {
            const { data: ocInserted, error: errOc } = await db
                .from("project_change_orders")
                .insert([{
                    proyecto_id: proyId,
                    numero_oc: numeroOc,
                    titulo: titulo,
                    justificacion_tecnica: justificacion,
                    dias_adicionales: diasAdd,
                    valor_adicional: valorAdd,
                    estado: "PENDIENTE"
                }])
                .select()
                .single();

            if (errOc) throw errOc;

            const filasDom = document.querySelectorAll("#ocNewMilestonesBody tr");
            const nuevosHitos = [];
            filasDom.forEach(tr => {
                const fase = tr.querySelector(".oc-h-fase")?.value.trim() || numeroOc;
                const raiz = tr.querySelector(".oc-h-raiz")?.value.trim().toUpperCase() || "";
                const desc = tr.querySelector(".oc-h-desc")?.value.trim() || "Entregable adicional OC";
                const fecha = tr.querySelector(".oc-h-fecha")?.value || obtenerHoyIso();
                if (raiz) {
                    const p = raiz.split("_");
                    nuevosHitos.push({
                        proyecto_id: proyId,
                        orden_cambio_id: ocInserted.id,
                        fase_hito: `${numeroOc}: ${fase}`,
                        descripcion_entregable: desc,
                        raiz_iso_esperada: raiz,
                        disciplina: p.length >= 5 ? p[4] : "ARQ",
                        contenedor_meta: "03_PUBLISHED",
                        fecha_pactada: fecha,
                        fecha_pactada_original: fecha,
                        estado_manual: "PAUSADO_OC"
                    });
                }
            });

            if (nuevosHitos.length > 0) {
                await db.from("project_milestones").insert(nuevosHitos);
            }

            if (pausarHitos) {
                await db
                    .from("project_milestones")
                    .update({ estado_manual: "PAUSADO_OC" })
                    .eq("proyecto_id", proyId)
                    .eq("estado_manual", "AUTO");
            }

            await db.from("audit_logs").insert([{
                proyecto_id: proyId,
                archivo_nombre: `NOTA_TECNICA_ORDEN_CAMBIO_${numeroOc}`,
                estado_origen: "02_SHARED",
                estado_destino: "03_PUBLISHED",
                drive_file_url: `${numeroOc}: ${titulo} (+${diasAdd} días) | Detalle: Pendiente de firma digital del cliente.`,
                version: new Date().toLocaleString("es-CO"),
                activo: true
            }]);

            if (typeof mostrarProgresoCircular === "function") {
                mostrarProgresoCircular(100, "Orden de Cambio emitida");
                setTimeout(ocultarProgresoCircular, 250);
            }

            try {
                await fetch(getWebhook(), {
                    method: "POST",
                    headers: { "Content-Type": "text/plain;charset=utf-8" },
                    body: JSON.stringify({
                        accion: "NOTIFICAR_ORDEN_CAMBIO",
                        evento: "EMITIDA",
                        proyecto_id: proyId,
                        codigo_proyecto: proyCode,
                        numero_oc: numeroOc,
                        titulo: titulo,
                        justificacion: justificacion,
                        dias_adicionales: diasAdd,
                        valor_adicional: valorAdd
                    })
                });
            } catch (eNotif) { console.warn(eNotif); }

            cerrarModalNuevaOrdenCambio();
            alert(`✅ Orden de Cambio ${numeroOc} emitida. El cliente ya puede revisarla y firmarla desde la pestaña "📅 Hitos TIDP & KPIs".`);
            await cargarYRenderizarTableroTidpKpi();
            if (typeof cargarTimelineActividad === "function") cargarTimelineActividad();
        } catch (err) {
            if (typeof ocultarProgresoCircular === "function") ocultarProgresoCircular();
            alert("⚠️ Error al emitir Orden de Cambio: " + err.message);
        }
    }

    // =========================================================================
    // 3. FIRMA BIOMÉTRICA DE ORDEN DE CAMBIO POR EL CLIENTE Y RECALIBRACIÓN BEP
    // =========================================================================
    function setupOcSignaturePad() {
        ocSignatureCanvas = document.getElementById("ocSignatureCanvas");
        if (!ocSignatureCanvas) return;
        ocSignatureCtx = ocSignatureCanvas.getContext("2d");
        ocSignatureCtx.lineWidth = 2.4;
        ocSignatureCtx.lineCap = "round";
        ocSignatureCtx.lineJoin = "round";
        ocSignatureCtx.strokeStyle = "#0f172a";

        const getPos = (e) => {
            const rect = ocSignatureCanvas.getBoundingClientRect();
            const cx = e.clientX !== undefined ? e.clientX : (e.touches?.[0]?.clientX || 0);
            const cy = e.clientY !== undefined ? e.clientY : (e.touches?.[0]?.clientY || 0);
            return {
                x: (cx - rect.left) * (ocSignatureCanvas.width / rect.width),
                y: (cy - rect.top) * (ocSignatureCanvas.height / rect.height)
            };
        };

        ocSignatureCanvas.onpointerdown = (e) => {
            isDrawingOcSig = true;
            const p = getPos(e);
            ocSignatureCtx.beginPath();
            ocSignatureCtx.moveTo(p.x, p.y);
        };
        ocSignatureCanvas.onpointermove = (e) => {
            if (!isDrawingOcSig) return;
            const p = getPos(e);
            ocSignatureCtx.lineTo(p.x, p.y);
            ocSignatureCtx.stroke();
            hasDrawnOcSig = true;
        };
        window.addEventListener("pointerup", () => { isDrawingOcSig = false; });
    }

    function limpiarFirmaOC() {
        if (ocSignatureCanvas && ocSignatureCtx) {
            ocSignatureCtx.clearRect(0, 0, ocSignatureCanvas.width, ocSignatureCanvas.height);
            hasDrawnOcSig = false;
        }
    }

    function abrirModalFirmaOrdenCambio(ocId) {
        const ocObj = cachedChangeOrders.find(o => o.id === ocId);
        if (!ocObj) return;
        activeOcPendingApproval = ocObj;

        if (typeof registrarAperturaModalEnHistorial === "function") {
            registrarAperturaModalEnHistorial("changeOrderSignModal");
        }

        const summaryBox = document.getElementById("ocSignSummaryBox");
        if (summaryBox) {
            summaryBox.innerHTML = `
                <strong style="color:#fbbf24;">${ocObj.numero_oc} — ${ocObj.titulo}</strong>
                <p style="font-size:0.76rem; color:#cbd5e1; margin:4px 0;">${ocObj.justificacion_tecnica}</p>
                <div style="font-size:0.75rem; color:#10b981;">
                    ⏱️ Ampliación de plazo: <strong>+${ocObj.dias_adicionales} días</strong> &nbsp;|&nbsp;
                    💰 Ajuste económico: <strong>$ ${Number(ocObj.valor_adicional || 0).toLocaleString("es-CO")} COP</strong>
                </div>
            `;
        }

        const u = getUser();
        const signerInput = document.getElementById("ocSignerNameInput");
        if (signerInput && u) signerInput.value = u.nombre_completo || "";

        const modal = document.getElementById("changeOrderSignModal");
        if (modal) {
            modal.style.display = "flex";
            modal.classList.remove("modal-hidden");
            modal.classList.add("modal-overlay");
        }
        setTimeout(setupOcSignaturePad, 50);
    }

    function cerrarModalFirmaOrdenCambio(triggerHistory = true) {
        const modal = document.getElementById("changeOrderSignModal");
        if (modal) {
            modal.style.display = "none";
            modal.classList.remove("modal-overlay");
            modal.classList.add("modal-hidden");
        }
        if (triggerHistory && window.history.state && window.history.state.modalOpen) {
            window.history.back();
        }
    }

    async function ejecutarAprobacionOrdenCambio(e) {
        if (e) e.preventDefault();
        if (!activeOcPendingApproval) return;

        const proyId = getProjectId();
        const proyCode = getProjectCode();
        const db = getDb();
        const u = getUser();

        const nombreFirmante = document.getElementById("ocSignerNameInput")?.value.trim() || "";
        const docFirmante = document.getElementById("ocSignerDocInput")?.value.trim() || "";
        const cargoFirmante = document.getElementById("ocSignerRoleInput")?.value.trim() || "Propietario / Contratante";

        if (!nombreFirmante || !docFirmante) {
            alert("⚠️ Ingrese nombre completo y documento de identificación.");
            return;
        }
        if (!hasDrawnOcSig || !ocSignatureCanvas) {
            alert("⚠️ Trace su firma manuscrita en el recuadro antes de aprobar.");
            return;
        }

        if (!confirm(`¿Confirma aprobar y firmar digitalmente la ${activeOcPendingApproval.numero_oc}?`)) return;

        try {
            if (typeof mostrarProgresoCircular === "function") {
                mostrarProgresoCircular(25, `1/3 Compilando PDF oficial ${activeOcPendingApproval.numero_oc}...`);
            }

            const sigDataUrl = ocSignatureCanvas.toDataURL("image/png");
            const hitosDeEstaOc = cachedMilestones.filter(m => m.orden_cambio_id === activeOcPendingApproval.id);

            const { data: proyInfo } = await db
                .from("proyectos")
                .select("*")
                .eq("id", proyId)
                .single();

            let soporteDetectado = "";
            const matchSoporte = (activeOcPendingApproval.justificacion_tecnica || "").match(/\[Soporte Técnico:\s*([^\]]+)\]/);
            if (matchSoporte) soporteDetectado = matchSoporte[1].trim();

            const ocPdf = await window.OcGenerator.generarDocumentoOrdenCambio({
                proyecto: proyInfo || { codigo_proyecto: proyCode },
                bep: cachedBep || { version_bep: "A1" },
                oc: { ...activeOcPendingApproval, soporte_tecnico_ref: soporteDetectado },
                hitosNuevos: hitosDeEstaOc,
                firmante: {
                    nombre: nombreFirmante,
                    documento: docFirmante,
                    cargo: cargoFirmante,
                    signaturePng: sigDataUrl
                },
                director: u || {}
            });

            if (typeof mostrarProgresoCircular === "function") {
                mostrarProgresoCircular(55, "2/3 Recalibrando cronograma TIDP y versión del BEP...");
            }

            const diasSumar = parseInt(activeOcPendingApproval.dias_adicionales || 0, 10);
            for (const m of cachedMilestones) {
                const nuevaFecha = (m.orden_cambio_id === activeOcPendingApproval.id || diasSumar <= 0)
                    ? m.fecha_pactada
                    : sumarDiasFecha(m.fecha_pactada, diasSumar);

                await db
                    .from("project_milestones")
                    .update({
                        fecha_pactada: nuevaFecha,
                        estado_manual: "AUTO"
                    })
                    .eq("id", m.id);
            }

            let nuevaVersionBep = "A2";
            if (cachedBep && cachedBep.version_bep) {
                const numActual = parseInt(cachedBep.version_bep.replace(/[^0-9]/g, ""), 10) || 1;
                nuevaVersionBep = `A${numActual + 1}`;
            }

            if (typeof mostrarProgresoCircular === "function") {
                mostrarProgresoCircular(80, "3/3 Custodiando Orden de Cambio firmada en 03_PUBLISHED...");
            }

            const resUpload = await fetch(getWebhook(), {
                method: "POST",
                headers: { "Content-Type": "text/plain;charset=utf-8" },
                body: JSON.stringify({
                    accion: "IMPORTAR_LOTE",
                    proyecto_id: proyId,
                    codigo_proyecto: proyCode,
                    usuario_nombre: nombreFirmante,
                    items: [{
                        nombre_iso: ocPdf.fileName,
                        estado_destino: "03_PUBLISHED",
                        tipo_carga: "DIRECTA",
                        file_base64: ocPdf.base64,
                        mime_type: "application/pdf"
                    }]
                })
            });
            const dataUpload = await resUpload.json();

            let urlPdfOcDrive = "";
            if (dataUpload.status === "success") {
                const { data: logOc } = await db
                    .from("audit_logs")
                    .select("drive_file_url")
                    .eq("proyecto_id", proyId)
                    .eq("archivo_nombre", ocPdf.fileName)
                    .order("id", { ascending: false })
                    .limit(1)
                    .single();
                urlPdfOcDrive = logOc?.drive_file_url || "";
            }

            await db
                .from("project_change_orders")
                .update({
                    estado: "APROBADA",
                    firmante_nombre: nombreFirmante,
                    firmante_documento: docFirmante,
                    hash_sha256: ocPdf.hashSha256,
                    url_pdf_oc: urlPdfOcDrive,
                    aprobado_en: new Date().toISOString()
                })
                .eq("id", activeOcPendingApproval.id);

            if (cachedBep) {
                await db
                    .from("project_bep")
                    .update({ version_bep: nuevaVersionBep, actualizado_en: new Date().toISOString() })
                    .eq("proyecto_id", proyId);
            }

            if (typeof mostrarProgresoCircular === "function") {
                mostrarProgresoCircular(100, `¡${activeOcPendingApproval.numero_oc} aprobada y cronograma actualizado!`);
                setTimeout(ocultarProgresoCircular, 300);
            }

            try {
                await fetch(getWebhook(), {
                    method: "POST",
                    headers: { "Content-Type": "text/plain;charset=utf-8" },
                    body: JSON.stringify({
                        accion: "NOTIFICAR_ORDEN_CAMBIO",
                        evento: "APROBADA",
                        proyecto_id: proyId,
                        codigo_proyecto: proyCode,
                        numero_oc: activeOcPendingApproval.numero_oc,
                        titulo: activeOcPendingApproval.titulo,
                        dias_adicionales: diasSumar,
                        url_pdf_oc: urlPdfOcDrive,
                        firmante_nombre: nombreFirmante
                    })
                });
            } catch (eNotifAp) { console.warn(eNotifAp); }

            cerrarModalFirmaOrdenCambio();
            limpiarFirmaOC();
            alert(`✅ ¡${activeOcPendingApproval.numero_oc} aprobada y firmada!\n• Documento custodiado en 03_PUBLISHED.\n• Cronograma TIDP recalibrado (+${diasSumar} días).\n• BEP actualizado a versión ${nuevaVersionBep}.`);
            await cargarYRenderizarTableroTidpKpi();
            if (typeof loadFiles === "function") loadFiles();
            if (typeof cargarTimelineActividad === "function") cargarTimelineActividad();
        } catch (err) {
            if (typeof ocultarProgresoCircular === "function") ocultarProgresoCircular();
            alert("⚠️ Error al aprobar Orden de Cambio: " + err.message);
        }
    }

    // =========================================================================
    // 4. EDICIÓN DIRECTA DE BEP Y CRONOGRAMA TIDP (PROYECTOS EXISTENTES - v3.0)
    // =========================================================================
    function abrirModalEditarBepTidp() {
        if (!getProjectId()) return;
        if (typeof registrarAperturaModalEnHistorial === "function") {
            registrarAperturaModalEnHistorial("editBepTidpModal");
        }

        const bep = cachedBep || {};
        document.getElementById("editBepVersionInput").value = bep.version_bep || "A1";
        document.getElementById("editBepCoordenadasInput").value = bep.sistema_coordenadas || "MAGNA-SIRGAS / Origen Nacional (EPSG:9377)";
        document.getElementById("editBepUnidadesInput").value = bep.unidades_modelado || "Metros (m) — Precisión 0.001";
        document.getElementById("editBepLodInput").value = bep.lod_objetivo || "LOD 300 / LOD 350";
        document.getElementById("editBepClashInput").value = bep.tolerancia_clash || "10 mm críticas / 25 mm menores";
        document.getElementById("editBepSoftwareInput").value = bep.software_autorizado || "Revit, AutoCAD, Civil 3D, IFC 2x3 / IFC 4";
        document.getElementById("editBepNivelesInput").value = Array.isArray(bep.niveles_oficiales)
            ? bep.niveles_oficiales.join(", ")
            : (bep.niveles_oficiales || "SB1, ZZ, 01, 02, RF");
        document.getElementById("editBepRondasInput").value = bep.rondas_ajuste_max !== undefined ? bep.rondas_ajuste_max : 2;
        document.getElementById("editBepAlcanceInput").value = bep.alcance_general || "";

        editTidpDraftRows = (cachedMilestones || []).map(m => ({
            id: m.id,
            fase_hito: m.fase_hito || "",
            raiz_iso_esperada: m.raiz_iso_esperada || "",
            descripcion_entregable: m.descripcion_entregable || "",
            contenedor_meta: m.contenedor_meta || "03_PUBLISHED",
            fecha_pactada: m.fecha_pactada || obtenerHoyIso(),
            fecha_pactada_original: m.fecha_pactada_original || m.fecha_pactada || obtenerHoyIso(),
            estado_manual: m.estado_manual || "AUTO"
        }));

        renderizarTablaEditTidp();

        const modal = document.getElementById("editBepTidpModal");
        if (modal) {
            modal.style.display = "flex";
            modal.classList.remove("modal-hidden");
            modal.classList.add("modal-overlay");
        }
    }

    function cerrarModalEditarBepTidp(triggerHistory = true) {
        const modal = document.getElementById("editBepTidpModal");
        if (modal) {
            modal.style.display = "none";
            modal.classList.remove("modal-overlay");
            modal.classList.add("modal-hidden");
        }
        if (triggerHistory && window.history.state && window.history.state.modalOpen) {
            window.history.back();
        }
    }

    function renderizarTablaEditTidp() {
        const tbody = document.getElementById("editTidpTableBody");
        if (!tbody) return;

        if (editTidpDraftRows.length === 0) {
            tbody.innerHTML = `<tr><td colspan="6" style="padding:12px; text-align:center; color:#64748b;">No hay hitos en este proyecto. Pulse "+ Añadir Hito" para agregar entregables programados.</td></tr>`;
            return;
        }

        tbody.innerHTML = "";
        editTidpDraftRows.forEach((r, idx) => {
            tbody.innerHTML += `
                <tr style="border-bottom:1px solid #1e293b;">
                    <td style="padding:4px;">
                        <input type="text" value="${r.fase_hito}" onchange="TidpKpiEngine._updateEditRow(${idx}, 'fase_hito', this.value)" style="font-size:0.72rem; padding:4px; width:125px;">
                    </td>
                    <td style="padding:4px;">
                        <input type="text" value="${r.raiz_iso_esperada}" onchange="TidpKpiEngine._updateEditRow(${idx}, 'raiz_iso_esperada', this.value.toUpperCase())" style="font-size:0.72rem; padding:4px; width:165px; color:#38bdf8; font-weight:bold;">
                    </td>
                    <td style="padding:4px;">
                        <input type="text" value="${r.descripcion_entregable}" onchange="TidpKpiEngine._updateEditRow(${idx}, 'descripcion_entregable', this.value)" style="font-size:0.72rem; padding:4px; width:170px;">
                    </td>
                    <td style="padding:4px;">
                        <select onchange="TidpKpiEngine._updateEditRow(${idx}, 'contenedor_meta', this.value)" style="font-size:0.72rem; padding:4px;">
                            <option value="02_SHARED" ${r.contenedor_meta === "02_SHARED" ? "selected" : ""}>SHARED</option>
                            <option value="03_PUBLISHED" ${r.contenedor_meta === "03_PUBLISHED" ? "selected" : ""}>PUBLISHED</option>
                        </select>
                    </td>
                    <td style="padding:4px;">
                        <input type="date" value="${r.fecha_pactada}" onchange="TidpKpiEngine._updateEditRow(${idx}, 'fecha_pactada', this.value)" style="font-size:0.72rem; padding:4px;">
                    </td>
                    <td style="padding:4px; text-align:center;">
                        <button type="button" onclick="TidpKpiEngine.eliminarFilaEditTidp(${idx})" style="background:none; border:none; color:#ef4444; cursor:pointer;">🗑️</button>
                    </td>
                </tr>
            `;
        });
    }

    function _updateEditRow(idx, field, val) {
        if (editTidpDraftRows[idx]) {
            editTidpDraftRows[idx][field] = val;
        }
    }

    function agregarFilaEditTidp() {
        const codigo = getProjectCode() || "PRY2026-001";
        const fechaDef = sumarDiasFecha(obtenerHoyIso(), 15);
        editTidpDraftRows.push({
            id: null,
            fase_hito: `Hito ${editTidpDraftRows.length + 1}: Entrega Técnica`,
            raiz_iso_esperada: `${codigo}_INNO_ZZ_PL_ARQ`,
            descripcion_entregable: "Entregable programado",
            contenedor_meta: "03_PUBLISHED",
            fecha_pactada: fechaDef,
            fecha_pactada_original: fechaDef,
            estado_manual: "AUTO"
        });
        renderizarTablaEditTidp();
    }

    function eliminarFilaEditTidp(idx) {
        editTidpDraftRows.splice(idx, 1);
        renderizarTablaEditTidp();
    }

    async function guardarEdicionBepTidp(e) {
        if (e) e.preventDefault();
        const proyId = getProjectId();
        const proyCode = getProjectCode();
        const db = getDb();
        const u = getUser();
        if (!proyId) return;

        const btnSave = document.getElementById("btnSaveEditBepTidp");
        if (btnSave && btnSave.disabled) return;
        if (btnSave) btnSave.disabled = true;

        try {
            if (typeof mostrarProgresoCircular === "function") {
                mostrarProgresoCircular(25, "1/3 Actualizando parámetros técnicos del BEP...");
            }

            const versionBep = document.getElementById("editBepVersionInput")?.value.trim().toUpperCase() || "A1";
            const nivelesArr = (document.getElementById("editBepNivelesInput")?.value || "ZZ, 01, RF")
                .split(",")
                .map(s => s.trim().toUpperCase())
                .filter(Boolean);

            const bepPayload = {
                proyecto_id: proyId,
                version_bep: versionBep,
                plantilla_tipo: cachedBep?.plantilla_tipo || "Personalizado",
                sistema_coordenadas: document.getElementById("editBepCoordenadasInput")?.value.trim() || "MAGNA-SIRGAS / Origen Nacional (EPSG:9377)",
                unidades_modelado: document.getElementById("editBepUnidadesInput")?.value.trim() || "Metros (m) — Precisión 0.001",
                lod_objetivo: document.getElementById("editBepLodInput")?.value.trim() || "LOD 300 / LOD 350",
                tolerancia_clash: document.getElementById("editBepClashInput")?.value.trim() || "10 mm críticas / 25 mm menores",
                software_autorizado: document.getElementById("editBepSoftwareInput")?.value.trim() || "Revit, AutoCAD, Civil 3D, IFC 2x3 / IFC 4",
                niveles_oficiales: nivelesArr,
                rondas_ajuste_max: parseInt(document.getElementById("editBepRondasInput")?.value || "2", 10) || 2,
                alcance_general: document.getElementById("editBepAlcanceInput")?.value.trim() || "",
                actualizado_en: new Date().toISOString()
            };

            const { error: errBep } = await db
                .from("project_bep")
                .upsert([bepPayload], { onConflict: "proyecto_id" });
            if (errBep) throw errBep;

            if (typeof mostrarProgresoCircular === "function") {
                mostrarProgresoCircular(55, "2/3 Sincronizando cronograma de hitos TIDP...");
            }

            const idsConservados = new Set(editTidpDraftRows.filter(r => r.id).map(r => r.id));
            const idsAEliminar = (cachedMilestones || []).filter(m => !idsConservados.has(m.id)).map(m => m.id);
            if (idsAEliminar.length > 0) {
                await db.from("project_milestones").delete().in("id", idsAEliminar);
            }

            const hitosValidos = editTidpDraftRows.filter(r => r.raiz_iso_esperada && r.fecha_pactada);
            for (const r of hitosValidos) {
                const raizLimpia = r.raiz_iso_esperada.trim().toUpperCase();
                const partes = raizLimpia.split("_");
                const disc = partes.length >= 5 ? partes[4] : "ARQ";

                if (r.id) {
                    await db
                        .from("project_milestones")
                        .update({
                            fase_hito: r.fase_hito.trim(),
                            raiz_iso_esperada: raizLimpia,
                            descripcion_entregable: r.descripcion_entregable.trim(),
                            disciplina: disc,
                            contenedor_meta: r.contenedor_meta || "03_PUBLISHED",
                            fecha_pactada: r.fecha_pactada
                        })
                        .eq("id", r.id);
                } else {
                    await db
                        .from("project_milestones")
                        .insert([{
                            proyecto_id: proyId,
                            fase_hito: r.fase_hito.trim(),
                            raiz_iso_esperada: raizLimpia,
                            descripcion_entregable: r.descripcion_entregable.trim(),
                            disciplina: disc,
                            contenedor_meta: r.contenedor_meta || "03_PUBLISHED",
                            fecha_pactada: r.fecha_pactada,
                            fecha_pactada_original: r.fecha_pactada,
                            estado_manual: "AUTO"
                        }]);
                }
            }

            const recompilarPdf = document.getElementById("editBepRecompilarPdfCheck")?.checked;
            if (recompilarPdf && window.BepGenerator && typeof window.BepGenerator.generarDocumentoBEP === "function") {
                if (typeof mostrarProgresoCircular === "function") {
                    mostrarProgresoCircular(80, "3/3 Recompilando PDF oficial del BEP en 03_PUBLISHED...");
                }

                const [resProy, resPerms] = await Promise.all([
                    db.from("proyectos").select("*").eq("id", proyId).single(),
                    db.from("permisos_proyecto").select("rol, usuarios(nombre_completo, email)").eq("proyecto_id", proyId)
                ]);

                const participantesLista = (resPerms.data || []).map(p => ({
                    nombre_completo: p.usuarios?.nombre_completo || "Participante",
                    email: p.usuarios?.email || "",
                    rol: p.rol || "CLIENTE"
                }));

                const bepPdf = await window.BepGenerator.generarDocumentoBEP({
                    proyecto: resProy.data || { codigo_proyecto: proyCode },
                    bep: bepPayload,
                    milestones: hitosValidos,
                    participantes: participantesLista,
                    director: u || {}
                });

                const resUploadBep = await fetch(getWebhook(), {
                    method: "POST",
                    headers: { "Content-Type": "text/plain;charset=utf-8" },
                    body: JSON.stringify({
                        accion: "IMPORTAR_LOTE",
                        proyecto_id: proyId,
                        codigo_proyecto: proyCode,
                        usuario_nombre: u?.nombre_completo || "Director BIM",
                        items: [{
                            nombre_iso: bepPdf.fileName,
                            estado_destino: "03_PUBLISHED",
                            tipo_carga: "DIRECTA",
                            file_base64: bepPdf.base64,
                            mime_type: "application/pdf"
                        }]
                    })
                });
                const dataUp = await resUploadBep.json();
                if (dataUp.status === "success") {
                    const { data: logBep } = await db
                        .from("audit_logs")
                        .select("drive_file_url")
                        .eq("proyecto_id", proyId)
                        .eq("archivo_nombre", bepPdf.fileName)
                        .order("id", { ascending: false })
                        .limit(1)
                        .single();
                    if (logBep && logBep.drive_file_url) {
                        await db
                            .from("project_bep")
                            .update({ url_pdf_bep: logBep.drive_file_url })
                            .eq("proyecto_id", proyId);
                    }
                }
            }

            if (typeof mostrarProgresoCircular === "function") {
                mostrarProgresoCircular(100, "¡BEP y Cronograma TIDP actualizados!");
                setTimeout(ocultarProgresoCircular, 280);
            }

            cerrarModalEditarBepTidp();
            alert("✅ Plan de Ejecución BIM (BEP) y Cronograma TIDP actualizados exitosamente.");
            await cargarYRenderizarTableroTidpKpi();
            if (typeof loadFiles === "function") loadFiles();
            if (typeof cargarTimelineActividad === "function") cargarTimelineActividad();
        } catch (err) {
            if (typeof ocultarProgresoCircular === "function") ocultarProgresoCircular();
            alert("⚠️ Error al guardar edición del BEP/TIDP: " + err.message);
        } finally {
            if (btnSave) btnSave.disabled = false;
        }
    }

    window.TidpKpiEngine = {
        cargarYRenderizarTableroTidpKpi,
        abrirModalNuevaOrdenCambio,
        alSeleccionarSoporteOC,
        cerrarModalNuevaOrdenCambio,
        agregarFilaEntregableOC,
        guardarNuevaOrdenCambio,
        abrirModalFirmaOrdenCambio,
        cerrarModalFirmaOrdenCambio,
        limpiarFirmaOC,
        ejecutarAprobacionOrdenCambio,
        abrirModalEditarBepTidp,
        cerrarModalEditarBepTidp,
        agregarFilaEditTidp,
        eliminarFilaEditTidp,
        guardarEdicionBepTidp,
        _updateEditRow
    };
})();
