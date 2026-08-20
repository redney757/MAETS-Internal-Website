import crypto from "crypto";
import { Client } from "ssh2";

const SERVICE_CONFIGURATIONS = {
  nginx: {
    serviceName: "nginx",
    validationCommand: "nginx -t"
  },

  apache: {
    serviceName: "httpd",
    validationCommand: "apachectl configtest"
  }
};

const ALLOWED_SERVICE_ACTIONS = new Set([
  "reload",
  "restart"
]);

const ALLOWED_CONTENT_TYPES = new Set([
  "certificate",
  "bundle",
  "fullchain",
  "privateKey",
  "existingPrivateKey",
  "existing"
]);

function validateHostname(hostname) {
  return /^[a-zA-Z0-9.-]+$/.test(
    String(hostname || "")
  );
}

function validateLinuxPath(filePath) {
  const value = String(filePath || "");

  if (!value.startsWith("/")) {
    return false;
  }

  if (value.includes("..")) {
    return false;
  }

  return /^\/[a-zA-Z0-9._/@+-]+$/.test(value);
}

function shellQuote(value) {
  return `'${String(value).replace(/'/g, `'\\''`)}'`;
}

function createTemporaryPath(extension) {
  const randomValue = crypto
    .randomBytes(16)
    .toString("hex");

  return `/tmp/maets-cert-${randomValue}.${extension}`;
}

function getParentDirectory(filePath) {
  const finalSlash = filePath.lastIndexOf("/");

  if (finalSlash <= 0) {
    return "/";
  }

  return filePath.substring(0, finalSlash);
}

function normalizeFileMappings(fileMappings) {
  if (
    !Array.isArray(fileMappings) ||
    fileMappings.length === 0
  ) {
    throw new Error(
      "At least one destination file mapping is required."
    );
  }

  const destinationPaths = new Set();

  return fileMappings.map((mapping, index) => {
    const destinationPath = String(
      mapping?.destinationPath || ""
    ).trim();

    const contentType = String(
      mapping?.contentType || ""
    ).trim();

    if (!validateLinuxPath(destinationPath)) {
      throw new Error(
        `Mapping ${index + 1} contains an invalid destination path.`
      );
    }

    if (!ALLOWED_CONTENT_TYPES.has(contentType)) {
      throw new Error(
        `Mapping ${index + 1} contains an unsupported content type.`
      );
    }

    if (destinationPaths.has(destinationPath)) {
      throw new Error(
        `The destination path ${destinationPath} is used more than once.`
      );
    }

    destinationPaths.add(destinationPath);

    return {
      destinationPath,
      contentType
    };
  });
}

function getRequiredUploads(fileMappings) {
  const requiredUploads = new Set();

  for (const mapping of fileMappings) {
    switch (mapping.contentType) {
      case "certificate":
        requiredUploads.add("certificate");
        break;

      case "bundle":
        requiredUploads.add("bundle");
        break;

      case "fullchain":
        requiredUploads.add("certificate");
        requiredUploads.add("bundle");
        break;

      case "privateKey":
        requiredUploads.add("privateKey");
        break;

      case "existingPrivateKey":
      case "existing":
        break;

      default:
        throw new Error(
          `Unsupported content type: ${mapping.contentType}`
        );
    }
  }

  return requiredUploads;
}

function getServiceConfiguration(serviceType) {
  const configuration =
    SERVICE_CONFIGURATIONS[serviceType];

  if (!configuration) {
    throw new Error(
      `Unsupported Linux service type: ${serviceType}`
    );
  }

  return configuration;
}

function connectSsh({
  hostname,
  port,
  username,
  password
}) {
  return new Promise((resolve, reject) => {
    const connection = new Client();

    connection
      .once("ready", () => {
        resolve(connection);
      })
      .once("error", error => {
        reject(error);
      })
      .connect({
        host: hostname,
        port,
        username,
        password,
        readyTimeout: 15000,
        keepaliveInterval: 5000
      });
  });
}

function uploadBuffer(
  connection,
  buffer,
  remotePath
) {
  return new Promise((resolve, reject) => {
    connection.sftp((sftpError, sftp) => {
      if (sftpError) {
        reject(sftpError);
        return;
      }

      const writeStream = sftp.createWriteStream(
        remotePath,
        {
          flags: "w"
        }
      );

      writeStream.once("close", resolve);
      writeStream.once("error", reject);

      writeStream.end(buffer);
    });
  });
}

function executeRemoteCommand(
  connection,
  command
) {
  return new Promise((resolve, reject) => {
    connection.exec(command, (error, stream) => {
      if (error) {
        reject(error);
        return;
      }

      let stdout = "";
      let stderr = "";

      stream.on("data", data => {
        stdout += data.toString();
      });

      stream.stderr.on("data", data => {
        stderr += data.toString();
      });

      stream.once("close", exitCode => {
        const output = [
          stdout.trim(),
          stderr.trim()
        ]
          .filter(Boolean)
          .join("\n")
          .trim();

        if (exitCode !== 0) {
          const commandError = new Error(
            output ||
            `Remote command exited with code ${exitCode}.`
          );

          commandError.output = output;
          commandError.exitCode = exitCode;

          reject(commandError);
          return;
        }

        resolve({
          exitCode,
          stdout: stdout.trim(),
          stderr: stderr.trim(),
          output
        });
      });
    });
  });
}

function buildBackupCommands(fileMappings) {
  return fileMappings
    .map((mapping, index) => {
      const destination =
        shellQuote(mapping.destinationPath);

      return `
MAPPING_EXISTED_${index}=0

if [ -e ${destination} ]; then
    MAPPING_EXISTED_${index}=1

    cp -a \
        ${destination} \
        "$BACKUP_DIRECTORY/mapping-${index}"
fi
`;
    })
    .join("\n");
}

function buildRollbackCommands(fileMappings) {
  return fileMappings
    .map((mapping, index) => {
      if (
        mapping.contentType === "existing" ||
        mapping.contentType === "existingPrivateKey"
      ) {
        return "";
      }

      const destination =
        shellQuote(mapping.destinationPath);

      return `
if [ "\${MAPPING_EXISTED_${index}}" = "1" ]; then
    if [ -f "$BACKUP_DIRECTORY/mapping-${index}" ]; then
        cat \
            "$BACKUP_DIRECTORY/mapping-${index}" \
            > ${destination}
    else
        rm -f ${destination}

        cp -a \
            "$BACKUP_DIRECTORY/mapping-${index}" \
            ${destination}
    fi
else
    rm -f ${destination}
fi
`;
    })
    .join("\n");
}

function buildMappingCommands({
  fileMappings,
  certificateTemporaryPath,
  bundleTemporaryPath,
  privateKeyTemporaryPath
}) {
  return fileMappings
    .map((mapping, index) => {
      const destination =
        shellQuote(mapping.destinationPath);

      const parentDirectory =
        shellQuote(
          getParentDirectory(mapping.destinationPath)
        );

      switch (mapping.contentType) {
        case "certificate":
          return `
echo "Deploying certificate to ${mapping.destinationPath}..."

if [ ! -d ${parentDirectory} ]; then
    echo "Destination directory does not exist: ${getParentDirectory(
      mapping.destinationPath
    )}"
    exit 1
