export async function extractPdfText(pdfBuffer) {
    if (!Buffer.isBuffer(pdfBuffer) || pdfBuffer.length === 0) {
        throw new Error("A valid PDF buffer is required.");
    }

    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");

    const loadingTask = pdfjs.getDocument({
        data: new Uint8Array(pdfBuffer),
        disableWorker: true
    });

    const pdf = await loadingTask.promise;
    const pages = [];

    try {
        for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
            const page = await pdf.getPage(pageNumber);
            const textContent = await page.getTextContent();

            const items = textContent.items
                .filter(item => typeof item.str === "string")
                .map(item => ({
                    text: item.str,
                    x: item.transform?.[4] ?? null,
                    y: item.transform?.[5] ?? null,
                    width: item.width ?? null,
                    height: item.height ?? null,
                    fontName: item.fontName ?? null,
                    hasEndOfLine: Boolean(item.hasEOL)
                }));

            const text = items
                .map(item => item.text)
                .join(" ")
                .replace(/\s+/g, " ")
                .trim();

            pages.push({ pageNumber, text, items });
            page.cleanup();
        }

        return { pageCount: pdf.numPages, pages };
    } finally {
        await pdf.destroy();
    }
}
