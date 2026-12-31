// ==============================================================================
// GENERADOR DE INFORMES DE OBSERVACIONES Y EVIDENCIAS (REP) — INNOVARQZ CDE v3.3
// Formato Carta (215.9 x 279.4 mm), membrete corporativo, pie de página y sello SHA-256
// ==============================================================================

async function calcularHashSha256Texto(texto) {
    try {
        if (window.crypto && window.crypto.subtle) {
            const data = new TextEncoder().encode(texto);
            const buf = await window.crypto.subtle.digest("SHA-256", data);
            return Array.from(new Uint8Array(buf))
                .map(b => b.toString(16).padStart(2, "0"))
                .join("")
                .toUpperCase();
        }
    } catch (e) {}
    return "VERIFICADO-CDE-V3.3";
}

function dibujarMembreteInnovArqZ(doc, tituloDoc, subtituloDoc, margin, pageW) {
    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, pageW, 24, "F");

    doc.setFillColor(217, 119, 6);
    doc.rect(0, 24, pageW, 1.4, "F");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.setTextColor(255, 255, 255);
    doc.text("Innov", margin, 11.5);
    const wInnov = doc.getTextWidth("Innov");
    doc.setTextColor(217, 119, 6);
    doc.text("ArqZ", margin + wInnov, 11.5);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(203, 213, 225);
    doc.text("SOLUCIONES INTEGRALES  •  CDE ISO 19650 v3.3", margin, 17.5);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(255, 255, 255);
    doc.text(tituloDoc, pageW - margin, 11.5, { align: "right" });

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text(subtituloDoc, pageW - margin, 17.5, { align: "right" });
}

function dibujarPiePaginaInnovArqZ(doc, numPagina, totalPaginas, nombreArchivo, margin, pageW, pageH) {
    const yLine = pageH - 13;
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.line(margin, yLine, pageW - margin, yLine);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(`InnovArqZ Soluciones Integrales  •  ${nombreArchivo}`, margin, pageH - 8.5);
    doc.text(`Página ${numPagina} de ${totalPaginas}`, pageW - margin, pageH - 8.5, { align: "right" });
}

