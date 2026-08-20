import express from "express";
import multer from "multer";
import { extractPdfText } from "../Services/ComplianceParser/ExtractPdfText.js";
import { analyzeComplianceDocument } from "../Services/ComplianceParser/AnalyzeComplianceDocument.js";
const router = express.Router();

const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 50 * 1024 * 1024,
        files: 1
    },
    fileFilter: (req, file, callback) => {
        const isPdf =
            file.mimetype === "application/pdf" ||
            file.originalname.toLowerCase().endsWith(".pdf");

        if (!isPdf) {
            return callback(new Error("Only PDF files are allowed."));
        }

        callback(null, true);
    }
});

router.post(
    "/parser/test",
    upload.single("document"),
    async (req, res, next) => {
        try {
            if (!req.file) {
                return res.status(400).json({
                    success: false,
                    message: "A PDF file is required."
                });
            }

            const extracted = await extractPdfText(req.file.buffer);
            const analyzed = analyzeComplianceDocument(extracted.pages);

            return res.json({
                success: true,
                data: {
                    fileName: req.file.originalname,
                    fileSizeBytes: req.file.size,
                    pageCount: extracted.pageCount,
                    detection: analyzed.detection,
                    analysis: analyzed.result,
                    pages: extracted.pages.map(page => ({
                        pageNumber: page.pageNumber,
                        text: page.text
                    }))
                }
            });
        } catch (error) {
            next(error);
        }
    }
);

export default router;