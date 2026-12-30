// ==============================================================================
// MÓDULO DOCUMENTAL PDF & RESPALDOS ISO 19650 — INNOVARQZ CDE v3.2
// Formato unificado: Tamaño Carta (Letter — 612 × 792 pt)
// ==============================================================================

async function asegurarLibreriaPDFLib() {
    if (!window.PDFLib) {
        await new Promise(resolve => {
            const script = document.createElement("script");
            script.src = "https://unpkg.com/pdf-lib/dist/pdf-lib.min.js";
            script.onload = resolve;
            document.head.appendChild(script);
        });
    }
}

function dibujarMembreteCorporativoPDF(targetPage, fonts, colors, layout) {
    const { fontBold, fontRegular } = fonts;
    const { colorDark, colorCopper, colorSlate } = colors;
    const { leftMargin, rightMargin, printableWidth } = layout;
    const { rgb, degrees } = window.PDFLib;

    targetPage.drawText("InnovArqZ", {
        x: 130, y: 300, size: 76, font: fontBold,
        color: rgb(15 / 255, 23 / 255, 42 / 255),
        opacity: 0.035, rotate: degrees(32)
    });

    targetPage.drawText("Innov", { x: leftMargin, y: 740, size: 24, font: fontBold, color: colorDark });
    targetPage.drawText("ArqZ", { x: leftMargin + 65, y: 740, size: 24, font: fontBold, color: colorCopper });
    targetPage.drawText("SOLUCIONES INTEGRALES", { x: leftMargin, y: 726, size: 8, font: fontBold, color: colorSlate });
    targetPage.drawText("Consultoría BIM/CIM • Arquitectura • Ingeniería", { x: leftMargin, y: 713, size: 7.5, font: fontBold, color: colorCopper });

    const credDirector = "DIRECTOR: Arq. James R. Zuñiga C.";
    const credMatricula = "M.P CPNAA No: A137812026-1122783013";
    const credWeb = "PORTAFOLIO: www.innovarqzsas.com/portafolio";

    targetPage.drawText(credDirector, { x: rightMargin - fontRegular.widthOfTextAtSize(credDirector, 7.5), y: 740, size: 7.5, font: fontRegular, color: colorDark });
    targetPage.drawText(credMatricula, { x: rightMargin - fontRegular.widthOfTextAtSize(credMatricula, 7.5), y: 726, size: 7.5, font: fontRegular, color: colorDark });
    targetPage.drawText(credWeb, { x: rightMargin - fontRegular.widthOfTextAtSize(credWeb, 7.5), y: 713, size: 7.5, font: fontRegular, color: colorDark });

    const yLine = 700;
    const copperWidth = printableWidth * 0.32;
    targetPage.drawLine({ start: { x: leftMargin, y: yLine }, end: { x: leftMargin + copperWidth, y: yLine }, thickness: 2.5, color: colorCopper });
    targetPage.drawLine({ start: { x: leftMargin + copperWidth, y: yLine }, end: { x: rightMargin, y: yLine }, thickness: 2.5, color: colorDark });
}

function estamparPieDePaginaCorporativo(pdfDoc, fonts, colors, layout) {
    const { fontBold, fontRegular, fontOblique } = fonts;
    const { colorDark, colorCopper, colorSlate, colorBorder } = colors;
    const { leftMargin, rightMargin, pageWidth } = layout;

    const allPages = pdfDoc.getPages();
    const totalPages = allPages.length;
    const yFooterLine = 66;
    const lineWeb = "Web Oficial: www.innovarqzsas.com";
    const lineEmail = "Email: gerenciabim@innovarqzsas.com";
    const lineTel = "TEL / WA: +57 315 850 5885";

    allPages.forEach((p, idx) => {
        p.drawLine({ start: { x: leftMargin, y: yFooterLine }, end: { x: rightMargin, y: yFooterLine }, thickness: 1, color: colorBorder });
        p.drawText("InnovArqZ Soluciones Integrales", { x: leftMargin, y: 51, size: 8.5, font: fontBold, color: colorDark });
        p.drawText('"Construimos juntos el valor de tus espacios', { x: leftMargin, y: 39, size: 7.5, font: fontOblique, color: colorDark });
        p.drawText('DE PRINCIPIO A FIN"', { x: leftMargin, y: 27, size: 10, font: fontBold, color: colorCopper });

        const pageNumText = `Página ${idx + 1} de ${totalPages}`;
        const pageNumWidth = fontBold.widthOfTextAtSize(pageNumText, 8);
        p.drawText(pageNumText, {
            x: (pageWidth - pageNumWidth) / 2,
            y: 39,
            size: 8,
            font: fontBold,
            color: colorSlate
        });

        p.drawText(lineWeb, { x: rightMargin - fontRegular.widthOfTextAtSize(lineWeb, 7.5), y: 51, size: 7.5, font: fontRegular, color: colorDark });
        p.drawText(lineEmail, { x: rightMargin - fontRegular.widthOfTextAtSize(lineEmail, 7.5), y: 39, size: 7.5, font: fontRegular, color: colorDark });
        p.drawText(lineTel, { x: rightMargin - fontRegular.widthOfTextAtSize(lineTel, 7.5), y: 27, size: 7.5, font: fontBold, color: colorDark });
    });
}