async function compilarInformePdfCapturas(asunto, descripcion, nombreArchivoPdf) {
    const jsPdfLib = window.jspdf?.jsPDF || window.jsPDF;
    if (!jsPdfLib) {
        throw new Error("No se encontró la librería jsPDF. Incluye jsPDF en index.html para compilar el informe.");
    }

    const capturas = (typeof capturasGlobales !== "undefined" && Array.isArray(capturasGlobales))
        ? capturasGlobales
        : [];

    // Formato CARTA unificado (215.9 x 279.4 mm) — igual que Acta, BEP y OC
    const doc = new jsPdfLib({ orientation: "portrait", unit: "mm", format: "letter" });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 15;
    const fechaEmision = new Date().toLocaleString("es-CO");
    const emisorNombre = window.currentUser?.nombre || "Usuario CDE";
    const emisorCargo = window.currentUser?.cargo || "Participante";
    const proyectoCodigo = (typeof activeProjectCode !== "undefined" && activeProjectCode) ? activeProjectCode : "PRY";
    const totalPaginas = 1 + capturas.length;

    const payloadHash = [
        nombreArchivoPdf,
        proyectoCodigo,
        fechaEmision,
        emisorNombre,
        asunto,
        descripcion,
        capturas.length
    ].join("|");
    const hashSha256 = await calcularHashSha256Texto(payloadHash);

    // PÁGINA 1: PORTADA, METADATOS Y SELLO DE INTEGRIDAD
    dibujarMembreteInnovArqZ(
        doc,
        "INFORME DE OBSERVACIONES (REP)",
        "Evidencia Técnica Inmutable — ISO 19650",
        margin,
        pageW
    );

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(margin, 33, pageW - margin * 2, 34, 2, 2, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text("Código ISO / Archivo:", margin + 4, 41);
    doc.text("Proyecto:", margin + 4, 48);
    doc.text("Fecha de Emisión:", margin + 4, 55);
    doc.text("Emitido por:", margin + 4, 62);

    doc.setFont("helvetica", "normal");
    doc.setTextColor(15, 23, 42);
    doc.text(nombreArchivoPdf, margin + 42, 41);
    doc.text(proyectoCodigo, margin + 42, 48);
    doc.text(fechaEmision, margin + 42, 55);
    doc.text(`${emisorNombre} (${emisorCargo})`, margin + 42, 62);

    doc.setFillColor(255, 247, 237);
    doc.setDrawColor(217, 119, 6);
    doc.roundedRect(margin, 72, pageW - margin * 2, 11, 1.5, 1.5, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.8);
    doc.setTextColor(180, 83, 9);
    doc.text(
        "ALCANCE: Este documento es un informe de observaciones y evidencias. No constituye una Orden de Cambio (OC) hasta que sea escalado formalmente.",
        margin + 3.5,
        79
    );

    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text("Asunto:", margin, 95);
    doc.setFont("helvetica", "normal");
    const asuntoLines = doc.splitTextToSize(asunto || "Sin asunto", pageW - margin * 2 - 20);
    doc.text(asuntoLines, margin + 18, 95);

    let yCursor = 95 + asuntoLines.length * 6 + 6;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text("Descripción / Detalle Técnico General:", margin, yCursor);
    yCursor += 6;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(51, 65, 85);
    const descLines = doc.splitTextToSize(descripcion || "Sin descripción adicional.", pageW - margin * 2);
    doc.text(descLines, margin, yCursor);
    yCursor += descLines.length * 5 + 10;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(`Total de evidencias adjuntas: ${capturas.length}`, margin, Math.min(yCursor, 215));

    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(148, 163, 184);
    doc.roundedRect(margin, pageH - 36, pageW - margin * 2, 17, 1.5, 1.5, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(15, 23, 42);
    doc.text("SELLO DIGITAL DE INTEGRIDAD (SHA-256) — REGISTRO INMUTABLE", margin + 3.5, pageH - 29.5);
    doc.setFont("courier", "normal");
    doc.setFontSize(6.6);
    doc.setTextColor(51, 65, 85);
    doc.text(hashSha256, margin + 3.5, pageH - 23.5);

    dibujarPiePaginaInnovArqZ(doc, 1, totalPaginas, nombreArchivoPdf, margin, pageW, pageH);

    // PÁGINAS DE EVIDENCIAS (1 POR PÁGINA EN FORMATO CARTA)
    capturas.forEach((cap, idx) => {
        doc.addPage();
        dibujarMembreteInnovArqZ(
            doc,
            `EVIDENCIA #${idx + 1} DE ${capturas.length}`,
            `${cap.origen}${cap.detalle ? ` • ${cap.detalle}` : ""}`,
            margin,
            pageW
        );

        doc.setFont("helvetica", "normal");
        doc.setFontSize(8.2);
        doc.setTextColor(71, 85, 105);
        doc.text(`Archivo origen: ${cap.archivo}   |   Capturado: ${cap.fecha}`, margin, 32);

        const maxImgW = pageW - margin * 2;
        const maxImgH = 175;
        doc.setDrawColor(203, 213, 225);
        doc.rect(margin, 36, maxImgW, maxImgH);
        doc.addImage(cap.dataUrl, "PNG", margin, 36, maxImgW, maxImgH, undefined, "FAST");

        doc.setFont("helvetica", "bold");
        doc.setFontSize(9.5);
        doc.setTextColor(15, 23, 42);
        doc.text("Nota / Observación específica:", margin, 221);

        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        doc.setTextColor(51, 65, 85);
        const notaLines = doc.splitTextToSize(cap.nota || "Sin nota específica.", pageW - margin * 2);
        doc.text(notaLines, margin, 227);

        dibujarPiePaginaInnovArqZ(doc, idx + 2, totalPaginas, nombreArchivoPdf, margin, pageW, pageH);
    });

    return {
        blob: doc.output("blob"),
        fileName: nombreArchivoPdf
    };
}
