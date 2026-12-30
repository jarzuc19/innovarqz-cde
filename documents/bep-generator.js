/**
 * ============================================================================
 * MÓDULO GENERADOR DE PLAN DE EJECUCIÓN BIM (BEP / TIDP) - ISO 19650-2
 * Archivo: documents/bep-generator.js
 * Versión: 3.3 (Formato Carta unificado + Membrete + SHA-256 visible) - InnovArqZ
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
                // Si una sola palabra (ej. código ISO largo) supera maxWidth, se parte por caracteres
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

    /**
     * Genera el documento PDF oficial del BEP y su matriz TIDP bajo ISO 19650-2
     * Formato unificado: Tamaño Carta (Letter — 612 × 792 pt)
     */
    async function generarDocumentoBEP({ proyecto, bep, milestones = [], participantes = [], director = {} }) {
        if (!window.PDFLib) {
            throw new Error("La librería PDFLib no está cargada en el navegador.");
        }

        const { PDFDocument, rgb, StandardFonts, degrees } = window.PDFLib;
        const pdfDoc = await PDFDocument.create();

        const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
        const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
        const fontOblique = await pdfDoc.embedFont(StandardFonts.HelveticaOblique);

        // Paleta Institucional InnovArqZ
        const colorNavy = rgb(15 / 255, 23 / 255, 42 / 255);      // #0f172a
        const colorCopper = rgb(217 / 255, 119 / 255, 6 / 255);   // #d97706
        const colorSlate = rgb(51 / 255, 65 / 255, 85 / 255);     // #334155
        const colorMuted = rgb(100 / 255, 116 / 255, 139 / 255);  // #64748b
        const colorLightBg = rgb(248 / 255, 250 / 255, 252 / 255);// #f8fafc
        const colorBorder = rgb(203 / 255, 213 / 255, 225 / 255); // #cbd5e1
        const colorWhite = rgb(1, 1, 1);

        // Tamaño Carta unificado (Letter)
        const pageWidth = 612;
        const pageHeight = 792;
        const leftMargin = 50;
        const rightMargin = pageWidth - 50;
        const contentWidth = rightMargin - leftMargin; // 512 pt
        const bottomLimit = 80;

        const codigoProyecto = limpiarTextoPdf(proyecto.codigo_proyecto || "PRY-000");
        const versionBep = limpiarTextoPdf(bep.version_bep || "A1");
        const fileName = `${codigoProyecto}_INNO_ZZ_BEP_COOR_${versionBep}.pdf`;
        const fechaEmision = new Date().toLocaleString("es-CO", {
            timeZone: "America/Bogota",
            year: "numeric", month: "long", day: "numeric",
            hour: "2-digit", minute: "2-digit"
        });

        const semillaControl = [
            fileName,
            codigoProyecto,
            versionBep,
            fechaEmision,
            bep.sistema_coordenadas || "",
            bep.lod_objetivo || "",
            milestones.map(m => `${m.raiz_iso_esperada}:${m.fecha_pactada}`).join(";")
        ].join("|");
        const hashControlContenido = await calcularSha256Texto(semillaControl);

        let page = null;
        let y = 0;

        function dibujarMembrete(esPortada = false) {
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
                page.drawText("PLAN DE EJECUCIÓN BIM (BEP) Y MATRIZ DE ENTREGABLES (TIDP)", {
                    x: leftMargin, y: 675, size: 12.2, font: fontBold, color: colorNavy
                });
                page.drawText(`ESTÁNDAR ISO 19650-2 • ID: ${fileName} • EMISIÓN: ${fechaEmision}`, {
                    x: leftMargin, y: 660, size: 7.6, font: fontBold, color: colorCopper
                });
                y = 644;
            } else {
                page.drawText(`CONTINUACIÓN BEP / TIDP (${codigoProyecto}) • ID: ${fileName}`, {
                    x: leftMargin, y: 682, size: 8, font: fontBold, color: colorCopper
                });
                y = 666;
            }
        }

        function verificarSaltoPagina(alturaRequerida) {
            if (y - alturaRequerida < bottomLimit) {
                dibujarMembrete(false);
            }
        }

        function dibujarTituloSeccion(numero, titulo) {
            verificarSaltoPagina(34);
            page.drawRectangle({
                x: leftMargin,
                y: y - 18,
                width: contentWidth,
                height: 20,
                color: colorLightBg,
                borderColor: colorBorder,
                borderWidth: 0.8
            });
            page.drawRectangle({
                x: leftMargin,
                y: y - 18,
                width: 4,
                height: 20,
                color: colorCopper
            });
            page.drawText(`${numero}. ${limpiarTextoPdf(titulo).toUpperCase()}`, {
                x: leftMargin + 10,
                y: y - 12,
                size: 8.8,
                font: fontBold,
                color: colorNavy
            });
            y -= 26;
        }

        function dibujarFilaClaveValor(clave, valor) {
            const valTexto = limpiarTextoPdf(valor || "No especificado");
            const lineas = dividirLineas(valTexto, fontRegular, 8.4, contentWidth - 175);
            const alto = Math.max(15, lineas.length * 11.5 + 4);
            verificarSaltoPagina(alto + 4);

            page.drawText(`${limpiarTextoPdf(clave)}:`, {
                x: leftMargin + 6,
                y: y - 10,
                size: 8.3,
                font: fontBold,
                color: colorSlate
            });

            lineas.forEach((linea, idx) => {
                page.drawText(linea, {
                    x: leftMargin + 170,
                    y: y - 10 - idx * 11.5,
                    size: 8.4,
                    font: fontRegular,
                    color: colorNavy
                });
            });

            page.drawLine({
                start: { x: leftMargin, y: y - alto },
                end: { x: rightMargin, y: y - alto },
                thickness: 0.4,
                color: colorBorder
            });

            y -= alto + 2;
        }

        // =====================================================================
        // PÁGINA 1: IDENTIFICACIÓN Y PARÁMETROS TÉCNICOS DEL BEP
        // =====================================================================
        dibujarMembrete(true);

        dibujarTituloSeccion("1", "Identificación General del Proyecto y Entorno Común de Datos (CDE)");
        dibujarFilaClaveValor("Código Oficial CDE", codigoProyecto);
        dibujarFilaClaveValor("Nombre / Descripción", proyecto.nombre || codigoProyecto);
        dibujarFilaClaveValor("Cliente / Contratante", proyecto.cliente || "No especificado");
        dibujarFilaClaveValor("Localización", proyecto.ubicacion || "Colombia");
        dibujarFilaClaveValor("Tipología / Plantilla BEP", bep.plantilla_tipo || "Personalizado");
        dibujarFilaClaveValor("Versión del BEP", `${versionBep} (Línea Base Contractual ISO 19650)`);
        dibujarFilaClaveValor("Plataforma CDE Oficial", "https://cde.innovarqzsas.com");
        dibujarFilaClaveValor("Dirección Técnica BIM", `${director.nombre_completo || "Arq. James Ramiro Zúñiga Caipe"} (${director.cargo || "Director General / BIM Manager"})`);

        y -= 8;
        dibujarTituloSeccion("2", "Parámetros Técnicos de Modelado y Estándares BIM");
        dibujarFilaClaveValor("Sistema de Coordenadas", bep.sistema_coordenadas);
        dibujarFilaClaveValor("Unidades y Precisión", bep.unidades_modelado);
        dibujarFilaClaveValor("Nivel de Desarrollo (LOD)", bep.lod_objetivo);
        dibujarFilaClaveValor("Tolerancia Clash Detection", bep.tolerancia_clash);
        dibujarFilaClaveValor("Software Autorizado", bep.software_autorizado);
        const nivelesTexto = Array.isArray(bep.niveles_oficiales)
            ? bep.niveles_oficiales.join("  |  ")
            : limpiarTextoPdf(bep.niveles_oficiales || "ZZ | 01 | RF");
        dibujarFilaClaveValor("Códigos de Nivel ISO", nivelesTexto);
        dibujarFilaClaveValor("Rondas de Ajuste Incluidas", `Hasta ${bep.rondas_ajuste_max || 2} rondas sobre esquema base (cambios posteriores requieren Orden de Cambio)`);

        if (bep.alcance_general) {
            y -= 8;
            dibujarTituloSeccion("3", "Alcance Técnico y Delimitación Normativa del Contrato");
            const lineasAlcance = dividirLineas(bep.alcance_general, fontRegular, 8.3, contentWidth - 12);
            for (const linea of lineasAlcance) {
                verificarSaltoPagina(14);
                page.drawText(linea, {
                    x: leftMargin + 6,
                    y: y - 9,
                    size: 8.3,
                    font: fontRegular,
                    color: colorSlate
                });
                y -= 12;
            }
            y -= 6;
        }

        // =====================================================================
        // SECCIÓN 4: DIRECTORIO DE PARTICIPANTES (CON EMPRESA / ENTIDAD)
        // =====================================================================
        y -= 6;
        dibujarTituloSeccion("4", "Directorio de Participantes y Roles ISO 19650");

        const colP = [155, 145, 92, 120]; // Total = 512
        verificarSaltoPagina(24);
        page.drawRectangle({ x: leftMargin, y: y - 18, width: contentWidth, height: 18, color: colorNavy });
        const headersP = ["Participante / Empresa", "Correo Institucional (OTP)", "Rol ISO 19650", "Contenedores CDE"];
        let xCursor = leftMargin + 5;
        headersP.forEach((h, i) => {
            page.drawText(h, { x: xCursor, y: y - 12, size: 7.4, font: fontBold, color: colorWhite });
            xCursor += colP[i];
        });
        y -= 18;

        const listaPart = participantes.length > 0 ? participantes : [{
            nombre_completo: director.nombre_completo || "Arq. James Ramiro Zúñiga Caipe",
            email: director.email || "gerenciabim@innovarqzsas.com",
            empresa: "InnovArqZ Soluciones Integrales",
            rol: "SUPER_ADMIN"
        }];

        for (const part of listaPart) {
            const rol = limpiarTextoPdf(part.rol || "CLIENTE");
            let contenedores = "03_PUBLISHED";
            if (rol === "SUPER_ADMIN") contenedores = "WIP | SHARED | PUBLISHED | ARCHIVED";
            else if (rol === "MODELADOR") contenedores = "01_WIP | 02_SHARED";
            else if (rol === "REVISOR_EXTERNO") contenedores = "02_SHARED | 03_PUBLISHED";

            const nombrePart = limpiarTextoPdf(part.nombre_completo || part.nombre || "Participante");
            const empresaPart = limpiarTextoPdf(part.empresa || "Particular");
            const lineasNom = dividirLineas(nombrePart, fontBold, 7.4, colP[0] - 8);
            const lineasEmail = dividirLineas(part.email || "", fontRegular, 7.2, colP[1] - 8);
            const maxLineas = Math.max(lineasNom.length + 1, lineasEmail.length);
            const rowH = Math.max(22, maxLineas * 9.5 + 6);

            verificarSaltoPagina(rowH + 2);
            page.drawRectangle({
                x: leftMargin, y: y - rowH, width: contentWidth, height: rowH,
                color: colorWhite, borderColor: colorBorder, borderWidth: 0.4
            });

            let cx = leftMargin + 5;
            lineasNom.forEach((ln, li) => {
                page.drawText(ln, { x: cx, y: y - 10 - li * 9, size: 7.4, font: fontBold, color: colorNavy });
            });
            page.drawText(empresaPart.slice(0, 32), {
                x: cx, y: y - 10 - lineasNom.length * 9, size: 6.6, font: fontOblique, color: colorMuted
            });
            cx += colP[0];

            lineasEmail.forEach((le, li) => {
                page.drawText(le, { x: cx, y: y - 11 - li * 9, size: 7.2, font: fontRegular, color: colorNavy });
            });
            cx += colP[1];

            page.drawText(rol, { x: cx, y: y - 11, size: 7.2, font: fontBold, color: colorCopper });
            cx += colP[2];

            page.drawText(contenedores, { x: cx, y: y - 11, size: 6.8, font: fontRegular, color: colorSlate });
            y -= rowH;
        }

        // =====================================================================
        // SECCIÓN 5: MATRIZ DE HITOS Y CRONOGRAMA DE ENTREGABLES (TIDP)
        // =====================================================================
        y -= 14;
        dibujarTituloSeccion("5", "Plan Maestro de Entrega de Información (TIDP / Cronograma)");

        const colT = [95, 160, 134, 59, 64]; // Total = 512
        verificarSaltoPagina(24);
        page.drawRectangle({ x: leftMargin, y: y - 18, width: contentWidth, height: 18, color: colorNavy });
        const headersT = ["Hito / Fase", "Código Raíz ISO 19650", "Entregable Programado", "Meta", "Fecha Límite"];
        let xt = leftMargin + 5;
        headersT.forEach((h, i) => {
            page.drawText(h, { x: xt, y: y - 12, size: 7.4, font: fontBold, color: colorWhite });
            xt += colT[i];
        });
        y -= 18;

        if (milestones.length === 0) {
            verificarSaltoPagina(20);
            page.drawText("Sin hitos programados inicialmente (configurable desde el panel TIDP del CDE).", {
                x: leftMargin + 6, y: y - 13, size: 8, font: fontRegular, color: colorMuted
            });
            y -= 20;
        } else {
            for (const m of milestones) {
                const faseLineas = dividirLineas(m.fase_hito || "", fontBold, 7.1, colT[0] - 8);
                const raizLineas = dividirLineas(m.raiz_iso_esperada || "", fontBold, 7.0, colT[1] - 8);
                const descLineas = dividirLineas(m.descripcion_entregable || "", fontRegular, 7.1, colT[2] - 8);
                const rowH = Math.max(18, Math.max(faseLineas.length, raizLineas.length, descLineas.length) * 9.5 + 6);
                verificarSaltoPagina(rowH + 2);

                page.drawRectangle({
                    x: leftMargin, y: y - rowH, width: contentWidth, height: rowH,
                    color: colorWhite, borderColor: colorBorder, borderWidth: 0.4
                });

                let cx = leftMargin + 5;
                faseLineas.forEach((fl, idx) => {
                    page.drawText(fl, { x: cx, y: y - 10 - idx * 9.2, size: 7.1, font: fontBold, color: colorNavy });
                });
                cx += colT[0];

                raizLineas.forEach((rl, idx) => {
                    page.drawText(rl, { x: cx, y: y - 10 - idx * 9.2, size: 7.0, font: fontBold, color: colorCopper });
                });
                cx += colT[1];

                descLineas.forEach((dl, idx) => {
                    page.drawText(dl, { x: cx, y: y - 10 - idx * 9.2, size: 7.1, font: fontRegular, color: colorSlate });
                });
                cx += colT[2];

                const metaShort = m.contenedor_meta === "02_SHARED" ? "SHARED" : "PUBLISHED";
                page.drawText(metaShort, { x: cx, y: y - 10, size: 6.9, font: fontBold, color: colorNavy });
                cx += colT[3];

                page.drawText(limpiarTextoPdf(m.fecha_pactada || ""), { x: cx, y: y - 10, size: 7.2, font: fontBold, color: colorNavy });
                y -= rowH;
            }
        }

        // =====================================================================
        // SECCIÓN 6: PROTOCOLO DE NOMENCLATURA Y CONTROL DOCUMENTAL (SHA-256)
        // =====================================================================
        y -= 14;
        dibujarTituloSeccion("6", "Reglas de Nomenclatura Obligatoria y Control Documental");
        const reglasIso = [
            `Formato estricto de 6 campos: ${codigoProyecto}_[ORIGINADOR]_[ZONA/NIVEL]_[TIPO]_[DISCIPLINA]_[ESTADO].[ext]`,
            "Tipos de gobernanza oficiales: BEP (Plan de Ejecución BIM), OC (Orden de Cambio), ACT (Acta Formal), INF (Informe Técnico).",
            "Contenedores de información: 01_WIP -> 02_SHARED -> 03_PUBLISHED -> 04_ARCHIVED (Histórico _OLD_ / _RETIRED_).",
            "Toda modificación fuera de las rondas de ajuste pactadas o ampliación de alcance deberá formalizarse mediante Orden de Cambio (OC) firmada en el CDE."
        ];
        for (const rTxt of reglasIso) {
            const rLineas = dividirLineas(`• ${rTxt}`, fontRegular, 8.0, contentWidth - 10);
            for (const rl of rLineas) {
                verificarSaltoPagina(13);
                page.drawText(rl, { x: leftMargin + 6, y: y - 9, size: 8.0, font: fontRegular, color: colorSlate });
                y -= 11.5;
            }
            y -= 2;
        }

        // Recuadro de integridad criptográfica SHA-256 visible
        y -= 8;
        verificarSaltoPagina(50);
        page.drawRectangle({
            x: leftMargin, y: y - 40, width: contentWidth, height: 40,
            color: colorLightBg, borderColor: colorCopper, borderWidth: 0.8
        });
        page.drawText("CONTROL DE INTEGRIDAD DOCUMENTAL (ISO 19650-2)", {
            x: leftMargin + 10, y: y - 14, size: 7.4, font: fontBold, color: colorCopper
        });
        page.drawText(`Documento: ${fileName}  |  Versión BEP: ${versionBep}  |  Emisión: ${fechaEmision}`, {
            x: leftMargin + 10, y: y - 25, size: 7.2, font: fontRegular, color: colorSlate
        });
        page.drawText(`Hash SHA-256 (Línea Base): ${hashControlContenido}`, {
            x: leftMargin + 10, y: y - 35, size: 6.7, font: fontBold, color: colorNavy
        });

        // =====================================================================
        // PIE DE PÁGINA INSTITUCIONAL EN TODAS LAS PÁGINAS
        // =====================================================================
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

    window.BepGenerator = {
        generarDocumentoBEP
    };
})();