function sanitizarTextoPDF(texto) {
    return String(texto || "")
        .replace(/[\r\n]+/g, " ")
        .replace(/[^\x20-\x7E\xA0-\xFF]/g, "")
        .trim();
}

function partirTextoEnLineas(texto, maxChars = 68) {
    const limpio = sanitizarTextoPDF(texto);
    if (limpio.length <= maxChars) return [limpio];
    const palabras = limpio.split(" ");
    const lineas = [];
    let actual = "";
    palabras.forEach(p => {
        if ((actual + " " + p).trim().length <= maxChars) {
            actual = (actual + " " + p).trim();
        } else {
            if (actual) lineas.push(actual);
            if (p.length > maxChars) {
                for (let i = 0; i < p.length; i += maxChars) {
                    lineas.push(p.substring(i, i + maxChars));
                }
                actual = "";
            } else {
                actual = p;
            }
        }
    });
    if (actual) lineas.push(actual);
    return lineas;
}

// ==============================================================================
// 1. COMPILACIÓN DE CERTIFICADO DE BITÁCORA COMPLETA ISO 19650 + RESPALDO CSV
// ==============================================================================
async function compilarCertificadoBitacoraCompleta(contexto) {
    await asegurarLibreriaPDFLib();
    const { PDFDocument, rgb, StandardFonts } = window.PDFLib;

    const {
        proyectoId,
        codigoProyecto,
        nombreCertificadoISO,
        datosValidacion // opcional (cuando proviene de firma del cliente)
    } = contexto;

    const { data: logsRaw, error } = await supabaseClient
        .from("audit_logs")
        .select("*")
        .eq("proyecto_id", proyectoId)
        .order("id", { ascending: false });

    if (error) throw new Error("Error consultando bitácora en Supabase: " + error.message);

    const logsOrdenados = (logsRaw || []).slice().sort((a, b) => {
        const timeA = new Date(a.version).getTime() || 0;
        const timeB = new Date(b.version).getTime() || 0;
        if (timeB !== timeA) return timeB - timeA;
        return (b.id || 0) - (a.id || 0);
    });

    // Generar CSV estructurado para respaldo en 04_ARCHIVED
    const csvRows = ["ID,Fecha_Hora,Evento_Archivo,Estado_Origen,Estado_Destino,Detalle_URL,Activo"];
    logsOrdenados.forEach(l => {
        const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
        csvRows.push([
            esc(l.id),
            esc(l.version),
            esc(l.archivo_nombre),
            esc(l.estado_origen),
            esc(l.estado_destino),
            esc(l.drive_file_url),
            esc(l.activo)
        ].join(","));
    });
    const csvContenido = "\uFEFF" + csvRows.join("\n");
    const csvBase64 = btoa(unescape(encodeURIComponent(csvContenido)));

    // Compilar PDF multipágina en Tamaño Carta (Letter)
    const pdfDoc = await PDFDocument.create();
    const pageWidth = 612;
    const pageHeight = 792;
    const leftMargin = 50;
    const rightMargin = pageWidth - 50;
    const printableWidth = rightMargin - leftMargin;

    const fonts = {
        fontBold: await pdfDoc.embedFont(StandardFonts.HelveticaBold),
        fontRegular: await pdfDoc.embedFont(StandardFonts.Helvetica),
        fontOblique: await pdfDoc.embedFont(StandardFonts.HelveticaOblique)
    };
    const colors = {
        colorDark: rgb(15 / 255, 23 / 255, 42 / 255),
        colorCopper: rgb(217 / 255, 119 / 255, 6 / 255),
        colorSlate: rgb(100 / 255, 116 / 255, 139 / 255),
        colorBorder: rgb(203 / 255, 213 / 255, 225 / 255)
    };
    const layout = { leftMargin, rightMargin, printableWidth, pageWidth, pageHeight };

    const fechaStr = new Date().toLocaleString("es-CO", { timeZone: "America/Bogota" });
    const semillaBitacora = `${nombreCertificadoISO}|${codigoProyecto}|${fechaStr}|${logsOrdenados.length}|${logsOrdenados.map(x => x.id + ":" + x.archivo_nombre).join(";")}`;
    const hashBitacora = await calcularHashSHA256Local(semillaBitacora);

    const dibujarCabeceraBitacora = (targetPage, yTop, esContinuacion = false) => {
        if (esContinuacion) {
            targetPage.drawText(`CONTINUACIÓN BITÁCORA CRONOLÓGICA (${codigoProyecto}) • ID: ${nombreCertificadoISO}`, {
                x: leftMargin, y: yTop + 10, size: 8.5, font: fonts.fontBold, color: colors.colorCopper
            });
        }
        targetPage.drawRectangle({
            x: leftMargin, y: yTop - 18, width: printableWidth, height: 18,
            color: rgb(241 / 255, 245 / 255, 249 / 255),
            borderColor: colors.colorBorder, borderWidth: 0.8
        });
        targetPage.drawText("FECHA / HORA", { x: leftMargin + 6, y: yTop - 12, size: 7.5, font: fonts.fontBold, color: colors.colorSlate });
        targetPage.drawText("CONTENEDOR", { x: leftMargin + 102, y: yTop - 12, size: 7.5, font: fonts.fontBold, color: colors.colorSlate });
        targetPage.drawText("EVENTO / ENTREGABLE Y TRAZABILIDAD ISO 19650", { x: leftMargin + 178, y: yTop - 12, size: 7.5, font: fonts.fontBold, color: colors.colorSlate });
    };

    let currentPage = pdfDoc.addPage([pageWidth, pageHeight]);
    dibujarMembreteCorporativoPDF(currentPage, fonts, colors, layout);

    currentPage.drawText("CERTIFICADO DE TRAZABILIDAD Y BITÁCORA DE AUDITORÍA", { x: leftMargin, y: 668, size: 12.5, font: fonts.fontBold, color: colors.colorDark });
    currentPage.drawText(`RESPALDO INMUTABLE ISO 19650-2 • ID: ${nombreCertificadoISO}`, { x: leftMargin, y: 652, size: 8.5, font: fonts.fontBold, color: colors.colorCopper });

    const yBoxTop = 640;
    const boxHeight = datosValidacion ? 94 : 62;
    currentPage.drawRectangle({
        x: leftMargin, y: yBoxTop - boxHeight, width: printableWidth, height: boxHeight,
        color: rgb(248 / 255, 250 / 255, 252 / 255),
        borderColor: colors.colorBorder, borderWidth: 1
    });

    const col1X = leftMargin + 12;
    const col2X = leftMargin + 265;
    let yRow = yBoxTop - 16;

    currentPage.drawText("PROYECTO:", { x: col1X, y: yRow, size: 8, font: fonts.fontBold, color: colors.colorSlate });
    currentPage.drawText(`${codigoProyecto || 'PRY-GENERAL'}`, { x: col1X + 82, y: yRow, size: 8.5, font: fonts.fontBold, color: colors.colorDark });

    currentPage.drawText("EMISIÓN:", { x: col2X, y: yRow, size: 8, font: fonts.fontBold, color: colors.colorSlate });
    currentPage.drawText(`${fechaStr}`, { x: col2X + 78, y: yRow, size: 8, font: fonts.fontRegular, color: colors.colorDark });

    yRow -= 16;
    currentPage.drawText("TOTAL EVENTOS:", { x: col1X, y: yRow, size: 8, font: fonts.fontBold, color: colors.colorSlate });
    currentPage.drawText(`${logsOrdenados.length} registros auditados`, { x: col1X + 82, y: yRow, size: 8, font: fonts.fontBold, color: colors.colorDark });

    currentPage.drawText("ESTADO:", { x: col2X, y: yRow, size: 8, font: fonts.fontBold, color: colors.colorSlate });
    currentPage.drawText(datosValidacion ? "VALIDADO POR FIRMA CLIENTE" : "CORTE DE AUDITORÍA CDE", { x: col2X + 78, y: yRow, size: 8, font: fonts.fontBold, color: colors.colorCopper });

    yRow -= 16;
    currentPage.drawText("HASH SHA-256:", { x: col1X, y: yRow, size: 8, font: fonts.fontBold, color: colors.colorSlate });
    currentPage.drawText(`${hashBitacora}`, { x: col1X + 82, y: yRow, size: 7.2, font: fonts.fontRegular, color: colors.colorDark });

    if (datosValidacion) {
        yRow -= 16;
        currentPage.drawText("ACTA VINCULADA:", { x: col1X, y: yRow, size: 8, font: fonts.fontBold, color: colors.colorSlate });
        currentPage.drawText(`${datosValidacion.nombreActaISO}`, { x: col1X + 82, y: yRow, size: 8, font: fonts.fontBold, color: colors.colorCopper });

        currentPage.drawText("FIRMANTE:", { x: col2X, y: yRow, size: 8, font: fonts.fontBold, color: colors.colorSlate });
        currentPage.drawText(`${datosValidacion.nombre} (${datosValidacion.tipoDoc} ${datosValidacion.numDoc})`, { x: col2X + 78, y: yRow, size: 7.8, font: fonts.fontRegular, color: colors.colorDark });
    }

    const yTableTop = yBoxTop - boxHeight - 16;
    dibujarCabeceraBitacora(currentPage, yTableTop, false);

    let yCursor = yTableTop - 30;

    if (logsOrdenados.length === 0) {
        currentPage.drawText("No se encontraron eventos registrados en la bitácora del proyecto.", {
            x: leftMargin + 12, y: yCursor, size: 8.5, font: fonts.fontOblique, color: colors.colorSlate
        });
    } else {
        for (let i = 0; i < logsOrdenados.length; i++) {
            const log = logsOrdenados[i];
            const fechaEv = sanitizarTextoPDF(log.version || "Sin fecha");
            const destinoEv = sanitizarTextoPDF(log.estado_destino || "N/A");
            const nombreEv = sanitizarTextoPDF(log.archivo_nombre || "");
            const detalleRaw = sanitizarTextoPDF(log.drive_file_url || "");
            const detalleCorto = detalleRaw.startsWith("http") ? "Archivo custodiado en Drive" : detalleRaw;

            const lineasNombre = partirTextoEnLineas(nombreEv, 54);
            const lineasDetalle = detalleCorto ? partirTextoEnLineas(detalleCorto, 62) : [];
            const altoFila = (lineasNombre.length * 10) + (lineasDetalle.length * 10) + 8;

            if (yCursor - altoFila < 85) {
                currentPage = pdfDoc.addPage([pageWidth, pageHeight]);
                dibujarMembreteCorporativoPDF(currentPage, fonts, colors, layout);
                const yCont = 662;
                dibujarCabeceraBitacora(currentPage, yCont, true);
                yCursor = yCont - 30;
            }

            currentPage.drawText(fechaEv, { x: leftMargin + 6, y: yCursor, size: 7.2, font: fonts.fontRegular, color: colors.colorSlate });
            currentPage.drawText(destinoEv, { x: leftMargin + 102, y: yCursor, size: 7.2, font: fonts.fontBold, color: colors.colorCopper });

            let ySub = yCursor;
            lineasNombre.forEach(ln => {
                currentPage.drawText(ln, { x: leftMargin + 178, y: ySub, size: 7.8, font: fonts.fontBold, color: colors.colorDark });
                ySub -= 10;
            });

            lineasDetalle.forEach(ln => {
                currentPage.drawText(ln, { x: leftMargin + 178, y: ySub, size: 7.2, font: fonts.fontRegular, color: colors.colorSlate });
                ySub -= 10;
            });

            currentPage.drawLine({
                start: { x: leftMargin, y: ySub + 4 },
                end: { x: rightMargin, y: ySub + 4 },
                thickness: 0.4,
                color: colors.colorBorder
            });

            yCursor = ySub - 6;
        }
    }

    estamparPieDePaginaCorporativo(pdfDoc, fonts, colors, layout);
    const pdfBase64 = await pdfDoc.saveAsBase64({ dataUri: false });

    return {
        pdfBase64,
        csvBase64,
        hashBitacora,
        totalEventos: logsOrdenados.length
    };
}

