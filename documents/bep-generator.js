/**
 * ============================================================================
 * MÓDULO GENERADOR DE PLAN DE EJECUCIÓN BIM (BEP / TIDP) - ISO 19650-2
 * Archivo: documents/bep-generator.js
 * Versión: 3.0 - InnovArqZ Soluciones Integrales S.A.S.
 * ============================================================================
 */

(function () {
    "use strict";

    function limpiarTextoPdf(str) {
        if (str === null || str === undefined) return "";
        return String(str)
            .replace(/[\u2018\u2019]/g, "'")
            .replace(/[\u201C\u201D]/g, '"')
            .replace(/[\u2013\u2014]/g, "-")
            .replace(/[^\x09\x0A\x0D\x20-\xFF]/g, "")
            .trim();
    }

    function dividirLineas(texto, font, fontSize, maxWidth) {
        const limpio = limpiarTextoPdf(texto);
        if (!limpio) return [""];
        const palabras = limpio.split(/\s+/);
        const lineas = [];
        let actual = "";

        for (const palabra of palabras) {
            const prueba = actual ? `${actual} ${palabra}` : palabra;
            const ancho = font.widthOfTextAtSize(prueba, fontSize);
            if (ancho <= maxWidth) {
                actual = prueba;
            } else {
                if (actual) lineas.push(actual);
                actual = palabra;
            }
        }
        if (actual) lineas.push(actual);
        return lineas;
    }

    async function calcularSha256(uint8Array) {
        if (window.crypto && window.crypto.subtle) {
            const hashBuffer = await window.crypto.subtle.digest("SHA-256", uint8Array);
            const hashArray = Array.from(new Uint8Array(hashBuffer));
            return hashArray.map(b => b.toString(16).padStart(2, "0")).join("");
        }
        return "SHA256-NO-DISPONIBLE";
    }

    function uint8ToBase64(uint8Array) {
        let binary = "";
        const chunkSize = 0x8000;
        for (let i = 0; i < uint8Array.length; i += chunkSize) {
            const slice = uint8Array.subarray(i, i + chunkSize);
            binary += String.fromCharCode.apply(null, slice);
        }
        return btoa(binary);
    }

    /**
     * Genera el documento PDF oficial del BEP y su matriz TIDP bajo ISO 19650-2
     * @param {Object} params
     * @param {Object} params.proyecto - { codigo_proyecto, nombre, cliente, ubicacion }
     * @param {Object} params.bep - Registro de project_bep
     * @param {Array}  params.milestones - Lista de hitos TIDP (project_milestones)
     * @param {Array}  params.participantes - Equipo y cliente asignados al proyecto
     * @param {Object} params.director - Usuario directivo que emite el BEP
     */
    async function generarDocumentoBEP({ proyecto, bep, milestones = [], participantes = [], director = {} }) {
        if (!window.PDFLib) {
            throw new Error("La librería PDFLib no está cargada en el navegador.");
        }

        const { PDFDocument, rgb, StandardFonts } = window.PDFLib;
        const pdfDoc = await PDFDocument.create();

        const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
        const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

        // Paleta Institucional InnovArqZ
        const colorNavy = rgb(15 / 255, 23 / 255, 42 / 255);      // #0f172a
        const colorCopper = rgb(217 / 255, 119 / 255, 6 / 255);   // #d97706
        const colorSlate = rgb(51 / 255, 65 / 255, 85 / 255);     // #334155
        const colorMuted = rgb(100 / 255, 116 / 255, 139 / 255);  // #64748b
        const colorLightBg = rgb(248 / 255, 250 / 255, 252 / 255);// #f8fafc
        const colorBorder = rgb(203 / 255, 213 / 255, 225 / 255); // #cbd5e1
        const colorWhite = rgb(1, 1, 1);

        const pageWidth = 595.28;  // A4
        const pageHeight = 841.89;
        const marginX = 42;
        const contentWidth = pageWidth - marginX * 2;
        const bottomLimit = 58;

        const codigoProyecto = limpiarTextoPdf(proyecto.codigo_proyecto || "PRY-000");
        const versionBep = limpiarTextoPdf(bep.version_bep || "A1");
        const fileName = `${codigoProyecto}_INNO_ZZ_BEP_COOR_${versionBep}.pdf`;
        const fechaEmision = new Date().toLocaleDateString("es-CO", {
            year: "numeric", month: "long", day: "numeric"
        });

        let page = null;
        let y = 0;

        function dibujarEncabezado(esPortada = false) {
            page = pdfDoc.addPage([pageWidth, pageHeight]);
            const headerH = esPortada ? 82 : 54;

            page.drawRectangle({
                x: 0,
                y: pageHeight - headerH,
                width: pageWidth,
                height: headerH,
                color: colorNavy
            });

            page.drawRectangle({
                x: 0,
                y: pageHeight - headerH - 3,
                width: pageWidth,
                height: 3,
                color: colorCopper
            });

            page.drawText("INNOVARQZ SOLUCIONES INTEGRALES S.A.S.", {
                x: marginX,
                y: pageHeight - 28,
                size: esPortada ? 13 : 10,
                font: fontBold,
                color: colorWhite
            });

            page.drawText("PLAN DE EJECUCION BIM (BEP) Y MATRIZ DE ENTREGABLES (TIDP) | ISO 19650-2", {
                x: marginX,
                y: pageHeight - (esPortada ? 45 : 42),
                size: 8.5,
                font: fontBold,
                color: colorCopper
            });

            if (esPortada) {
                page.drawText(`Codigo Documento: ${fileName}  |  Emision: ${fechaEmision}`, {
                    x: marginX,
                    y: pageHeight - 64,
                    size: 8,
                    font: fontRegular,
                    color: rgb(226 / 255, 232 / 255, 240 / 255)
                });
            }

            y = pageHeight - headerH - 22;
        }

        function verificarSaltoPagina(alturaRequerida) {
            if (y - alturaRequerida < bottomLimit) {
                dibujarEncabezado(false);
            }
        }

        function dibujarTituloSeccion(numero, titulo) {
            verificarSaltoPagina(32);
            page.drawRectangle({
                x: marginX,
                y: y - 18,
                width: contentWidth,
                height: 20,
                color: colorLightBg,
                borderColor: colorBorder,
                borderWidth: 0.8
            });
            page.drawRectangle({
                x: marginX,
                y: y - 18,
                width: 4,
                height: 20,
                color: colorCopper
            });
            page.drawText(`${numero}. ${limpiarTextoPdf(titulo).toUpperCase()}`, {
                x: marginX + 10,
                y: y - 12,
                size: 9.2,
                font: fontBold,
                color: colorNavy
            });
            y -= 28;
        }

        function dibujarFilaClaveValor(clave, valor) {
            const valTexto = limpiarTextoPdf(valor || "No especificado");
            const lineas = dividirLineas(valTexto, fontRegular, 8.8, contentWidth - 175);
            const alto = Math.max(16, lineas.length * 12 + 4);
            verificarSaltoPagina(alto + 4);

            page.drawText(`${limpiarTextoPdf(clave)}:`, {
                x: marginX + 6,
                y: y - 10,
                size: 8.8,
                font: fontBold,
                color: colorSlate
            });

            lineas.forEach((linea, idx) => {
                page.drawText(linea, {
                    x: marginX + 170,
                    y: y - 10 - idx * 12,
                    size: 8.8,
                    font: fontRegular,
                    color: colorNavy
                });
            });

            page.drawLine({
                start: { x: marginX, y: y - alto },
                end: { x: marginX + contentWidth, y: y - alto },
                thickness: 0.4,
                color: colorBorder
            });

            y -= alto + 2;
        }

        // =====================================================================
        // PÁGINA 1: IDENTIFICACIÓN Y PARÁMETROS TÉCNICOS DEL BEP
        // =====================================================================
        dibujarEncabezado(true);

        dibujarTituloSeccion("1", "Identificacion General del Proyecto y Entorno Comun de Datos (CDE)");
        dibujarFilaClaveValor("Codigo Oficial CDE", codigoProyecto);
        dibujarFilaClaveValor("Nombre / Descripcion", proyecto.nombre || codigoProyecto);
        dibujarFilaClaveValor("Cliente / Contratante", proyecto.cliente || "No especificado");
        dibujarFilaClaveValor("Localizacion", proyecto.ubicacion || "Colombia");
        dibujarFilaClaveValor("Tipologia / Plantilla BEP", bep.plantilla_tipo || "Personalizado");
        dibujarFilaClaveValor("Version del BEP", `${versionBep} (Linea Base Contractual ISO 19650)`);
        dibujarFilaClaveValor("Plataforma CDE Oficial", "https://cde.innovarqzsas.com");
        dibujarFilaClaveValor("Direccion Tecnica BIM", `${director.nombre_completo || "Arq. James Ramiro Zuniga Caipe"} (${director.cargo || "Director General / BIM Manager"})`);

        y -= 8;
        dibujarTituloSeccion("2", "Parametros Tecnicos de Modelado y Estandares BIM");
        dibujarFilaClaveValor("Sistema de Coordenadas", bep.sistema_coordenadas);
        dibujarFilaClaveValor("Unidades y Precision", bep.unidades_modelado);
        dibujarFilaClaveValor("Nivel de Desarrollo (LOD)", bep.lod_objetivo);
        dibujarFilaClaveValor("Tolerancia Clash Detection", bep.tolerancia_clash);
        dibujarFilaClaveValor("Software Autorizado", bep.software_autorizado);
        const nivelesTexto = Array.isArray(bep.niveles_oficiales)
            ? bep.niveles_oficiales.join("  |  ")
            : limpiarTextoPdf(bep.niveles_oficiales || "ZZ | 01 | RF");
        dibujarFilaClaveValor("Codigos de Nivel ISO", nivelesTexto);
        dibujarFilaClaveValor("Rondas de Ajuste Incluidas", `Hasta ${bep.rondas_ajuste_max || 2} rondas sobre esquema base (cambios posteriores requieren Orden de Cambio)`);

        if (bep.alcance_general) {
            y -= 8;
            dibujarTituloSeccion("3", "Alcance Tecnico y Delimitacion Normativa del Contrato");
            const lineasAlcance = dividirLineas(bep.alcance_general, fontRegular, 8.6, contentWidth - 12);
            for (const linea of lineasAlcance) {
                verificarSaltoPagina(14);
                page.drawText(linea, {
                    x: marginX + 6,
                    y: y - 9,
                    size: 8.6,
                    font: fontRegular,
                    color: colorSlate
                });
                y -= 12.5;
            }
            y -= 6;
        }

        // =====================================================================
        // SECCIÓN 4: DIRECTORIO DE PARTICIPANTES Y MATRIZ DE ACCESOS ISO 19650
        // =====================================================================
        y -= 6;
        dibujarTituloSeccion("4", "Directorio de Participantes y Roles ISO 19650");

        const colP = [150, 145, 95, 121]; // Total = 511
        verificarSaltoPagina(24);
        page.drawRectangle({ x: marginX, y: y - 18, width: contentWidth, height: 18, color: colorNavy });
        const headersP = ["Participante", "Correo Institucional (OTP)", "Rol ISO 19650", "Contenedores CDE"];
        let xCursor = marginX + 5;
        headersP.forEach((h, i) => {
            page.drawText(h, { x: xCursor, y: y - 12, size: 7.8, font: fontBold, color: colorWhite });
            xCursor += colP[i];
        });
        y -= 18;

        const listaPart = participantes.length > 0 ? participantes : [{
            nombre_completo: director.nombre_completo || "Arq. James Ramiro Zuniga Caipe",
            email: director.email || "gerenciabim@innovarqzsas.com",
            rol: "SUPER_ADMIN"
        }];

        for (const part of listaPart) {
            verificarSaltoPagina(20);
            const rol = limpiarTextoPdf(part.rol || "CLIENTE");
            let contenedores = "03_PUBLISHED";
            if (rol === "SUPER_ADMIN") contenedores = "WIP | SHARED | PUBLISHED | ARCHIVED";
            else if (rol === "MODELADOR") contenedores = "01_WIP | 02_SHARED";
            else if (rol === "REVISOR_EXTERNO") contenedores = "02_SHARED | 03_PUBLISHED";

            page.drawRectangle({
                x: marginX, y: y - 17, width: contentWidth, height: 17,
                color: colorWhite, borderColor: colorBorder, borderWidth: 0.4
            });

            let cx = marginX + 5;
            const celdasP = [
                limpiarTextoPdf(part.nombre_completo || part.nombre).slice(0, 28),
                limpiarTextoPdf(part.email).slice(0, 30),
                rol,
                contenedores
            ];
            celdasP.forEach((txt, i) => {
                page.drawText(txt, {
                    x: cx, y: y - 11.5, size: 7.6,
                    font: i === 2 ? fontBold : fontRegular,
                    color: i === 2 ? colorCopper : colorNavy
                });
                cx += colP[i];
            });
            y -= 17;
        }

        // =====================================================================
        // SECCIÓN 5: MATRIZ DE HITOS Y CRONOGRAMA DE ENTREGABLES (TIDP)
        // =====================================================================
        y -= 14;
        dibujarTituloSeccion("5", "Plan Maestro de Entrega de Informacion (TIDP / Cronograma)");

        const colT = [95, 155, 136, 62, 63]; // Total = 511
        verificarSaltoPagina(24);
        page.drawRectangle({ x: marginX, y: y - 18, width: contentWidth, height: 18, color: colorNavy });
        const headersT = ["Hito / Fase", "Codigo Raiz ISO 19650", "Entregable Programado", "Meta", "Fecha Limite"];
        let xt = marginX + 5;
        headersT.forEach((h, i) => {
            page.drawText(h, { x: xt, y: y - 12, size: 7.6, font: fontBold, color: colorWhite });
            xt += colT[i];
        });
        y -= 18;

        if (milestones.length === 0) {
            verificarSaltoPagina(20);
            page.drawText("Sin hitos programados inicialmente (configurable desde el panel TIDP del CDE).", {
                x: marginX + 6, y: y - 13, size: 8, font: fontRegular, color: colorMuted
            });
            y -= 20;
        } else {
            for (const m of milestones) {
                const descLineas = dividirLineas(m.descripcion_entregable || "", fontRegular, 7.3, colT[2] - 8);
                const rowH = Math.max(18, descLineas.length * 10 + 6);
                verificarSaltoPagina(rowH + 2);

                page.drawRectangle({
                    x: marginX, y: y - rowH, width: contentWidth, height: rowH,
                    color: colorWhite, borderColor: colorBorder, borderWidth: 0.4
                });

                let cx = marginX + 5;
                page.drawText(limpiarTextoPdf(m.fase_hito).slice(0, 19), {
                    x: cx, y: y - 11, size: 7.4, font: fontBold, color: colorNavy
                });
                cx += colT[0];

                page.drawText(limpiarTextoPdf(m.raiz_iso_esperada).slice(0, 31), {
                    x: cx, y: y - 11, size: 7.2, font: fontBold, color: colorCopper
                });
                cx += colT[1];

                descLineas.forEach((dl, idx) => {
                    page.drawText(dl, {
                        x: cx, y: y - 10 - idx * 9.5, size: 7.2, font: fontRegular, color: colorSlate
                    });
                });
                cx += colT[2];

                const metaShort = m.contenedor_meta === "02_SHARED" ? "SHARED" : "PUBLISHED";
                page.drawText(metaShort, {
                    x: cx, y: y - 11, size: 7.1, font: fontBold, color: colorNavy
                });
                cx += colT[3];

                page.drawText(limpiarTextoPdf(m.fecha_pactada || ""), {
                    x: cx, y: y - 11, size: 7.4, font: fontBold, color: colorNavy
                });

                y -= rowH;
            }
        }

        // =====================================================================
        // SECCIÓN 6: PROTOCOLO DE NOMENCLATURA ISO 19650-2
        // =====================================================================
        y -= 14;
        dibujarTituloSeccion("6", "Reglas de Nomenclatura Obligatoria en el CDE");
        const reglasIso = [
            `Formato estricto de 6 campos: ${codigoProyecto}_[ORIGINADOR]_[ZONA/NIVEL]_[TIPO]_[DISCIPLINA]_[ESTADO].[ext]`,
            "Contenedores de informacion: 01_WIP (Trabajo en progreso) -> 02_SHARED (Revision/Coordinacion) -> 03_PUBLISHED (Aprobado) -> 04_ARCHIVED (Historico _OLD_).",
            "Toda modificacion fuera de las rondas de ajuste pactadas o ampliacion de alcance debera formalizarse mediante Orden de Cambio (OC) firmada en el CDE."
        ];
        for (const rTxt of reglasIso) {
            const rLineas = dividirLineas(`• ${rTxt}`, fontRegular, 8.2, contentWidth - 10);
            for (const rl of rLineas) {
                verificarSaltoPagina(13);
                page.drawText(rl, { x: marginX + 6, y: y - 9, size: 8.2, font: fontRegular, color: colorSlate });
                y -= 12;
            }
            y -= 2;
        }

        // =====================================================================
        // PIE DE PÁGINA INSTITUCIONAL EN TODAS LAS PÁGINAS
        // =====================================================================
        const totalPages = pdfDoc.getPageCount();
        for (let i = 0; i < totalPages; i++) {
            const p = pdfDoc.getPage(i);
            p.drawLine({
                start: { x: marginX, y: 42 },
                end: { x: marginX + contentWidth, y: 42 },
                thickness: 0.6,
                color: colorBorder
            });
            p.drawText("InnovArqZ Soluciones Integrales S.A.S. | Consultoria BIM/CIM | M.P. CPNAA A137812026-1122783013", {
                x: marginX,
                y: 30,
                size: 7.2,
                font: fontRegular,
                color: colorMuted
            });
            p.drawText(`Pagina ${i + 1} de ${totalPages}`, {
                x: pageWidth - marginX - 52,
                y: 30,
                size: 7.2,
                font: fontBold,
                color: colorNavy
            });
        }

        const pdfBytes = await pdfDoc.save();
        const hashSha256 = await calcularSha256(pdfBytes);
        const base64 = uint8ToBase64(pdfBytes);
        const blob = new Blob([pdfBytes], { type: "application/pdf" });

        return {
            blob,
            base64,
            fileName,
            hashSha256
        };
    }

    window.BepGenerator = {
        generarDocumentoBEP
    };
})();
