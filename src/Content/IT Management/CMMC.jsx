import { useMemo, useState } from "react";
import api from "../../API/api.js";
import "../../Design/CMMC.css";

export default function CMMC() {
  const [file, setFile] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showExtractedPages, setShowExtractedPages] = useState(false);

  console.log("CMMC component rendered");

  const data = result?.data ?? null;
  const analysis = data?.analysis ?? null;

  const requirementsByDomain = useMemo(() => {
    const grouped = new Map();

    for (const requirement of analysis?.requirements ?? []) {
      const domainCode = requirement.domainCode || "UNKNOWN";

      if (!grouped.has(domainCode)) {
        grouped.set(domainCode, {
          code: domainCode,
          name: requirement.domainName || "Unknown Domain",
          requirements: []
        });
      }

      grouped.get(domainCode).requirements.push(requirement);
    }

    return Array.from(grouped.values());
  }, [analysis]);

  function handleFileChange(event) {
    const selectedFile = event.target.files?.[0] ?? null;

    console.log("CMMC selected file:", selectedFile);

    setFile(selectedFile);
    setResult(null);
    setError("");
    setShowExtractedPages(false);
  }

  async function handleUpload() {
    if (!file) {
      setError("Choose a PDF before starting the parser.");
      return;
    }

    try {
      setLoading(true);
      setError("");
      setResult(null);

      const formData = new FormData();
      formData.append("document", file);

      console.log("CMMC parser request starting:", {
        fileName: file.name,
        fileSize: file.size,
        fileType: file.type
      });

      const response = await api.post(
        "/api/information-technology/compliance/parser/test",
        formData
      );

      console.log("CMMC full Axios response:", response);
      console.log("CMMC response body:", response.data);
      console.log("CMMC parser data:", response.data?.data);
      console.log("CMMC analysis:", response.data?.data?.analysis);
      console.log(
        "CMMC requirements:",
        response.data?.data?.analysis?.requirements
      );

      setResult(response.data);
    } catch (err) {
      console.error("CMMC parser request failed:", err);
      console.error("CMMC parser error response:", err.response);

      setError(
        err.response?.data?.message ||
          err.response?.data?.error ||
          err.message ||
          "The PDF could not be parsed."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="content">
      <div className="cmmc-page">
        <div className="it-module-shell">
          <header className="it-module-header">
            <div className="cmmc-heading-row">
              <div className="it-module-heading-icon" aria-hidden="true">
                C2
              </div>

              <div className="it-module-heading">
                <h1>CMMC Compliance Parser</h1>
                <p>
                  Upload a CMMC assessment guide and review the detected
                  framework, requirements, objectives, discussions, examples,
                  and references.
                </p>
              </div>
            </div>
          </header>

          <main className="it-module-content">
            <section className="cmmc-upload-panel">
              <div className="cmmc-upload-control">
                <label htmlFor="cmmc-document">Assessment guide PDF</label>

                <input
                  id="cmmc-document"
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={handleFileChange}
                />
              </div>

              <button
                type="button"
                className="cmmc-primary-button"
                onClick={handleUpload}
                disabled={!file || loading}
              >
                {loading ? "Parsing PDF..." : "Parse PDF"}
              </button>
            </section>

            {file && (
              <div className="cmmc-selected-file">
                <div>
                  <span>Selected file</span>
                  <strong>{file.name}</strong>
                </div>

                <div>
                  <span>Size</span>
                  <strong>{file.size.toLocaleString()} bytes</strong>
                </div>
              </div>
            )}

            {error && (
              <div className="cmmc-alert error" role="alert">
                {error}
              </div>
            )}

            {loading && (
              <section className="cmmc-loading-panel">
                <div className="cmmc-spinner" aria-hidden="true" />

                <div>
                  <strong>Parsing the document</strong>
                  <span>
                    The full CMMC guide may take several seconds to process.
                  </span>
                </div>
              </section>
            )}

            {data && (
              <>
                <section className="cmmc-summary-panel">
                  <div className="cmmc-panel-header">
                    <div>
                      <h2>Parser Result</h2>
                      <span>Basic information returned by the backend</span>
                    </div>
                  </div>

                  <div className="cmmc-summary-grid">
                    <SummaryItem label="File" value={data.fileName} />
                    <SummaryItem label="Pages" value={data.pageCount} />
                    <SummaryItem
                      label="File size"
                      value={`${data.fileSizeBytes?.toLocaleString() || 0} bytes`}
                    />
                  </div>
                </section>

                {data.detection && (
                  <section className="cmmc-summary-panel">
                    <div className="cmmc-panel-header">
                      <div>
                        <h2>Document Detection</h2>
                        <span>Detected framework and parser confidence</span>
                      </div>
                    </div>

                    <div className="cmmc-summary-grid">
                      <SummaryItem
                        label="Document type"
                        value={data.detection.type}
                      />

                      <SummaryItem
                        label="Confidence"
                        value={`${Math.round(
                          (data.detection.confidence || 0) * 100
                        )}%`}
                      />

                      <SummaryItem
                        label="Detection reason"
                        value={data.detection.reason}
                      />
                    </div>
                  </section>
                )}

                {analysis && (
                  <section className="cmmc-summary-panel">
                    <div className="cmmc-panel-header">
                      <div>
                        <h2>Parser Analysis</h2>
                        <span>Summary of the extracted compliance content</span>
                      </div>
                    </div>

                    <div className="cmmc-summary-grid">
                      <SummaryItem label="Parser" value={analysis.parser} />
                      <SummaryItem
                        label="Requirements"
                        value={analysis.requirementCount ?? 0}
                      />
                      <SummaryItem
                        label="Levels"
                        value={analysis.levels?.join(", ") || "None"}
                      />
                      <SummaryItem
                        label="Domains"
                        value={analysis.domains?.length || 0}
                      />
                    </div>

                    {analysis.domains?.length > 0 && (
                      <div className="cmmc-domain-tags">
                        {analysis.domains.map((domain) => (
                          <span key={domain.code}>
                            <strong>{domain.code}</strong>
                            {domain.name}
                          </span>
                        ))}
                      </div>
                    )}
                  </section>
                )}

                {requirementsByDomain.length > 0 ? (
                  <section className="cmmc-requirements-panel">
                    <div className="cmmc-panel-header">
                      <div>
                        <h2>Parsed Requirements</h2>
                        <span>
                          {analysis?.requirementCount ?? 0} requirements across{" "}
                          {requirementsByDomain.length} domains
                        </span>
                      </div>
                    </div>

                    <div className="cmmc-domain-list">
                      {requirementsByDomain.map((domain) => (
                        <section
                          key={domain.code}
                          className="cmmc-domain-section"
                        >
                          <div className="cmmc-domain-header">
                            <div>
                              <span className="cmmc-domain-code">
                                {domain.code}
                              </span>

                              <div>
                                <h3>{domain.name}</h3>
                                <span>
                                  {domain.requirements.length} requirements
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="cmmc-requirement-list">
                            {domain.requirements.map((requirement) => (
                              <Requirement
                                key={requirement.code}
                                requirement={requirement}
                              />
                            ))}
                          </div>
                        </section>
                      ))}
                    </div>
                  </section>
                ) : (
                  analysis && (
                    <section className="cmmc-state">
                      <strong>No requirement details were returned</strong>
                      <span>
                        Check the browser console for the logged parser response
                        and confirm that analysis.requirements is an array.
                      </span>
                    </section>
                  )
                )}

                {data.pages?.length > 0 && (
                  <section className="cmmc-pages-panel">
                    <div className="cmmc-panel-header cmmc-panel-header-actions">
                      <div>
                        <h2>Extracted PDF Text</h2>
                        <span>
                          Raw page text returned by the PDF extraction service
                        </span>
                      </div>

                      <button
                        type="button"
                        className="cmmc-secondary-button"
                        onClick={() =>
                          setShowExtractedPages((current) => !current)
                        }
                      >
                        {showExtractedPages
                          ? "Hide extracted text"
                          : "Show extracted text"}
                      </button>
                    </div>

                    {showExtractedPages && (
                      <div className="cmmc-page-list">
                        {data.pages.map((page) => (
                          <article
                            key={page.pageNumber}
                            className="cmmc-extracted-page"
                          >
                            <h3>Page {page.pageNumber}</h3>

                            <pre className="cmmc-pre">
                              {page.text || "[No text detected]"}
                            </pre>
                          </article>
                        ))}
                      </div>
                    )}
                  </section>
                )}
              </>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}

function Requirement({ requirement }) {
  return (
    <details className="cmmc-requirement">
      <summary>
        <div className="cmmc-requirement-title">
          <span>{requirement.code}</span>

          <strong>
            {requirement.title ||
              requirement.statement ||
              "Untitled requirement"}
          </strong>
        </div>

        <span className="cmmc-page-number">
          Page {requirement.pageNumber}
        </span>
      </summary>

      <div className="cmmc-requirement-body">
        <div className="cmmc-summary-grid">
          <SummaryItem
            label="Domain"
            value={`${requirement.domainCode} — ${requirement.domainName}`}
          />

          <SummaryItem label="Level" value={requirement.level} />

          <SummaryItem
            label="Starting page"
            value={requirement.pageNumber}
          />
        </div>

        <TextSection title="Requirement" value={requirement.statement} />

        <ArraySection
          title="Assessment Objectives"
          values={requirement.assessmentObjectives}
          renderItem={(objective) => (
            <>
              <strong>[{objective.identifier}]</strong> {objective.text}
            </>
          )}
        />

        <TextSection
          title="Potential Assessment Methods and Objects"
          value={requirement.assessmentMethods}
        />

        <TextSection title="Discussion" value={requirement.discussion} />

        <TextSection
          title="Further Discussion"
          value={requirement.furtherDiscussion}
        />

        <ArraySection
          title="Examples"
          values={requirement.examples}
          renderItem={(example) => (
            <>
              <strong>Example {example.number}:</strong> {example.text}
            </>
          )}
        />

        <ArraySection
          title="Potential Assessment Considerations"
          values={requirement.assessmentConsiderations}
          renderItem={(value) => value}
        />

        <ArraySection
          title="Key References"
          values={requirement.keyReferences}
          renderItem={(value) => value}
        />

        <details className="cmmc-raw-details">
          <summary>Raw parsed text</summary>
          <pre className="cmmc-pre">{requirement.rawText}</pre>
        </details>
      </div>
    </details>
  );
}

function TextSection({ title, value }) {
  if (!value) {
    return null;
  }

  return (
    <section className="cmmc-text-section">
      <h4>{title}</h4>
      <p>{value}</p>
    </section>
  );
}

function ArraySection({ title, values, renderItem }) {
  if (!Array.isArray(values) || values.length === 0) {
    return null;
  }

  return (
    <section className="cmmc-text-section">
      <h4>{title}</h4>

      <ul>
        {values.map((value, index) => (
          <li key={`${title}-${index}`}>{renderItem(value)}</li>
        ))}
      </ul>
    </section>
  );
}

function SummaryItem({ label, value }) {
  return (
    <div className="cmmc-summary-item">
      <span>{label}</span>
      <strong>{value ?? "Not available"}</strong>
    </div>
  );
}