// ==============================================================================
// 2. GENERACIÓN DE ACTA DE SATISFACCIÓN CON QR ENLAZADO A BITÁCORA EN DRIVE
// ==============================================================================
async function generarPDFActaRecibo(datosCliente, nombreActaISO, urlCertificadoBitacora = "") {
    await asegurarLibreriaPDFLib();
    const { PDFDocument, rgb, StandardFonts } = window.PDFLib;

    const pdfDoc = await PDFDocument.create();
    const pageWidth = 612;
    const pageHeight = 792;
    const leftMargin = 50;
    const rightMargin = pageWidth - 50;
    const printableWidth = rightMargin - leftMargin;

    const fonts = {
        fontBold: await pdfDoc.embedFont(StandardFonts.HelveticaBold),
        fontRegular: await pdfDoc.embedFont(StandardFonts.Helvetica),
        fontOblique: await pdfDoc.embedFont(StandardFonts.HelveticaOblique)
    };
    const colors = {
        colorDark: rgb(15 / 255, 23 / 255, 42 / 255),
        colorCopper: rgb(217 / 255, 119 / 255, 6 / 255),
        colorSlate: rgb(100 / 255, 116 / 255, 139 / 255),
        colorBorder: rgb(203 / 255, 213 / 255, 225 / 255)
    };
    const layout = { leftMargin, rightMargin, printableWidth, pageWidth, pageHeight };

    const dibujarCabeceraTabla = (targetPage, yTopHeader, esContinuacion = false) => {
        if (esContinuacion) {
            targetPage.drawText(`CONTINUACIÓN RELACIÓN DE ENTREGABLES (${activeProjectCode || 'PRY'}) • ACTA: ${nombreActaISO}`, {
                x: leftMargin, y: yTopHeader + 10, size: 8.5, font: fonts.fontBold, color: colors.colorCopper
            });
        }

        targetPage.drawRectangle({
            x: leftMargin, y: yTopHeader - 18, width: printableWidth, height: 18,
            color: rgb(241 / 255, 245 / 255, 249 / 255),
            borderColor: colors.colorBorder, borderWidth: 0.8
        });

        targetPage.drawText("#", { x: leftMargin + 8, y: yTopHeader - 12, size: 8, font: fonts.fontBold, color: colors.colorSlate });
        targetPage.drawText("CONTENEDOR DE INFORMACIÓN ISO 19650", { x: leftMargin + 28, y: yTopHeader - 12, size: 8, font: fonts.fontBold, color: colors.colorSlate });
        targetPage.drawText("VERSIÓN / FECHA", { x: rightMargin - 100, y: yTopHeader - 12, size: 8, font: fonts.fontBold, color: colors.colorSlate });
    };

    let currentPage = pdfDoc.addPage([pageWidth, pageHeight]);
    dibujarMembreteCorporativoPDF(currentPage, fonts, colors, layout);

    currentPage.drawText("ACTA DE RECIBO A SATISFACCIÓN Y CIERRE DE HITO", { x: leftMargin, y: 668, size: 13, font: fonts.fontBold, color: colors.colorDark });
    currentPage.drawText(`ESTÁNDAR ISO 19650-2 • ID: ${nombreActaISO}`, { x: leftMargin, y: 652, size: 8.5, font: fonts.fontBold, color: colors.colorCopper });

    const fechaStr = new Date().toLocaleString("es-CO", { timeZone: "America/Bogota" });

    const yBoxTop = 640;
    const boxHeight = 90;
    currentPage.drawRectangle({
        x: leftMargin, y: yBoxTop - boxHeight, width: printableWidth, height: boxHeight,
        color: rgb(248 / 255, 250 / 255, 252 / 255),
        borderColor: colors.colorBorder, borderWidth: 1
    });

    const col1X = leftMargin + 14;
    const col2X = leftMargin + 260;
    const label1Offset = 85;
    const label2Offset = 95;
    let yRow = yBoxTop - 18;

    currentPage.drawText("PROYECTO:", { x: col1X, y: yRow, size: 8, font: fonts.fontBold, color: colors.colorSlate });
    currentPage.drawText(`${activeProjectCode || 'PRY-GENERAL'}`, { x: col1X + label1Offset, y: yRow, size: 9, font: fonts.fontBold, color: colors.colorDark });

    currentPage.drawText("FECHA / HORA:", { x: col2X, y: yRow, size: 8, font: fonts.fontBold, color: colors.colorSlate });
    currentPage.drawText(`${fechaStr}`, { x: col2X + label2Offset, y: yRow, size: 8.5, font: fonts.fontRegular, color: colors.colorDark });

    yRow -= 18;
    currentPage.drawText("CLIENTE:", { x: col1X, y: yRow, size: 8, font: fonts.fontBold, color: colors.colorSlate });
    currentPage.drawText(`${currentUser.nombre_completo || 'Cliente'}`, { x: col1X + label1Offset, y: yRow, size: 8.5, font: fonts.fontBold, color: colors.colorDark });

    currentPage.drawText("CALIDAD / CARGO:", { x: col2X, y: yRow, size: 8, font: fonts.fontBold, color: colors.colorSlate });
    currentPage.drawText(`${datosCliente.cargo}`, { x: col2X + label2Offset, y: yRow, size: 8.5, font: fonts.fontRegular, color: colors.colorDark });

    yRow -= 18;
    currentPage.drawText("FIRMANTE:", { x: col1X, y: yRow, size: 8, font: fonts.fontBold, color: colors.colorSlate });
    currentPage.drawText(`${datosCliente.nombre}`, { x: col1X + label1Offset, y: yRow, size: 8.5, font: fonts.fontRegular, color: colors.colorDark });

    currentPage.drawText("CORREO CDE:", { x: col2X, y: yRow, size: 8, font: fonts.fontBold, color: colors.colorSlate });
    currentPage.drawText(`${currentUser.email || ''}`, { x: col2X + label2Offset, y: yRow, size: 8.5, font: fonts.fontRegular, color: colors.colorSlate });

    yRow -= 18;
    currentPage.drawText("IDENTIFICACIÓN:", { x: col1X, y: yRow, size: 8, font: fonts.fontBold, color: colors.colorSlate });
    currentPage.drawText(`${datosCliente.tipoDoc} No. ${datosCliente.numDoc}`, { x: col1X + label1Offset, y: yRow, size: 8.5, font: fonts.fontBold, color: colors.colorDark });

    currentPage.drawText("ESTADO / HITO:", { x: col2X, y: yRow, size: 8, font: fonts.fontBold, color: colors.colorSlate });
    currentPage.drawText("APROBADO CONTRACTUAL (A1)", { x: col2X + label2Offset, y: yRow, size: 8.5, font: fonts.fontBold, color: colors.colorCopper });

    const yDecl = yBoxTop - boxHeight - 20;
    currentPage.drawText("DECLARACIÓN DE CONFORMIDAD Y RECIBO A SATISFACCIÓN", { x: leftMargin, y: yDecl, size: 10.5, font: fonts.fontBold, color: colors.colorCopper });

    const yDeclText = yDecl - 16;
    currentPage.drawText("Por medio del presente documento, el cliente hace constar que INNOVARQZ SOLUCIONES INTEGRALES (Arq. James Ramiro Zúñiga Caipe) cumplió a cabalidad con el objeto contractual, alcance, especificaciones técnicas y entregables de información acordados. Se confirma la recepción a entera satisfacción de los modelos BIM, planimetrías y memorias técnicas, autorizándose formalmente el cierre del hito contractual y el resguardo inmutable en el repositorio 03_PUBLISHED.", {
        x: leftMargin, y: yDeclText, size: 9.5, font: fonts.fontRegular, color: colors.colorDark, maxWidth: printableWidth, lineHeight: 14
    });

    const { data: files } = await supabaseClient
        .from("audit_logs")
        .select("*")
        .eq("proyecto_id", activeProjectId)
        .eq("estado_destino", "03_PUBLISHED")
        .eq("activo", true)
        .order("id", { ascending: false });

    const unicosPublishedNombres = [];
    const unicosPublishedMap = new Map();
    let totalBepDocs = 0;
    let totalOcDocs = 0;

    if (files && files.length > 0) {
        files.forEach(f => {
            const nom = f.archivo_nombre || "";
            if (
                !nom.includes("ACTA_") &&
                !nom.includes("NOTA_TECNICA") &&
                !nom.includes("CARGA DE ENTREGABLE") &&
                !nom.includes("PROMOCIÓN_") &&
                !nom.includes("CARGA_LOTE_ENTREGABLES") &&
                !nom.includes("EXPORTACION_BITACORA") &&
                !nom.includes("_INF_LOG_") &&
                !nom.includes("_OLD_") &&
                !nom.includes("_RETIRED_")
            ) {
                if (!unicosPublishedMap.has(nom)) {
                    unicosPublishedMap.set(nom, f);
                    if (nom.includes("_BEP_")) totalBepDocs++;
                    if (nom.includes("_OC_")) totalOcDocs++;
                }
            }
        });
    }

    const todosLosEntregables = Array.from(unicosPublishedMap.values()).sort((a, b) => {
        const timeA = new Date(a.version).getTime() || 0;
        const timeB = new Date(b.version).getTime() || 0;
        if (timeB !== timeA) return timeB - timeA;
        return (b.id || 0) - (a.id || 0);
    });

    todosLosEntregables.forEach(f => unicosPublishedNombres.push(f.archivo_nombre));

    const yList = yDeclText - 72;
    const resumenGob = (totalBepDocs > 0 || totalOcDocs > 0)
        ? ` (Incluye ${totalBepDocs} BEP y ${totalOcDocs} OC vigentes)`
        : "";
    currentPage.drawText(`RELACIÓN DE ENTREGABLES TÉCNICOS APROBADOS (03_PUBLISHED)${resumenGob}:`, { x: leftMargin, y: yList, size: 9.2, font: fonts.fontBold, color: colors.colorDark });

    const yTable = yList - 16;
    dibujarCabeceraTabla(currentPage, yTable, false);

    let yRowFile = yTable - 32;

    if (todosLosEntregables.length === 0) {
        currentPage.drawText("No se registran contenedores adicionales en esta fase.", {
            x: leftMargin + 28, y: yRowFile, size: 8.5, font: fonts.fontOblique, color: colors.colorSlate
        });
        yRowFile -= 15;
    } else {
        for (let idx = 0; idx < todosLosEntregables.length; idx++) {
            const f = todosLosEntregables[idx];
            const lineasArchivo = partirTextoEnLineas(f.archivo_nombre || "", 58);
            const altoFila = Math.max(15, lineasArchivo.length * 11 + 4);

            if (yRowFile - altoFila < 90) {
                currentPage = pdfDoc.addPage([pageWidth, pageHeight]);
                dibujarMembreteCorporativoPDF(currentPage, fonts, colors, layout);
                const yTopContinuacion = 660;
                dibujarCabeceraTabla(currentPage, yTopContinuacion, true);
                yRowFile = yTopContinuacion - 32;
            }

            currentPage.drawText(`${idx + 1}`, { x: leftMargin + 8, y: yRowFile, size: 8, font: fonts.fontBold, color: colors.colorCopper });
            lineasArchivo.forEach((ln, li) => {
                currentPage.drawText(ln, { x: leftMargin + 28, y: yRowFile - (li * 10.5), size: 8.1, font: fonts.fontRegular, color: colors.colorDark });
            });
            currentPage.drawText(`${f.version || 'V1.0'}`, { x: rightMargin - 100, y: yRowFile, size: 7.8, font: fonts.fontRegular, color: colors.colorSlate });
            yRowFile -= altoFila;
        }
    }

    const semillaHash = `${nombreActaISO}|${activeProjectCode}|${datosCliente.nombre}|${datosCliente.numDoc}|${fechaStr}|${unicosPublishedNombres.join(';')}`;
    const hashSHA256 = await calcularHashSHA256Local(semillaHash);

    // El QR apunta directamente al Certificado PDF de Bitácora Completa en Google Drive
    const contenidoQR = urlCertificadoBitacora
        ? urlCertificadoBitacora
        : `INNOVARQZ CDE ISO 19650 | ACTA: ${nombreActaISO} | PROY: ${activeProjectCode} | HASH: ${hashSHA256.substring(0, 32)}`;

    const qrSize = 95;
    const qrPosX = leftMargin;

    let ySignTop = 215;
    if (yRowFile < 185) {
        currentPage = pdfDoc.addPage([pageWidth, pageHeight]);
        dibujarMembreteCorporativoPDF(currentPage, fonts, colors, layout);
        currentPage.drawText(`CIERRE Y SUSCRIPCIÓN NOTARIAL DEL ACTA • ID: ${nombreActaISO}`, {
            x: leftMargin, y: 668, size: 10.5, font: fonts.fontBold, color: colors.colorCopper
        });
        ySignTop = 625;
    } else {
        ySignTop = Math.min(220, yRowFile - 20);
    }

    let embeddedQR = null;
    if (window.qrcode) {
        try {
            const qr = window.qrcode(0, 'M');
            qr.addData(contenidoQR);
            qr.make();
            const modCount = qr.getModuleCount();
            const quietModules = 3;
            const totalModules = modCount + (quietModules * 2);

            const qrCanvas = document.createElement("canvas");
            const qrCanvasSize = 500;
            qrCanvas.width = qrCanvasSize;
            qrCanvas.height = qrCanvasSize;
            const qctx = qrCanvas.getContext("2d");

            qctx.fillStyle = "#ffffff";
            qctx.fillRect(0, 0, qrCanvasSize, qrCanvasSize);

            qctx.fillStyle = "#0f172a";
            const modPx = qrCanvasSize / totalModules;
            for (let r = 0; r < modCount; r++) {
                for (let c = 0; c < modCount; c++) {
                    if (qr.isDark(r, c)) {
                        qctx.fillRect(
                            Math.round((c + quietModules) * modPx),
                            Math.round((r + quietModules) * modPx),
                            Math.ceil(modPx),
                            Math.ceil(modPx)
                        );
                    }
                }
            }

            const qrPngDataUrl = qrCanvas.toDataURL("image/png");
            const qrBytes = UtilitiesBase64ToUint8(qrPngDataUrl.split(',')[1]);
            embeddedQR = await pdfDoc.embedPng(qrBytes);
        } catch (eQR) {
            console.warn("Fallo en render QR canvas:", eQR);
        }
    }

    if (embeddedQR) {
        currentPage.drawImage(embeddedQR, {
            x: qrPosX, y: ySignTop - qrSize, width: qrSize, height: qrSize
        });
    }

    const infoTextX = qrPosX + qrSize + 14;
    currentPage.drawText("CERTIFICACIÓN INSTITUCIONAL", { x: infoTextX, y: ySignTop - 6, size: 8.5, font: fonts.fontBold, color: colors.colorCopper });
    currentPage.drawText("ARQ. JAMES RAMIRO ZUÑIGA CAIPE", { x: infoTextX, y: ySignTop - 20, size: 9, font: fonts.fontBold, color: colors.colorDark });
    currentPage.drawText("Director Técnico / Propietario", { x: infoTextX, y: ySignTop - 32, size: 8, font: fonts.fontRegular, color: colors.colorSlate });
    currentPage.drawText("INNOVARQZ SOLUCIONES INTEGRALES", { x: infoTextX, y: ySignTop - 44, size: 7.5, font: fonts.fontBold, color: colors.colorDark });
    currentPage.drawText("M.P CPNAA No: A137812026-1122783013", { x: infoTextX, y: ySignTop - 56, size: 7.5, font: fonts.fontRegular, color: colors.colorSlate });
    currentPage.drawText("Hash SHA-256 (Checksum):", { x: infoTextX, y: ySignTop - 70, size: 7, font: fonts.fontBold, color: colors.colorDark });
    currentPage.drawText(`${hashSHA256.substring(0, 28)}...`, { x: infoTextX, y: ySignTop - 81, size: 7, font: fonts.fontRegular, color: colors.colorCopper });
    currentPage.drawText("QR: Certificado de Bitácora Auditada CDE", { x: infoTextX, y: ySignTop - 93, size: 6.8, font: fonts.fontBold, color: colors.colorSlate });

    const colRightX = rightMargin - 210;

    if (datosCliente.signaturePng) {
        try {
            const signatureBytes = UtilitiesBase64ToUint8(datosCliente.signaturePng.split(',')[1]);
            const embeddedSignature = await pdfDoc.embedPng(signatureBytes);
            currentPage.drawImage(embeddedSignature, {
                x: colRightX, y: ySignTop - 50, width: 175, height: 50
            });
        } catch (eSig) {
            console.warn("Fallo incrustando rúbrica:", eSig);
        }
    }

    currentPage.drawText(datosCliente.nombre.toUpperCase(), { x: colRightX, y: ySignTop - 64, size: 9.5, font: fonts.fontBold, color: colors.colorDark });
    currentPage.drawText(`${datosCliente.tipoDoc} No. ${datosCliente.numDoc}`, { x: colRightX, y: ySignTop - 76, size: 8.5, font: fonts.fontRegular, color: colors.colorSlate });
    currentPage.drawText(datosCliente.cargo, { x: colRightX, y: ySignTop - 88, size: 8.5, font: fonts.fontBold, color: colors.colorDark });
    currentPage.drawText(`Verificación CDE: ${currentUser.email || ''}`, { x: colRightX, y: ySignTop - 100, size: 7.5, font: fonts.fontRegular, color: colors.colorSlate });

    estamparPieDePaginaCorporativo(pdfDoc, fonts, colors, layout);
    return await pdfDoc.saveAsBase64({ dataUri: false });
}