fi

cat \
    ${shellQuote(certificateTemporaryPath)} \
    > ${destination}
`;

        case "bundle":
          return `
echo "Deploying certificate bundle to ${mapping.destinationPath}..."

if [ ! -d ${parentDirectory} ]; then
    echo "Destination directory does not exist: ${getParentDirectory(
      mapping.destinationPath
    )}"
    exit 1
fi

cat \
    ${shellQuote(bundleTemporaryPath)} \
    > ${destination}
`;

        case "fullchain":
          return `
echo "Building full chain at ${mapping.destinationPath}..."

if [ ! -d ${parentDirectory} ]; then
    echo "Destination directory does not exist: ${getParentDirectory(
      mapping.destinationPath
    )}"
    exit 1
fi

{
    cat ${shellQuote(certificateTemporaryPath)}

    printf '\\n'

    cat ${shellQuote(bundleTemporaryPath)}
} > ${destination}
`;

        case "privateKey":
          return `
echo "Deploying uploaded private key to ${mapping.destinationPath}..."

if [ ! -d ${parentDirectory} ]; then
    echo "Destination directory does not exist: ${getParentDirectory(
      mapping.destinationPath
    )}"
    exit 1
fi

cat \
    ${shellQuote(privateKeyTemporaryPath)} \
    > ${destination}
