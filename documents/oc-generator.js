/**
 * ============================================================================
 * MÓDULO GENERADOR DE ÓRDENES DE CAMBIO CONTRACTUALES (OC) - ISO 19650-2
 * Archivo: documents/oc-generator.js
 * Versión: 3.2 (Formato Carta unificado + Membrete + Firma Bilateral + SHA-256)
 * InnovArqZ Soluciones Integrales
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
                if (font.widthOfTextAtSize(palabra, fontSize) > maxWidth) {
                    let trozo = "";
                    for (const ch of palabra) {
                        if (font.widthOfTextAtSize(trozo + ch, fontSize) <= maxWidth) {
                            trozo += ch;
                        } else {
                            if (trozo) lineas.push(trozo);
                            trozo = ch;
                        }
                    }
                    actual = trozo;
                } else {
                    actual = palabra;
                }
            }
        }
        if (actual) lineas.push(actual);
        return lineas;
    }

    function formatearMonedaCOP(valor) {
        const num = Number(valor) || 0;
        return "$ " + num.toLocaleString("es-CO", { minimumFractionDigits: 0, maximumFractionDigits: 0 }) + " COP";
    }

    async function calcularSha256Bytes(uint8Array) {
        if (window.crypto && window.crypto.subtle) {
            const hashBuffer = await window.crypto.subtle.digest("SHA-256", uint8Array);
            const hashArray = Array.from(new Uint8Array(hashBuffer));
            return hashArray.map(b => b.toString(16).padStart(2, "0")).join("");
        }
        return "SHA256-NO-DISPONIBLE";
    }

    async function calcularSha256Texto(cadena) {
        if (window.crypto && window.crypto.subtle) {
            const encoder = new TextEncoder();
            const hashBuffer = await window.crypto.subtle.digest("SHA-256", encoder.encode(cadena));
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

    function dataUrlToUint8(dataUrl) {
        const base64 = dataUrl.split(",")[1];
        const binary = atob(base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
            bytes[i] = binary.charCodeAt(i);
        }
        return bytes;
    }

    /**
     * Genera el PDF oficial de la Orden de Cambio (OC) con firma manuscrita y sello SHA-256
     * Formato unificado: Tamaño Carta (Letter — 612 × 792 pt)
     */
    async function generarDocumentoOrdenCambio({
        proyecto = {},
        bep = {},
        oc = {},
        hitosNuevos = [],
        firmante = {},
        director = {}
    }) {
        if (!window.PDFLib) {
            throw new Error("La librería PDFLib no está cargada en el navegador.");
        }

        const { PDFDocument, rgb, StandardFonts, degrees } = window.PDFLib;
        const pdfDoc = await PDFDocument.create();

        const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
        const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
        const fontOblique = await pdfDoc.embedFont(StandardFonts.HelveticaOblique);

        const colorNavy = rgb(15 / 255, 23 / 255, 42 / 255);
        const colorCopper = rgb(217 / 255, 119 / 255, 6 / 255);
        const colorSlate = rgb(51 / 255, 65 / 255, 85 / 255);
        const colorMuted = rgb(100 / 255, 116 / 255, 139 / 255);
        const colorLightBg = rgb(248 / 255, 250 / 255, 252 / 255);
        const colorBorder = rgb(203 / 255, 213 / 255, 225 / 255);
        const colorGreen = rgb(16 / 255, 185 / 255, 129 / 255);
        const colorWhite = rgb(1, 1, 1);

        // Tamaño Carta unificado (Letter)
        const pageWidth = 612;
        const pageHeight = 792;
        const leftMargin = 50;
        const rightMargin = pageWidth - 50;
        const contentWidth = rightMargin - leftMargin; // 512 pt
        const bottomLimit = 80;

        const codigoProyecto = limpiarTextoPdf(proyecto.codigo_proyecto || "PRY-000");
        const numOcLimpio = limpiarTextoPdf(oc.numero_oc || "OC-01").replace(/[^A-Za-z0-9]/g, "");
        const consecutivoDosDigitos = numOcLimpio.replace(/^OC/i, "").padStart(2, "0");
        const fileName = `${codigoProyecto}_INNO_ZZ_OC_CLI_${consecutivoDosDigitos}.pdf`;

        const fechaFormalizacion = new Date().toLocaleString("es-CO", {
            timeZone: "America/Bogota",
            year: "numeric", month: "long", day: "numeric",
            hour: "2-digit", minute: "2-digit"
        });

        const diasAdd = parseInt(oc.dias_adicionales || 0, 10);
        const valorAdd = Number(oc.valor_adicional || 0);

        const semillaControl = [
            fileName,
            codigoProyecto,
            oc.numero_oc || "OC-01",
            oc.titulo || "",
            String(diasAdd),
            String(valorAdd),
            firmante.nombre || "",
            firmante.documento || "",
            fechaFormalizacion
        ].join("|");
        const hashControlContenido = await calcularSha256Texto(semillaControl);

        let page = null;
        let y = 0;

        function nuevaPagina(esPortada = false) {
            page = pdfDoc.addPage([pageWidth, pageHeight]);

            // Marca de agua diagonal institucional
            page.drawText("InnovArqZ", {
                x: 130, y: 300, size: 76, font: fontBold,
                color: colorNavy,
                opacity: 0.035, rotate: degrees(32)
            });

            page.drawText("Innov", { x: leftMargin, y: 740, size: 24, font: fontBold, color: colorNavy });
            page.drawText("ArqZ", { x: leftMargin + 65, y: 740, size: 24, font: fontBold, color: colorCopper });
            page.drawText("SOLUCIONES INTEGRALES", { x: leftMargin, y: 726, size: 8, font: fontBold, color: colorSlate });
            page.drawText("Consultoría BIM/CIM • Arquitectura • Ingeniería", { x: leftMargin, y: 713, size: 7.5, font: fontBold, color: colorCopper });

            const credDirector = "DIRECTOR: Arq. James R. Zuñiga C.";
            const credMatricula = "M.P CPNAA No: A137812026-1122783013";
            const credWeb = "PORTAFOLIO: www.innovarqzsas.com/portafolio";

            page.drawText(credDirector, { x: rightMargin - fontRegular.widthOfTextAtSize(credDirector, 7.5), y: 740, size: 7.5, font: fontRegular, color: colorNavy });
            page.drawText(credMatricula, { x: rightMargin - fontRegular.widthOfTextAtSize(credMatricula, 7.5), y: 726, size: 7.5, font: fontRegular, color: colorNavy });
            page.drawText(credWeb, { x: rightMargin - fontRegular.widthOfTextAtSize(credWeb, 7.5), y: 713, size: 7.5, font: fontRegular, color: colorNavy });

            const yLine = 700;
            const copperWidth = contentWidth * 0.32;
            page.drawLine({ start: { x: leftMargin, y: yLine }, end: { x: leftMargin + copperWidth, y: yLine }, thickness: 2.5, color: colorCopper });
            page.drawLine({ start: { x: leftMargin + copperWidth, y: yLine }, end: { x: rightMargin, y: yLine }, thickness: 2.5, color: colorNavy });

            if (esPortada) {
                page.drawText(`ANEXO CONTRACTUAL - ORDEN DE CAMBIO (${limpiarTextoPdf(oc.numero_oc || "OC-01")})`, {
                    x: leftMargin, y: 675, size: 12.2, font: fontBold, color: colorNavy
                });
                page.drawText(`ESTÁNDAR ISO 19650-2 • ID: ${fileName} • FECHA: ${fechaFormalizacion}`, {
                    x: leftMargin, y: 660, size: 7.6, font: fontBold, color: colorCopper
                });
                y = 644;
            } else {
                page.drawText(`CONTINUACIÓN ORDEN DE CAMBIO (${limpiarTextoPdf(oc.numero_oc || "OC-01")}) • ID: ${fileName}`, {
                    x: leftMargin, y: 682, size: 8, font: fontBold, color: colorCopper
                });
                y = 666;
            }
        }

        function verificarSalto(altoReq) {
            if (y - altoReq < bottomLimit) nuevaPagina(false);
        }

        function dibujarSeccion(num, titulo) {
            verificarSalto(34);
            page.drawRectangle({
                x: leftMargin, y: y - 18, width: contentWidth, height: 20,
                color: colorLightBg, borderColor: colorBorder, borderWidth: 0.8
            });
            page.drawRectangle({ x: leftMargin, y: y - 18, width: 4, height: 20, color: colorCopper });
            page.drawText(`${num}. ${limpiarTextoPdf(titulo).toUpperCase()}`, {
                x: leftMargin + 10, y: y - 12, size: 8.8, font: fontBold, color: colorNavy
            });
            y -= 26;
        }

        function dibujarCampo(clave, valor) {
            const valStr = limpiarTextoPdf(valor || "N/A");
            const lineas = dividirLineas(valStr, fontRegular, 8.4, contentWidth - 175);
            const alto = Math.max(15, lineas.length * 11.5 + 4);
            verificarSalto(alto + 4);

            page.drawText(`${limpiarTextoPdf(clave)}:`, {
                x: leftMargin + 6, y: y - 10, size: 8.3, font: fontBold, color: colorSlate
            });
            lineas.forEach((l, idx) => {
                page.drawText(l, {
                    x: leftMargin + 170, y: y - 10 - idx * 11.5, size: 8.4, font: fontRegular, color: colorNavy
                });
            });
            page.drawLine({
                start: { x: leftMargin, y: y - alto }, end: { x: rightMargin, y: y - alto },
                thickness: 0.4, color: colorBorder
            });
            y -= alto + 2;
        }

        // =====================================================================
        // PÁGINA 1: IDENTIFICACIÓN Y JUSTIFICACIÓN DE LA ORDEN DE CAMBIO
        // =====================================================================
        nuevaPagina(true);

        dibujarSeccion("1", "Identificación del Proyecto y Línea Base Vigente");
        dibujarCampo("Código Proyecto CDE", codigoProyecto);
        dibujarCampo("Nombre del Proyecto", proyecto.nombre || codigoProyecto);
        dibujarCampo("Cliente / Contratante", proyecto.cliente || firmante.nombre || "No especificado");
        dibujarCampo("Orden de Cambio No.", oc.numero_oc || "OC-01");
        dibujarCampo("Título del Requerimiento", oc.titulo || "Modificación de alcance contractual");
        dibujarCampo("Versión BEP Actualizada", `${limpiarTextoPdf(bep.version_bep || "A1")} -> Nueva Línea Base`);
        if (oc.soporte_tecnico_ref) {
            dibujarCampo("Soporte Técnico / Informe 3D", oc.soporte_tecnico_ref);
        }
        dibujarCampo("Dirección Técnica BIM", `${director.nombre_completo || "Arq. James Ramiro Zúñiga Caipe"} (M.P. A137812026-1122783013)`);

        y -= 8;
        dibujarSeccion("2", "Justificación Técnica y Modificación de Alcance");
        const lineasJust = dividirLineas(
            oc.justificacion_tecnica || "Ajuste solicitado sobre la línea base aprobada en el Plan de Ejecución BIM.",
            fontRegular, 8.4, contentWidth - 12
        );
        for (const l of lineasJust) {
            verificarSalto(14);
            page.drawText(l, { x: leftMargin + 6, y: y - 10, size: 8.4, font: fontRegular, color: colorSlate });
            y -= 12.5;
        }

        // =====================================================================
        // SECCIÓN 3: IMPACTO EN PLAZO Y VALOR CONTRACTUAL
        // =====================================================================
        y -= 10;
        dibujarSeccion("3", "Impacto Contractual en Plazo y Honorarios");

        verificarSalto(54);
        const boxW = (contentWidth - 12) / 2;
        page.drawRectangle({
            x: leftMargin, y: y - 44, width: boxW, height: 44,
            color: colorLightBg, borderColor: colorBorder, borderWidth: 0.8
        });
        page.drawText("AMPLIACIÓN DE PLAZO APROBADA:", {
            x: leftMargin + 10, y: y - 15, size: 7.6, font: fontBold, color: colorMuted
        });
        page.drawText(`+ ${diasAdd} días calendario`, {
            x: leftMargin + 10, y: y - 32, size: 12, font: fontBold, color: colorCopper
        });

        page.drawRectangle({
            x: leftMargin + boxW + 12, y: y - 44, width: boxW, height: 44,
            color: colorLightBg, borderColor: colorBorder, borderWidth: 0.8
        });
        page.drawText("AJUSTE ECONÓMICO PACTADO:", {
            x: leftMargin + boxW + 22, y: y - 15, size: 7.6, font: fontBold, color: colorMuted
        });
        page.drawText(formatearMonedaCOP(valorAdd), {
            x: leftMargin + boxW + 22, y: y - 32, size: 12, font: fontBold, color: colorGreen
        });
        y -= 56;

        // =====================================================================
        // SECCIÓN 4: ENTREGABLES INCORPORADOS O REPROGRAMADOS (TIDP)
        // =====================================================================
        dibujarSeccion("4", "Entregables Incorporados al Cronograma TIDP");

        if (!hitosNuevos || hitosNuevos.length === 0) {
            verificarSalto(22);
            page.drawText("Esta Orden de Cambio reprograma los hitos vigentes sin agregar nuevos códigos de contenedor.", {
                x: leftMargin + 6, y: y - 12, size: 8.2, font: fontRegular, color: colorMuted
            });
            y -= 24;
        } else {
            const colT = [100, 166, 180, 66]; // Total = 512
            verificarSalto(24);
            page.drawRectangle({ x: leftMargin, y: y - 18, width: contentWidth, height: 18, color: colorNavy });
            const headersT = ["Fase / Hito", "Raíz ISO 19650", "Descripción Entregable", "Fecha Meta"];
            let xCur = leftMargin + 5;
            headersT.forEach((h, idx) => {
                page.drawText(h, { x: xCur, y: y - 12, size: 7.4, font: fontBold, color: colorWhite });
                xCur += colT[idx];
            });
            y -= 18;

            for (const h of hitosNuevos) {
                const faseLines = dividirLineas(h.fase_hito || "", fontBold, 7.1, colT[0] - 8);
                const raizLines = dividirLineas(h.raiz_iso_esperada || "", fontBold, 7.0, colT[1] - 8);
                const descLines = dividirLineas(h.descripcion_entregable || "", fontRegular, 7.1, colT[2] - 8);
                const rowH = Math.max(18, Math.max(faseLines.length, raizLines.length, descLines.length) * 9.5 + 6);
                verificarSalto(rowH + 2);

                page.drawRectangle({
                    x: leftMargin, y: y - rowH, width: contentWidth, height: rowH,
                    color: colorWhite, borderColor: colorBorder, borderWidth: 0.4
                });

                let cx = leftMargin + 5;
                faseLines.forEach((fl, i) => {
                    page.drawText(fl, { x: cx, y: y - 10 - i * 9.2, size: 7.1, font: fontBold, color: colorNavy });
                });
                cx += colT[0];

                raizLines.forEach((rl, i) => {
                    page.drawText(rl, { x: cx, y: y - 10 - i * 9.2, size: 7.0, font: fontBold, color: colorCopper });
                });
                cx += colT[1];

                descLines.forEach((dl, i) => {
                    page.drawText(dl, { x: cx, y: y - 10 - i * 9.2, size: 7.1, font: fontRegular, color: colorSlate });
                });
                cx += colT[2];

                page.drawText(limpiarTextoPdf(h.fecha_pactada || ""), {
                    x: cx, y: y - 10, size: 7.2, font: fontBold, color: colorNavy
                });
                y -= rowH;
            }
            y -= 10;
        }

        // =====================================================================
        // SECCIÓN 5: SUSCRIPCIÓN BILATERAL Y SELLO CRIPTOGRÁFICO SHA-256
        // =====================================================================
        dibujarSeccion("5", "Aceptación Contractual y Suscripción Bilateral");

        const declaracion = "Las partes suscriben la presente Orden de Cambio aceptando la modificación de alcance, el desplazamiento de fechas en el Plan de Ejecución BIM (BEP/TIDP) y el ajuste económico aquí estipulado, conservando vigentes las demás cláusulas del Acuerdo de Servicios Profesionales.";
        const decLines = dividirLineas(declaracion, fontRegular, 8.0, contentWidth - 10);
        for (const dl of decLines) {
            verificarSalto(13);
            page.drawText(dl, { x: leftMargin + 6, y: y - 10, size: 8.0, font: fontRegular, color: colorSlate });
            y -= 11.5;
        }
        y -= 10;

        verificarSalto(130);
        page.drawRectangle({
            x: leftMargin, y: y - 118, width: contentWidth, height: 118,
            color: colorLightBg, borderColor: colorBorder, borderWidth: 0.8
        });

        // Columna Izquierda: Certificación Director Técnico BIM (InnovArqZ)
        const colLeftX = leftMargin + 18;
        page.drawText("CERTIFICACIÓN DIRECCIÓN TÉCNICA BIM", {
            x: colLeftX, y: y - 20, size: 7.5, font: fontBold, color: colorCopper
        });
        page.drawText(limpiarTextoPdf(director.nombre_completo || "Arq. James Ramiro Zúñiga Caipe").toUpperCase(), {
            x: colLeftX, y: y - 34, size: 8.4, font: fontBold, color: colorNavy
        });
        page.drawText(limpiarTextoPdf(director.cargo || "Director General / BIM Manager"), {
            x: colLeftX, y: y - 46, size: 7.5, font: fontRegular, color: colorSlate
        });
        page.drawText("InnovArqZ Soluciones Integrales", {
            x: colLeftX, y: y - 58, size: 7.4, font: fontBold, color: colorNavy
        });
        page.drawText("M.P. CPNAA No: A137812026-1122783013", {
            x: colLeftX, y: y - 70, size: 7.2, font: fontRegular, color: colorSlate
        });
        page.drawText("Hash SHA-256 (Integridad OC):", {
            x: colLeftX, y: y - 86, size: 6.9, font: fontBold, color: colorNavy
        });
        page.drawText(`${hashControlContenido.substring(0, 34)}...`, {
            x: colLeftX, y: y - 97, size: 6.6, font: fontBold, color: colorCopper
        });
        page.drawText(`ID: ${fileName}`, {
            x: colLeftX, y: y - 108, size: 6.5, font: fontRegular, color: colorMuted
        });

        // Separador vertical central
        page.drawLine({
            start: { x: leftMargin + contentWidth / 2, y: y - 12 },
            end: { x: leftMargin + contentWidth / 2, y: y - 106 },
            thickness: 0.6, color: colorBorder
        });

        // Columna Derecha: Firma Manuscrita del Cliente
        const colRightX = leftMargin + contentWidth / 2 + 18;
        if (firmante.signaturePng && firmante.signaturePng.startsWith("data:image/png")) {
            try {
                const sigBytes = dataUrlToUint8(firmante.signaturePng);
                const sigImage = await pdfDoc.embedPng(sigBytes);
                page.drawImage(sigImage, {
                    x: colRightX + 4,
                    y: y - 58,
                    width: 185,
                    height: 44
                });
            } catch (e) {
                console.warn("No se pudo incrustar imagen de firma:", e);
            }
        }

        page.drawLine({
            start: { x: colRightX, y: y - 62 },
            end: { x: colRightX + 215, y: y - 62 },
            thickness: 0.8,
            color: colorNavy
        });

        page.drawText(limpiarTextoPdf(firmante.nombre || "EL CLIENTE").toUpperCase(), {
            x: colRightX, y: y - 75, size: 8.4, font: fontBold, color: colorNavy
        });
        page.drawText(`Doc: ${limpiarTextoPdf(firmante.documento || "N/A")}  |  ${limpiarTextoPdf(firmante.cargo || "Contratante")}`, {
            x: colRightX, y: y - 87, size: 7.4, font: fontRegular, color: colorSlate
        });
        page.drawText(`Aprobado: ${fechaFormalizacion}`, {
            x: colRightX, y: y - 99, size: 7.0, font: fontRegular, color: colorMuted
        });

        // Pie de página en todas las hojas (homologado con acta-generator y bep-generator)
        const totalPages = pdfDoc.getPageCount();
        const yFooterLine = 66;
        const lineWeb = "Web Oficial: www.innovarqzsas.com";
        const lineEmail = "Email: gerenciabim@innovarqzsas.com";
        const lineTel = "TEL / WA: +57 315 850 5885";

        for (let i = 0; i < totalPages; i++) {
            const p = pdfDoc.getPage(i);
            p.drawLine({ start: { x: leftMargin, y: yFooterLine }, end: { x: rightMargin, y: yFooterLine }, thickness: 1, color: colorBorder });
            p.drawText("InnovArqZ Soluciones Integrales", { x: leftMargin, y: 51, size: 8.5, font: fontBold, color: colorNavy });
            p.drawText('"Construimos juntos el valor de tus espacios', { x: leftMargin, y: 39, size: 7.5, font: fontOblique, color: colorNavy });
            p.drawText('DE PRINCIPIO A FIN"', { x: leftMargin, y: 27, size: 10, font: fontBold, color: colorCopper });

            const pageNumText = `Página ${i + 1} de ${totalPages}`;
            const pageNumWidth = fontBold.widthOfTextAtSize(pageNumText, 8);
            p.drawText(pageNumText, {
                x: (pageWidth - pageNumWidth) / 2,
                y: 39,
                size: 8,
                font: fontBold,
                color: colorSlate
            });

            p.drawText(lineWeb, { x: rightMargin - fontRegular.widthOfTextAtSize(lineWeb, 7.5), y: 51, size: 7.5, font: fontRegular, color: colorNavy });
            p.drawText(lineEmail, { x: rightMargin - fontRegular.widthOfTextAtSize(lineEmail, 7.5), y: 39, size: 7.5, font: fontRegular, color: colorNavy });
            p.drawText(lineTel, { x: rightMargin - fontRegular.widthOfTextAtSize(lineTel, 7.5), y: 27, size: 7.5, font: fontBold, color: colorNavy });
        }

        const pdfBytes = await pdfDoc.save();
        const hashSha256 = await calcularSha256Bytes(pdfBytes);
        const base64 = uint8ToBase64(pdfBytes);
        const blob = new Blob([pdfBytes], { type: "application/pdf" });

        return {
            blob,
            base64,
            fileName,
            hashSha256
        };
    }

    window.OcGenerator = {
        generarDocumentoOrdenCambio
    };
})();