// ==============================================================================
// 3. COMPILACIÓN DE INFORME DE OBSERVACIONES Y CAPTURAS 3D (PAGINACIÓN v3.2)
// ==============================================================================
async function compilarInformePDFCapturas(asunto, detalle, capturasArray) {
    await asegurarLibreriaPDFLib();
    const { PDFDocument, rgb, StandardFonts } = window.PDFLib;
    const pdfDoc = await PDFDocument.create();

    const pageWidth = 612;
    const pageHeight = 792;
    const leftMargin = 50;
    const rightMargin = pageWidth - 50;
    const printableWidth = rightMargin - leftMargin;

    const fonts = {
        fontBold: await pdfDoc.embedFont(StandardFonts.HelveticaBold),
        fontRegular: await pdfDoc.embedFont(StandardFonts.Helvetica),
        fontOblique: await pdfDoc.embedFont(StandardFonts.HelveticaOblique)
    };
    const colors = {
        colorDark: rgb(15 / 255, 23 / 255, 42 / 255),
        colorCopper: rgb(217 / 255, 119 / 255, 6 / 255),
        colorSlate: rgb(100 / 255, 116 / 255, 139 / 255),
        colorBorder: rgb(203 / 255, 213 / 255, 225 / 255)
    };
    const layout = { leftMargin, rightMargin, printableWidth, pageWidth, pageHeight };

    let currentPage = pdfDoc.addPage([pageWidth, pageHeight]);
    dibujarMembreteCorporativoPDF(currentPage, fonts, colors, layout);

    currentPage.drawText("INFORME DE OBSERVACIONES Y EVIDENCIAS BIM 3D", { x: leftMargin, y: 668, size: 12.5, font: fonts.fontBold, color: colors.colorDark });
    currentPage.drawText(`ESTÁNDAR ISO 19650-2 • PROYECTO: ${activeProjectCode || 'PRY-GENERAL'}`, { x: leftMargin, y: 652, size: 8.5, font: fonts.fontBold, color: colors.colorCopper });

    const fechaStr = new Date().toLocaleString("es-CO", { timeZone: "America/Bogota" });
    currentPage.drawText(`Emitido por: ${sanitizarTextoPDF(currentUser.nombre_completo)} (${sanitizarTextoPDF(currentUser.cargo)})`, { x: leftMargin, y: 632, size: 8.5, font: fonts.fontRegular, color: colors.colorDark });
    currentPage.drawText(`Fecha: ${fechaStr}  |  Total evidencias: ${(capturasArray || []).length}`, { x: leftMargin, y: 618, size: 8.2, font: fonts.fontRegular, color: colors.colorSlate });

    currentPage.drawText("ASUNTO:", { x: leftMargin, y: 598, size: 9, font: fonts.fontBold, color: colors.colorCopper });
    const lineasAsunto = partirTextoEnLineas(asunto, 66);
    let yText = 598;
    lineasAsunto.forEach((ln, idx) => {
        currentPage.drawText(ln, { x: leftMargin + (idx === 0 ? 55 : 0), y: yText, size: 9, font: fonts.fontBold, color: colors.colorDark });
        yText -= 12;
    });

    yText -= 4;
    currentPage.drawText("DESCRIPCIÓN TÉCNICA:", { x: leftMargin, y: yText, size: 9, font: fonts.fontBold, color: colors.colorCopper });
    yText -= 14;
    const lineasDetalle = partirTextoEnLineas(detalle, 92);
    for (const ln of lineasDetalle) {
        if (yText < 100) {
            currentPage = pdfDoc.addPage([pageWidth, pageHeight]);
            dibujarMembreteCorporativoPDF(currentPage, fonts, colors, layout);
            yText = 668;
        }
        currentPage.drawText(ln, { x: leftMargin, y: yText, size: 8.5, font: fonts.fontRegular, color: colors.colorDark });
        yText -= 12;
    }

    // Incrustar todas las capturas con salto de página automático (2 columnas × 2 filas por hoja)
    const imgWidth = 246;
    const imgHeight = 148;
    const gapX = 20;
    const gapY = 26;
    let imgYTop = yText - 16;
    let colIdx = 0;

    for (let i = 0; i < (capturasArray || []).length; i++) {
        if (imgYTop - imgHeight - 20 < 82) {
            currentPage = pdfDoc.addPage([pageWidth, pageHeight]);
            dibujarMembreteCorporativoPDF(currentPage, fonts, colors, layout);
            currentPage.drawText(`CONTINUACIÓN EVIDENCIAS 3D (${activeProjectCode || 'PRY'}) • ${sanitizarTextoPDF(asunto).substring(0, 48)}`, {
                x: leftMargin, y: 668, size: 9, font: fonts.fontBold, color: colors.colorCopper
            });
            imgYTop = 648;
            colIdx = 0;
        }

        const posX = (colIdx === 0) ? leftMargin : (leftMargin + imgWidth + gapX);
        try {
            const imgBytes = UtilitiesBase64ToUint8(capturasArray[i].split(',')[1]);
            const embeddedImg = await pdfDoc.embedPng(imgBytes);
            currentPage.drawImage(embeddedImg, { x: posX, y: imgYTop - imgHeight, width: imgWidth, height: imgHeight });
            currentPage.drawRectangle({
                x: posX, y: imgYTop - imgHeight, width: imgWidth, height: imgHeight,
                borderColor: colors.colorBorder, borderWidth: 0.6
            });
            currentPage.drawText(`Evidencia 3D #${i + 1}`, { x: posX, y: imgYTop - imgHeight - 12, size: 8, font: fonts.fontBold, color: colors.colorDark });
        } catch (eImg) {
            currentPage.drawText(`[Error incrustando evidencia #${i + 1}]`, { x: posX, y: imgYTop - 20, size: 8, font: fonts.fontOblique, color: colors.colorSlate });
        }

        if (colIdx === 1) {
            colIdx = 0;
            imgYTop -= (imgHeight + gapY);
        } else {
            colIdx = 1;
        }
    }

    estamparPieDePaginaCorporativo(pdfDoc, fonts, colors, layout);
    return await pdfDoc.saveAsBase64({ dataUri: false });
}