`;

        case "existingPrivateKey":
          return `
echo "Keeping existing private key at ${mapping.destinationPath}..."

if [ ! -f ${destination} ]; then
    echo "Existing private key was not found: ${mapping.destinationPath}"
    exit 1
fi
`;

        case "existing":
          return `
echo "Keeping existing file at ${mapping.destinationPath}..."

if [ ! -e ${destination} ]; then
    echo "Required existing file was not found: ${mapping.destinationPath}"
    exit 1
fi
`;

        default:
          throw new Error(
            `Unsupported mapping type at mapping ${index + 1}.`
          );
      }
    })
    .join("\n");
}

function buildExistingKeyValidationCommands({
  fileMappings,
  certificateTemporaryPath
}) {
  const existingPrivateKeys = fileMappings.filter(
    mapping =>
      mapping.contentType === "existingPrivateKey"
  );

  if (
    existingPrivateKeys.length === 0 ||
    !certificateTemporaryPath
  ) {
    return "";
  }

  return existingPrivateKeys
    .map(mapping => {
      const existingKeyPath =
        shellQuote(mapping.destinationPath);

      return `
echo "Checking uploaded certificate against existing private key: ${mapping.destinationPath}..."

EXISTING_KEY_PUBLIC_HASH="$(
    openssl pkey \
        -in ${existingKeyPath} \
        -pubout \
        -outform DER |
    sha256sum |
    awk '{print $1}'
)"

if [ "$CERTIFICATE_PUBLIC_HASH" != "$EXISTING_KEY_PUBLIC_HASH" ]; then
    echo "The uploaded certificate does not match the existing private key at ${mapping.destinationPath}."
    exit 1
fi
`;
    })
    .join("\n");
}

function buildDeploymentScript({
  fileMappings,
  certificateTemporaryPath,
  bundleTemporaryPath,
  privateKeyTemporaryPath,
  deploymentScriptPath,
  serviceName,
  validationCommand,
  serviceAction
}) {
  const backupCommands =
    buildBackupCommands(fileMappings);

  const rollbackCommands =
    buildRollbackCommands(fileMappings);

  const mappingCommands =
    buildMappingCommands({
      fileMappings,
      certificateTemporaryPath,
      bundleTemporaryPath,
      privateKeyTemporaryPath
    });

  const existingKeyValidationCommands =
    buildExistingKeyValidationCommands({
      fileMappings,
      certificateTemporaryPath
    });

  const hasCertificate =
    Boolean(certificateTemporaryPath);

  const hasBundle =
    Boolean(bundleTemporaryPath);

  const hasUploadedPrivateKey =
    Boolean(privateKeyTemporaryPath);

  return `#!/usr/bin/env bash

set -Eeuo pipefail

TIMESTAMP="$(date +%Y%m%d-%H%M%S)"
BACKUP_DIRECTORY="/tmp/maets-certificate-backup-$TIMESTAMP-$$"

