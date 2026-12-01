/**
 * ============================================================================
 * MÓDULO GENERADOR DE ÓRDENES DE CAMBIO CONTRACTUALES (OC) - ISO 19650-2
 * Archivo: documents/oc-generator.js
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

        const { PDFDocument, rgb, StandardFonts } = window.PDFLib;
        const pdfDoc = await PDFDocument.create();

        const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
        const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

        const colorNavy = rgb(15 / 255, 23 / 255, 42 / 255);
        const colorCopper = rgb(217 / 255, 119 / 255, 6 / 255);
        const colorSlate = rgb(51 / 255, 65 / 255, 85 / 255);
        const colorMuted = rgb(100 / 255, 116 / 255, 139 / 255);
        const colorLightBg = rgb(248 / 255, 250 / 255, 252 / 255);
        const colorBorder = rgb(203 / 255, 213 / 255, 225 / 255);
        const colorGreen = rgb(16 / 255, 185 / 255, 129 / 255);
        const colorWhite = rgb(1, 1, 1);

        const pageWidth = 595.28;
        const pageHeight = 841.89;
        const marginX = 42;
        const contentWidth = pageWidth - marginX * 2;
        const bottomLimit = 62;

        const codigoProyecto = limpiarTextoPdf(proyecto.codigo_proyecto || "PRY-000");
        const numOcLimpio = limpiarTextoPdf(oc.numero_oc || "OC-01").replace(/[^A-Za-z0-9]/g, "");
        const consecutivoDosDigitos = numOcLimpio.replace(/^OC/i, "").padStart(2, "0");
        const fileName = `${codigoProyecto}_INNO_ZZ_OC_CLI_${consecutivoDosDigitos}.pdf`;

        const fechaFormalizacion = new Date().toLocaleString("es-CO", {
            year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit"
        });

        let page = null;
        let y = 0;

        function nuevaPagina(esPortada = false) {
            page = pdfDoc.addPage([pageWidth, pageHeight]);
            const headerH = esPortada ? 82 : 52;

            page.drawRectangle({ x: 0, y: pageHeight - headerH, width: pageWidth, height: headerH, color: colorNavy });
            page.drawRectangle({ x: 0, y: pageHeight - headerH - 3, width: pageWidth, height: 3, color: colorCopper });

            page.drawText("INNOVARQZ SOLUCIONES INTEGRALES S.A.S.", {
                x: marginX, y: pageHeight - 28, size: esPortada ? 13 : 10, font: fontBold, color: colorWhite
            });
            page.drawText(`ANEXO CONTRACTUAL - ORDEN DE CAMBIO (${limpiarTextoPdf(oc.numero_oc || "OC-01")}) | ISO 19650-2`, {
                x: marginX, y: pageHeight - (esPortada ? 45 : 41), size: 8.5, font: fontBold, color: colorCopper
            });

            if (esPortada) {
                page.drawText(`Documento Oficial: ${fileName}  |  Fecha: ${fechaFormalizacion}`, {
                    x: marginX, y: pageHeight - 64, size: 8, font: fontRegular, color: rgb(226 / 255, 232 / 255, 240 / 255)
                });
            }
            y = pageHeight - headerH - 22;
        }

        function verificarSalto(altoReq) {
            if (y - altoReq < bottomLimit) nuevaPagina(false);
        }

        function dibujarSeccion(num, titulo) {
            verificarSalto(32);
            page.drawRectangle({
                x: marginX, y: y - 18, width: contentWidth, height: 20,
                color: colorLightBg, borderColor: colorBorder, borderWidth: 0.8
            });
            page.drawRectangle({ x: marginX, y: y - 18, width: 4, height: 20, color: colorCopper });
            page.drawText(`${num}. ${limpiarTextoPdf(titulo).toUpperCase()}`, {
                x: marginX + 10, y: y - 12, size: 9.2, font: fontBold, color: colorNavy
            });
            y -= 28;
        }

        function dibujarCampo(clave, valor) {
            const valStr = limpiarTextoPdf(valor || "N/A");
            const lineas = dividirLineas(valStr, fontRegular, 8.8, contentWidth - 175);
            const alto = Math.max(16, lineas.length * 12 + 4);
            verificarSalto(alto + 4);

            page.drawText(`${limpiarTextoPdf(clave)}:`, {
                x: marginX + 6, y: y - 10, size: 8.8, font: fontBold, color: colorSlate
            });
            lineas.forEach((l, idx) => {
                page.drawText(l, {
                    x: marginX + 170, y: y - 10 - idx * 12, size: 8.8, font: fontRegular, color: colorNavy
                });
            });
            page.drawLine({
                start: { x: marginX, y: y - alto }, end: { x: marginX + contentWidth, y: y - alto },
                thickness: 0.4, color: colorBorder
            });
            y -= alto + 2;
        }

        // =====================================================================
        // PÁGINA 1: IDENTIFICACIÓN Y JUSTIFICACIÓN DE LA ORDEN DE CAMBIO
        // =====================================================================
        nuevaPagina(true);

        dibujarSeccion("1", "Identificacion del Proyecto y Linea Base Vigente");
        dibujarCampo("Codigo Proyecto CDE", codigoProyecto);
        dibujarCampo("Nombre del Proyecto", proyecto.nombre || codigoProyecto);
        dibujarCampo("Cliente / Contratante", proyecto.cliente || firmante.nombre || "No especificado");
        dibujarCampo("Orden de Cambio No.", oc.numero_oc || "OC-01");
        dibujarCampo("Titulo del Requerimiento", oc.titulo || "Modificacion de alcance contractual");
        dibujarCampo("Version BEP Actualizada", `${limpiarTextoPdf(bep.version_bep || "A1")} -> Nueva Linea Base`);
        if (oc.soporte_tecnico_ref) {
            dibujarCampo("Soporte Tecnico / Informe 3D", oc.soporte_tecnico_ref);
        }
        dibujarCampo("Direccion Tecnica BIM", `${director.nombre_completo || "Arq. James Ramiro Zuniga Caipe"} (M.P. A137812026-1122783013)`);

        y -= 8;
        dibujarSeccion("2", "Justificacion Tecnica y Modificacion de Alcance");
        const lineasJust = dividirLineas(
            oc.justificacion_tecnica || "Ajuste solicitado sobre la linea base aprobada en el Plan de Ejecucion BIM.",
            fontRegular, 8.8, contentWidth - 12
        );
        for (const l of lineasJust) {
            verificarSalto(14);
            page.drawText(l, { x: marginX + 6, y: y - 10, size: 8.8, font: fontRegular, color: colorSlate });
            y -= 13;
        }

        // =====================================================================
        // SECCIÓN 3: IMPACTO EN PLAZO Y VALOR CONTRACTUAL
        // =====================================================================
        y -= 10;
        dibujarSeccion("3", "Impacto Contractual en Plazo y Honorarios");

        const diasAdd = parseInt(oc.dias_adicionales || 0, 10);
        const valorAdd = Number(oc.valor_adicional || 0);

        verificarSalto(54);
        const boxW = (contentWidth - 12) / 2;
        page.drawRectangle({
            x: marginX, y: y - 44, width: boxW, height: 44,
            color: colorLightBg, borderColor: colorBorder, borderWidth: 0.8
        });
        page.drawText("AMPLIACION DE PLAZO APROBADA:", {
            x: marginX + 10, y: y - 15, size: 7.8, font: fontBold, color: colorMuted
        });
        page.drawText(`+ ${diasAdd} dias calendario`, {
            x: marginX + 10, y: y - 32, size: 12, font: fontBold, color: colorCopper
        });

        page.drawRectangle({
            x: marginX + boxW + 12, y: y - 44, width: boxW, height: 44,
            color: colorLightBg, borderColor: colorBorder, borderWidth: 0.8
        });
        page.drawText("AJUSTE ECONOMICO PACTADO:", {
            x: marginX + boxW + 22, y: y - 15, size: 7.8, font: fontBold, color: colorMuted
        });
        page.drawText(formatearMonedaCOP(valorAdd), {
            x: marginX + boxW + 22, y: y - 32, size: 12, font: fontBold, color: colorGreen
        });
        y -= 56;

        // =====================================================================
        // SECCIÓN 4: ENTREGABLES INCORPORADOS O REPROGRAMADOS (TIDP)
        // =====================================================================
        dibujarSeccion("4", "Entregables Incorporados al Cronograma TIDP");

        if (!hitosNuevos || hitosNuevos.length === 0) {
            verificarSalto(22);
            page.drawText("Esta Orden de Cambio reprograma los hitos vigentes sin agregar nuevos codigos de contenedor.", {
                x: marginX + 6, y: y - 12, size: 8.2, font: fontRegular, color: colorMuted
            });
            y -= 24;
        } else {
            const colT = [100, 165, 180, 66];
            verificarSalto(24);
            page.drawRectangle({ x: marginX, y: y - 18, width: contentWidth, height: 18, color: colorNavy });
            const headersT = ["Fase / Hito", "Raiz ISO 19650", "Descripcion Entregable", "Fecha Meta"];
            let xCur = marginX + 5;
            headersT.forEach((h, idx) => {
                page.drawText(h, { x: xCur, y: y - 12, size: 7.6, font: fontBold, color: colorWhite });
                xCur += colT[idx];
            });
            y -= 18;

            for (const h of hitosNuevos) {
                const descLines = dividirLineas(h.descripcion_entregable || "", fontRegular, 7.4, colT[2] - 8);
                const rowH = Math.max(18, descLines.length * 10 + 6);
                verificarSalto(rowH + 2);

                page.drawRectangle({
                    x: marginX, y: y - rowH, width: contentWidth, height: rowH,
                    color: colorWhite, borderColor: colorBorder, borderWidth: 0.4
                });

                let cx = marginX + 5;
                page.drawText(limpiarTextoPdf(h.fase_hito).slice(0, 20), {
                    x: cx, y: y - 11, size: 7.4, font: fontBold, color: colorNavy
                });
                cx += colT[0];

                page.drawText(limpiarTextoPdf(h.raiz_iso_esperada).slice(0, 32), {
                    x: cx, y: y - 11, size: 7.2, font: fontBold, color: colorCopper
                });
                cx += colT[1];

                descLines.forEach((dl, i) => {
                    page.drawText(dl, { x: cx, y: y - 10 - i * 9.5, size: 7.2, font: fontRegular, color: colorSlate });
                });
                cx += colT[2];

                page.drawText(limpiarTextoPdf(h.fecha_pactada || ""), {
                    x: cx, y: y - 11, size: 7.4, font: fontBold, color: colorNavy
                });
                y -= rowH;
            }
            y -= 10;
        }

        // =====================================================================
        // SECCIÓN 5: SUSCRIPCIÓN Y FIRMA BIOMÉTRICA DE ACEPTACIÓN
        // =====================================================================
        dibujarSeccion("5", "Aceptacion Contractual y Firma Digital del Cliente");

        const declaracion = "Las partes suscriben la presente Orden de Cambio aceptando la modificacion de alcance, el desplazamiento de fechas en el Plan de Ejecucion BIM (BEP/TIDP) y el ajuste economico aqui estipulado, conservando vigentes las demas clausulas del Acuerdo de Servicios Profesionales.";
        const decLines = dividirLineas(declaracion, fontRegular, 8.2, contentWidth - 10);
        for (const dl of decLines) {
            verificarSalto(14);
            page.drawText(dl, { x: marginX + 6, y: y - 10, size: 8.2, font: fontRegular, color: colorSlate });
            y -= 12;
        }
        y -= 10;

        verificarSalto(135);
        page.drawRectangle({
            x: marginX, y: y - 118, width: contentWidth, height: 118,
            color: colorLightBg, borderColor: colorBorder, borderWidth: 0.8
        });

        if (firmante.signaturePng && firmante.signaturePng.startsWith("data:image/png")) {
            try {
                const sigBytes = dataUrlToUint8(firmante.signaturePng);
                const sigImage = await pdfDoc.embedPng(sigBytes);
                page.drawImage(sigImage, {
                    x: marginX + 24,
                    y: y - 62,
                    width: 190,
                    height: 46
                });
            } catch (e) {
                console.warn("No se pudo incrustar imagen de firma:", e);
            }
        }

        page.drawLine({
            start: { x: marginX + 20, y: y - 66 },
            end: { x: marginX + 235, y: y - 66 },
            thickness: 0.8,
            color: colorNavy
        });

        page.drawText(limpiarTextoPdf(firmante.nombre || "EL CLIENTE"), {
            x: marginX + 20, y: y - 79, size: 8.6, font: fontBold, color: colorNavy
        });
        page.drawText(`Doc: ${limpiarTextoPdf(firmante.documento || "N/A")}  |  Calidad: ${limpiarTextoPdf(firmante.cargo || "Propietario / Contratante")}`, {
            x: marginX + 20, y: y - 92, size: 7.8, font: fontRegular, color: colorSlate
        });
        page.drawText(`Fecha y hora de aprobacion: ${fechaFormalizacion}`, {
            x: marginX + 20, y: y - 105, size: 7.5, font: fontRegular, color: colorMuted
        });

        // Pie de página en todas las hojas
        const totalPages = pdfDoc.getPageCount();
        for (let i = 0; i < totalPages; i++) {
            const p = pdfDoc.getPage(i);
            p.drawLine({
                start: { x: marginX, y: 42 }, end: { x: marginX + contentWidth, y: 42 },
                thickness: 0.6, color: colorBorder
            });
            p.drawText("InnovArqZ Soluciones Integrales S.A.S. | Anexo Contractual ISO 19650-2 | Validacion Criptografica SHA-256", {
                x: marginX, y: 30, size: 7.2, font: fontRegular, color: colorMuted
            });
            p.drawText(`Pagina ${i + 1} de ${totalPages}`, {
                x: pageWidth - marginX - 52, y: 30, size: 7.2, font: fontBold, color: colorNavy
            });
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
