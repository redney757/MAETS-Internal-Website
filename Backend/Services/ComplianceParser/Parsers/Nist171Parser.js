export function parseNist171Document(pages = []) {
    const requirementRegex = /\b3\.\d+\.\d+\b/g;
    const requirements = [];
    const seenCodes = new Set();

    for (const page of pages) {
        const text = page.text || "";
        const matches = [...text.matchAll(requirementRegex)];

        for (const match of matches) {
            const code = match[0];
            if (seenCodes.has(code)) continue;

            seenCodes.add(code);
            requirements.push({ code, pageNumber: page.pageNumber });
        }
    }

    return {
        parser: "NIST_800_171",
        pageCount: pages.length,
        requirementCount: requirements.length,
        requirements,
        warnings: requirements.length === 0
            ? ["No NIST SP 800-171 requirements were detected in the document."]
            : []
    };
}
