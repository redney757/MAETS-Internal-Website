export function detectDocumentType(pages = []) {
    const fullText = pages
        .map(page => page.text || "")
        .join("\n")
        .toLowerCase();

    const detections = [];

    if (
        fullText.includes("cybersecurity maturity model certification") ||
        /\b[a-z]{2}\.l[123]-\d+\.\d+\.\d+\b/i.test(fullText)
    ) {
        detections.push({
            type: "CMMC",
            confidence: 0.95,
            reason: "Detected CMMC references or CMMC requirement codes in the text."
        });
    }

    if (
        fullText.includes("nist special publication 800-171a") ||
        fullText.includes("nist sp 800-171a")
    ) {
        detections.push({
            type: "NIST_800_171A",
            confidence: 0.92,
            reason: "Detected NIST SP 800-171A references in the text."
        });
    }

    if (
        fullText.includes("nist special publication 800-171") ||
        fullText.includes("nist sp 800-171")
    ) {
        detections.push({
            type: "NIST_800_171",
            confidence: 0.9,
            reason: "Detected NIST SP 800-171 references in the text."
        });
    }

    if (fullText.includes("iso/iec 27001") || fullText.includes("iso 27001")) {
        detections.push({
            type: "ISO_27001",
            confidence: 0.9,
            reason: "Detected ISO/IEC 27001 references in the text."
        });
    }

    if (
        fullText.includes("cis controls") ||
        fullText.includes("center for internet security")
    ) {
        detections.push({
            type: "CIS_CONTROLS",
            confidence: 0.9,
            reason: "Detected CIS Controls references in the text."
        });
    }

    if (detections.length === 0) {
        return {
            type: "GENERIC",
            confidence: 0.25,
            reason: "No supported compliance framework was identified."
        };
    }

    return detections.sort((left, right) => right.confidence - left.confidence)[0];
}
