import express from "express";
import multer from "multer";
import {
  deployLinuxCertificate
} from "../Scripts/CertificateDeployment.js";

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),

  limits: {
    fileSize: 10 * 1024 * 1024,
    files: 3
  },

  fileFilter: (request, file, callback) => {
    const allowedExtensions = [
      ".crt",
      ".cer",
      ".pem",
      ".key",
      ".bundle"
    ];

    const filename = String(
      file.originalname || ""
    ).toLowerCase();

    const isAllowed = allowedExtensions.some(extension =>
      filename.endsWith(extension)
    );

    if (!isAllowed) {
      callback(
        new Error(
          `Unsupported certificate file: ${file.originalname}`
        )
      );

      return;
    }

    callback(null, true);
  }
});

const certificateUpload = upload.fields([
  {
    name: "certificate",
    maxCount: 1
  },
  {
    name: "bundle",
    maxCount: 1
  },
  {
    name: "privateKey",
    maxCount: 1
  }
]);

router.post(
  "/deploy/linux",
  certificateUpload,
  async (request, response) => {
    try {
      let fileMappings;

      try {
        fileMappings = JSON.parse(
          request.body.fileMappings || "[]"
        );
      } catch {
        return response.status(400).json({
          success: false,
          message:
            "The destination file mappings are not valid JSON."
        });
      }

      const certificate =
        request.files?.certificate?.[0] || null;

      const bundle =
        request.files?.bundle?.[0] || null;

      const privateKey =
        request.files?.privateKey?.[0] || null;

      const result = await deployLinuxCertificate({
        certificateName:
          request.body.certificateName,

        hostname:
          request.body.hostname,

        port:
          Number(request.body.port || 22),

        username:
          request.body.username,

        password:
          request.body.password,

        serviceType:
          request.body.serviceType,

        serviceAction:
          request.body.serviceAction,

        fileMappings,

        certificateBuffer:
          certificate?.buffer || null,

        bundleBuffer:
          bundle?.buffer || null,

        privateKeyBuffer:
          privateKey?.buffer || null
      });

      return response.json(result);
    } catch (error) {
      console.error(
        "Linux certificate deployment failed:",
        error
      );

      return response.status(500).json({
        success: false,
        message:
          error.message ||
          "Linux certificate deployment failed.",
        output: error.output || ""
      });
    }
  }
);

router.use((error, request, response, next) => {
  if (error instanceof multer.MulterError) {
    return response.status(400).json({
      success: false,
      message: `Certificate upload error: ${error.message}`
    });
  }

  if (error) {
    return response.status(400).json({
      success: false,
      message: error.message || "Certificate upload failed."
    });
  }

  return next();
});

export default router;