cleanup() {
    rm -f ${shellQuote(
      certificateTemporaryPath || "/tmp/maets-no-certificate"
    )}

    rm -f ${shellQuote(
      bundleTemporaryPath || "/tmp/maets-no-bundle"
    )}

    rm -f ${shellQuote(
      privateKeyTemporaryPath || "/tmp/maets-no-key"
    )}

    rm -f ${shellQuote(deploymentScriptPath)}
}

rollback() {
    local exit_code=$?

    trap - ERR

    echo "Deployment failed. Restoring changed files..."

    ${rollbackCommands}

    echo "Attempting to restore service operation..."

    ${validationCommand} || true

    systemctl ${shellQuote(serviceAction)} ${shellQuote(
      serviceName
    )} || true

    cleanup

    exit "$exit_code"
}

trap cleanup EXIT
trap rollback ERR

mkdir "$BACKUP_DIRECTORY"

${hasCertificate
  ? `
echo "Validating uploaded certificate..."

openssl x509 \
    -in ${shellQuote(certificateTemporaryPath)} \
    -noout \
    -checkend 0

CERTIFICATE_PUBLIC_HASH="$(
    openssl x509 \
        -in ${shellQuote(certificateTemporaryPath)} \
        -pubkey \
        -noout |
    openssl pkey \
        -pubin \
        -outform DER |
    sha256sum |
    awk '{print $1}'
)"
`
  : ""}

${hasBundle
  ? `
echo "Validating uploaded certificate bundle..."

openssl crl2pkcs7 \
    -nocrl \
    -certfile ${shellQuote(bundleTemporaryPath)} |
openssl pkcs7 \
    -print_certs \
    -noout \
    > /dev/null
`
  : ""}

${hasCertificate && hasUploadedPrivateKey
  ? `
echo "Checking uploaded certificate against uploaded private key..."

UPLOADED_KEY_PUBLIC_HASH="$(
    openssl pkey \
        -in ${shellQuote(privateKeyTemporaryPath)} \
        -pubout \
        -outform DER |
    sha256sum |
    awk '{print $1}'
)"

if [ "$CERTIFICATE_PUBLIC_HASH" != "$UPLOADED_KEY_PUBLIC_HASH" ]; then
    echo "The uploaded certificate does not match the uploaded private key."
    exit 1
fi
`
  : ""}

${existingKeyValidationCommands}

echo "Backing up destination files..."

${backupCommands}

echo "Writing destination files..."

${mappingCommands}

echo "Validating server configuration..."

${validationCommand}

echo "Running systemctl ${serviceAction} ${serviceName}..."

systemctl ${shellQuote(serviceAction)} ${shellQuote(serviceName)}

echo "Checking service status..."

systemctl is-active --quiet ${shellQuote(serviceName)}

trap - ERR

${hasCertificate
  ? `
echo "Installed certificate information..."

openssl x509 \
    -in ${shellQuote(certificateTemporaryPath)} \
    -noout \
    -subject \
    -issuer \
    -serial \
    -fingerprint \
    -sha256 \
    -dates
`
  : ""}

echo "Certificate deployment completed successfully."

