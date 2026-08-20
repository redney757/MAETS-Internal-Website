import { detectDocumentType } from "./DetectDocumentType.js";
import { parseCmmcDocument } from "./Parsers/CmmcParser.js";
import { parseNist171Document } from "./Parsers/Nist171Parser.js";
import { parseGenericDocument } from "./Parsers/GenericParser.js";

export function analyzeComplianceDocument(pages = []) {
    const detection = detectDocumentType(pages);
    let result;

    switch (detection.type) {
        case "CMMC":
            result = parseCmmcDocument(pages);
            break;
        case "NIST_800_171":
        case "NIST_800_171A":
            result = parseNist171Document(pages);
            break;
        default:
            result = parseGenericDocument(pages);
            break;
    }

    return { detection, result };
}
