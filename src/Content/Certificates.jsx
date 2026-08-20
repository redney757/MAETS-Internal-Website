import { useState } from "react";
import api from "../API/api";
import "../Design/Certificates.css";

const EMPTY_MAPPING = {
  destinationPath: "",
  contentType: "certificate"
};

function Certificates() {
  const [form, setForm] = useState({
    certificateName: "",
    hostname: "",
    port: "22",
    username: "",
    password: "",
    serviceType: "nginx",
    serviceAction: "reload"
  });

  const [files, setFiles] = useState({
    certificate: null,
    bundle: null,
    privateKey: null
  });

  const [fileMappings, setFileMappings] = useState([
    {
      destinationPath: "/etc/maets-certs/maets.crt",
      contentType: "certificate"
    }
  ]);

  const [isDeploying, setIsDeploying] = useState(false);
  const [result, setResult] = useState(null);

  function handleInputChange(event) {
    const { name, value } = event.target;

    setForm(current => ({
      ...current,
      [name]: value
    }));
  }

  function handleFileChange(event) {
    const { name, files: selectedFiles } = event.target;

    setFiles(current => ({
      ...current,
      [name]: selectedFiles?.[0] || null
    }));
  }

  function handleMappingChange(index, field, value) {
    setFileMappings(current =>
      current.map((mapping, mappingIndex) => {
        if (mappingIndex !== index) {
          return mapping;
        }

        return {
          ...mapping,
          [field]: value
        };
      })
    );
  }

  function addFileMapping() {
    setFileMappings(current => [
      ...current,
      { ...EMPTY_MAPPING }
    ]);
  }

  function removeFileMapping(index) {
    setFileMappings(current =>
      current.filter((_, mappingIndex) => mappingIndex !== index)
    );
  }

  function getRequiredUploads() {
    const required = new Set();

    for (const mapping of fileMappings) {
      switch (mapping.contentType) {
        case "certificate":
          required.add("certificate");
          break;

        case "bundle":
          required.add("bundle");
          break;

        case "fullchain":
          required.add("certificate");
          required.add("bundle");
          break;

        case "privateKey":
          required.add("privateKey");
          break;

        case "existingPrivateKey":
        case "existing":
          break;

        default:
          break;
      }
    }

    return required;
  }

  function validateForm() {
    if (fileMappings.length === 0) {
      return "Add at least one file mapping.";
    }

    for (let index = 0; index < fileMappings.length; index += 1) {
      const mapping = fileMappings[index];

      if (!mapping.destinationPath.trim()) {
        return `Mapping ${index + 1} requires a destination path.`;
      }

      if (!mapping.destinationPath.startsWith("/")) {
        return `Mapping ${index + 1} must use an absolute Linux path.`;
      }
    }

    const requiredUploads = getRequiredUploads();

    if (
      requiredUploads.has("certificate") &&
      !files.certificate
    ) {
      return "The current mappings require a certificate upload.";
    }

    if (
      requiredUploads.has("bundle") &&
      !files.bundle
    ) {
      return "The current mappings require a bundle upload.";
    }

    if (
      requiredUploads.has("privateKey") &&
      !files.privateKey
    ) {
      return "The current mappings require a private-key upload.";
    }

    return null;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setResult(null);

    const validationError = validateForm();

    if (validationError) {
      setResult({
        success: false,
        message: validationError
      });

      return;
    }

    const formData = new FormData();

    Object.entries(form).forEach(([key, value]) => {
      formData.append(key, value);
    });

    formData.append(
      "fileMappings",
      JSON.stringify(fileMappings)
    );

    if (files.certificate) {
      formData.append("certificate", files.certificate);
    }

    if (files.bundle) {
      formData.append("bundle", files.bundle);
    }

    if (files.privateKey) {
      formData.append("privateKey", files.privateKey);
    }

    try {
      setIsDeploying(true);

      const response = await api.post(
        "/api/certificates/deploy/linux",
        formData
      );

      setResult(response.data);
    } catch (error) {
      setResult({
        success: false,
        message:
          error.response?.data?.message ||
          error.message ||
          "Certificate deployment failed.",
        output: error.response?.data?.output || ""
      });
    } finally {
      setIsDeploying(false);
    }
  }

  return (
    <div className="content certificates-page">
      <div className="certificates-header">
        <div>
          <h1>Certificates</h1>

          <p>
            Deploy certificate files to a Linux server using custom
            destination mappings.
          </p>
        </div>
      </div>

      <form
        className="certificate-deployment-form"
        onSubmit={handleSubmit}
      >
        <section className="certificate-section">
          <h2>Deployment</h2>

          <div className="certificate-form-grid">
            <div className="certificate-field">
              <label htmlFor="certificateName">
                Certificate name
              </label>

              <input
                id="certificateName"
                name="certificateName"
                type="text"
                value={form.certificateName}
                onChange={handleInputChange}
                placeholder="MAETS Wildcard Certificate"
                required
              />
            </div>

            <div className="certificate-field">
              <label htmlFor="serviceType">
                Web server
              </label>

              <select
                id="serviceType"
                name="serviceType"
                value={form.serviceType}
                onChange={handleInputChange}
              >
                <option value="nginx">Nginx</option>
                <option value="apache">
                  Apache / httpd
                </option>
              </select>
            </div>

            <div className="certificate-field">
              <label htmlFor="serviceAction">
                Service action
              </label>

              <select
                id="serviceAction"
                name="serviceAction"
                value={form.serviceAction}
                onChange={handleInputChange}
              >
                <option value="reload">Reload</option>
                <option value="restart">Restart</option>
              </select>
            </div>
          </div>
        </section>

        <section className="certificate-section">
          <h2>Linux server</h2>

          <div className="certificate-form-grid">
            <div className="certificate-field">
              <label htmlFor="hostname">
                Hostname or IP address
              </label>

              <input
                id="hostname"
                name="hostname"
                type="text"
                value={form.hostname}
                onChange={handleInputChange}
                placeholder="web01.maets.net"
                required
              />
            </div>

            <div className="certificate-field">
              <label htmlFor="port">
                SSH port
              </label>

              <input
                id="port"
                name="port"
                type="number"
                min="1"
                max="65535"
                value={form.port}
                onChange={handleInputChange}
                required
              />
            </div>

            <div className="certificate-field">
              <label htmlFor="username">
                SSH username
              </label>

              <input
                id="username"
                name="username"
                type="text"
                value={form.username}
                onChange={handleInputChange}
                autoComplete="username"
                required
              />
            </div>

            <div className="certificate-field">
              <label htmlFor="password">
                SSH password
              </label>

              <input
                id="password"
                name="password"
                type="password"
                value={form.password}
                onChange={handleInputChange}
                autoComplete="current-password"
                required
              />
            </div>
          </div>
        </section>

        <section className="certificate-section">
          <h2>Upload files</h2>

          <p className="section-description">
            Only upload the files required by the mappings below.
          </p>

          <div className="certificate-form-grid">
            <div className="certificate-field">
              <label htmlFor="certificate">
                Certificate
              </label>

              <input
                id="certificate"
                name="certificate"
                type="file"
                accept=".crt,.cer,.pem"
                onChange={handleFileChange}
              />

              <span>
                Server or leaf certificate
              </span>
            </div>

            <div className="certificate-field">
              <label htmlFor="bundle">
                Certificate bundle
              </label>

              <input
                id="bundle"
                name="bundle"
                type="file"
                accept=".crt,.cer,.pem,.bundle"
                onChange={handleFileChange}
              />

              <span>
                Intermediate certificate bundle
              </span>
            </div>

            <div className="certificate-field">
              <label htmlFor="privateKey">
                Private key
              </label>

              <input
                id="privateKey"
                name="privateKey"
                type="file"
                accept=".key,.pem"
                onChange={handleFileChange}
              />

              <span>
                Optional when the existing server key is retained
              </span>
            </div>
          </div>
        </section>

        <section className="certificate-section">
          <div className="section-heading-row">
            <div>
              <h2>Destination file mappings</h2>

              <p className="section-description">
                Existing files are overwritten without changing their
                ownership or permissions.
              </p>
            </div>

            <button
              type="button"
              className="secondary-button"
              onClick={addFileMapping}
            >
              Add mapping
            </button>
          </div>

          <div className="file-mappings">
            {fileMappings.map((mapping, index) => (
              <div
                className="file-mapping-row"
                key={`mapping-${index}`}
              >
                <div className="mapping-number">
                  {index + 1}
                </div>

                <div className="certificate-field mapping-type">
                  <label htmlFor={`contentType-${index}`}>
                    File contents
                  </label>

                  <select
                    id={`contentType-${index}`}
                    value={mapping.contentType}
                    onChange={event =>
                      handleMappingChange(
                        index,
                        "contentType",
                        event.target.value
                      )
                    }
                  >
                    <option value="certificate">
                      Certificate only
                    </option>

                    <option value="bundle">
                      Bundle only
                    </option>

                    <option value="fullchain">
                      Full chain: certificate + bundle
                    </option>

                    <option value="privateKey">
                      Uploaded private key
                    </option>

                    <option value="existingPrivateKey">
                      Existing private key
                    </option>

                    <option value="existing">
                      Existing file
                    </option>
                  </select>
                </div>

                <div className="certificate-field mapping-path">
                  <label htmlFor={`destinationPath-${index}`}>
                    Destination path
                  </label>

                  <input
                    id={`destinationPath-${index}`}
                    type="text"
                    value={mapping.destinationPath}
                    onChange={event =>
                      handleMappingChange(
                        index,
                        "destinationPath",
                        event.target.value
                      )
                    }
                    placeholder="/etc/nginx/ssl/fullchain.crt"
                    required
                  />
                </div>

                <button
                  type="button"
                  className="remove-mapping-button"
                  onClick={() => removeFileMapping(index)}
                  disabled={fileMappings.length === 1}
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        </section>

        <div className="certificate-actions">
          <button
            type="submit"
            disabled={isDeploying}
          >
            {isDeploying
              ? "Deploying..."
              : "Deploy Certificate"}
          </button>
        </div>
      </form>

      {result && (
        <section
          className={
            result.success
              ? "deployment-result success"
              : "deployment-result failure"
          }
        >
          <h2>
            {result.success
              ? "Deployment successful"
              : "Deployment failed"}
          </h2>

          <p>{result.message}</p>

          {result.details && (
            <dl className="deployment-details">
              <div>
                <dt>Server</dt>
                <dd>{result.details.hostname}</dd>
              </div>

              <div>
                <dt>Service</dt>
                <dd>{result.details.serviceName}</dd>
              </div>

              <div>
                <dt>Action</dt>
                <dd>{result.details.serviceAction}</dd>
              </div>

              <div>
                <dt>Expiration</dt>
                <dd>{result.details.expires || "Unknown"}</dd>
              </div>
            </dl>
          )}

          {result.output && (
            <pre className="deployment-output">
              {result.output}
            </pre>
          )}
        </section>
      )}
    </div>
  );
}

export default Certificates;