rm -rf "$BACKUP_DIRECTORY"
`;
}

async function cleanTemporaryFiles(
  connection,
  temporaryPaths
) {
  const paths = Object.values(temporaryPaths)
    .filter(Boolean)
    .map(shellQuote)
    .join(" ");

  if (!paths) {
    return;
  }

  try {
    await executeRemoteCommand(
      connection,
      `rm -f ${paths}`
    );
  } catch {
    // Keep the original deployment error.
  }
}

export async function deployLinuxCertificate(options) {
  const {
    certificateName,
    hostname,
    port,
    username,
    password,
    serviceType,
    serviceAction,
    fileMappings,
    certificateBuffer,
    bundleBuffer,
    privateKeyBuffer
  } = options;

  if (!certificateName?.trim()) {
    throw new Error(
      "Certificate name is required."
    );
  }

  if (!validateHostname(hostname)) {
    throw new Error(
      "The hostname or IP address is invalid."
    );
  }

  if (
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535
  ) {
    throw new Error(
      "The SSH port is invalid."
    );
  }

  if (!username?.trim()) {
    throw new Error(
      "The SSH username is required."
    );
  }

  if (!password) {
    throw new Error(
      "The SSH password is required."
    );
  }

  if (!ALLOWED_SERVICE_ACTIONS.has(serviceAction)) {
    throw new Error(
      "The selected service action is invalid."
    );
  }

  const normalizedMappings =
    normalizeFileMappings(fileMappings);

  const requiredUploads =
    getRequiredUploads(normalizedMappings);

  if (
    requiredUploads.has("certificate") &&
    !Buffer.isBuffer(certificateBuffer)
  ) {
    throw new Error(
      "A certificate upload is required by the selected mappings."
    );
  }

  if (
    requiredUploads.has("bundle") &&
    !Buffer.isBuffer(bundleBuffer)
  ) {
    throw new Error(
      "A certificate bundle is required by the selected mappings."
    );
  }

  if (
    requiredUploads.has("privateKey") &&
    !Buffer.isBuffer(privateKeyBuffer)
  ) {
    throw new Error(
      "A private-key upload is required by the selected mappings."
    );
  }

  const usesExistingPrivateKey =
    normalizedMappings.some(
      mapping =>
        mapping.contentType === "existingPrivateKey"
    );

  if (
    usesExistingPrivateKey &&
    !Buffer.isBuffer(certificateBuffer)
  ) {
    throw new Error(
      "A certificate upload is required to validate an existing private key."
    );
  }

  const {
    serviceName,
    validationCommand
  } = getServiceConfiguration(serviceType);

  const temporaryPaths = {
    certificate: Buffer.isBuffer(certificateBuffer)
      ? createTemporaryPath("crt")
      : null,

    bundle: Buffer.isBuffer(bundleBuffer)
      ? createTemporaryPath("bundle")
      : null,

    privateKey: Buffer.isBuffer(privateKeyBuffer)
      ? createTemporaryPath("key")
      : null,

    script: createTemporaryPath("sh")
  };

  let connection;

  try {
    connection = await connectSsh({
      hostname,
      port,
      username,
      password
    });

    if (temporaryPaths.certificate) {
      await uploadBuffer(
        connection,
        certificateBuffer,
        temporaryPaths.certificate
      );
    }

    if (temporaryPaths.bundle) {
      await uploadBuffer(
        connection,
        bundleBuffer,
        temporaryPaths.bundle
      );
    }

    if (temporaryPaths.privateKey) {
      await uploadBuffer(
        connection,
        privateKeyBuffer,
        temporaryPaths.privateKey
      );
    }

    const deploymentScript =
      buildDeploymentScript({
        fileMappings: normalizedMappings,

        certificateTemporaryPath:
          temporaryPaths.certificate,

        bundleTemporaryPath:
          temporaryPaths.bundle,

        privateKeyTemporaryPath:
          temporaryPaths.privateKey,

        deploymentScriptPath:
          temporaryPaths.script,

        serviceName,
        validationCommand,
        serviceAction
      });

    await uploadBuffer(
      connection,
      Buffer.from(deploymentScript, "utf8"),
      temporaryPaths.script
    );

    const result = await executeRemoteCommand(
      connection,
      `bash ${shellQuote(temporaryPaths.script)}`
    );

    const expirationMatch = result.output.match(
      /^notAfter=(.+)$/m
    );

    return {
      success: true,

      message:
        `${certificateName} was deployed successfully.`,

      output: result.output,

      details: {
        hostname,
        serviceType,
        serviceName,
        serviceAction,
        expires:
          expirationMatch?.[1] || null,

        mappings: normalizedMappings
      }
    };
  } catch (error) {
    if (connection) {
      await cleanTemporaryFiles(
        connection,
        temporaryPaths
      );
    }

    throw error;
  } finally {
    connection?.end();
  }
}