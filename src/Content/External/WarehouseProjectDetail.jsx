import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router";
import api from "../../API/api.js";
import { useAuth } from "../../../Context/Context.jsx";
import "../../Design/WarehouseOperations.css";

const RACK_COLUMNS = [
  ["statusCode", "Status"],
  ["rackName", "Rack Name"],
  ["rackNumber", "Rack #"],
  ["drawing", "Drawing"],
  ["itemNumber", "Item No."],
  ["qtyRequired", "Qty"],
  ["unitOfIssue", "U/I"],
  ["source", "Source"],
  ["description", "Description"],
  ["manufacturer", "Manufacturer"],
  ["partNumber", "Part Number"],
  ["poNumber", "PO #"],
  ["vendor", "Vendor"],
  ["unitCost", "Unit Cost"],
  ["taxShip", "Tax/Ship"],
  ["notes", "Notes"]
];

const FAB_COLUMNS = [
  ["statusCode", "Status"],
  ["drawing", "Drawing"],
  ["whereUsed", "Where Used"],
  ["assemblyPartNumber", "Assembly Part No."],
  ["itemNumber", "Item No."],
  ["qtyRequired", "Qty"],
  ["unitOfIssue", "U/I"],
  ["source", "Source"],
  ["purchaseRequired", "Purchase Required"],
  ["description", "Description"],
  ["manufacturer", "Manufacturer"],
  ["partNumber", "Part Number"],
  ["partType", "Type"],
  ["poNumber", "PO #"],
  ["unitCost", "Price"],
  ["qtyReceived", "Qty Rcvd"],
  ["notes", "Notes"]
];

const EMPTY_RACK = Object.fromEntries(
  RACK_COLUMNS.map(([key]) => [key, key === "statusCode" ? "S" : key === "unitOfIssue" ? "EA" : ""])
);

const EMPTY_FAB = Object.fromEntries(
  FAB_COLUMNS.map(([key]) => [key, key === "statusCode" ? "S" : key === "unitOfIssue" ? "EA" : ""])
);

function makeRows(type, count = 8) {
  return Array.from({ length: count }, () => ({
    ...(type === "FAB" ? EMPTY_FAB : EMPTY_RACK)
  }));
}

export default function WarehouseProjectDetail() {
  const { user } = useAuth();
  const { projectId } = useParams();
  const navigate = useNavigate();
  const fileRef = useRef(null);

  const [project, setProject] = useState(null);
  const [summary, setSummary] = useState({});
  const [statuses, setStatuses] = useState([]);
  const [lists, setLists] = useState([]);
  const [selectedList, setSelectedList] = useState(null);
  const [lines, setLines] = useState([]);
  const [lineSearch, setLineSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [createListOpen, setCreateListOpen] = useState(false);
  const [newListType, setNewListType] = useState("RACK");
  const [newListName, setNewListName] = useState("");

  const [manualOpen, setManualOpen] = useState(false);
  const [manualRows, setManualRows] = useState(makeRows("RACK", 8));

  const [loading, setLoading] = useState(true);
  const [linesLoading, setLinesLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    loadProjectPage();
  }, [projectId]);

  useEffect(() => {
    if (!selectedList?.ListId) return;
    loadLines(selectedList.ListId);
    setManualRows(makeRows(selectedList.ListType, 8));
  }, [selectedList?.ListId]);

  const listType = selectedList?.ListType || "RACK";
  const columns = listType === "FAB" ? FAB_COLUMNS : RACK_COLUMNS;

  const filteredLines = useMemo(() => {
    const value = lineSearch.trim().toLowerCase();

    return lines.filter(line => {
      const statusMatch =
        statusFilter === "ALL" ||
        String(line.StatusCode || "").toUpperCase() === statusFilter;

      const searchMatch =
        !value ||
        [
          line.Description,
          line.PartNumber,
          line.Manufacturer,
          line.Drawing,
          line.RackName,
          line.RackNumber,
          line.ItemNumber,
          line.PONumber,
          line.Vendor,
          line.WhereUsed,
          line.AssemblyPartNumber
        ].some(field => String(field || "").toLowerCase().includes(value));

      return statusMatch && searchMatch;
    });
  }, [lines, lineSearch, statusFilter]);

  function currentUser() {
    return user?.username || user?.AD_USERNAME || user?.displayName || user?.email || "Current User";
  }

  function money(value) {
    return Number(value || 0).toLocaleString(undefined, {
      style: "currency",
      currency: "USD"
    });
  }

  function percent(received, total) {
    const t = Number(total || 0);
    if (!t) return 0;
    return Math.round((Number(received || 0) / t) * 100);
  }

  async function loadProjectPage() {
    try {
      setLoading(true);
      setError("");

      const [projectRes, summaryRes, statusesRes, listsRes] = await Promise.all([
        api.get(`/api/warehouse/projects/${projectId}`),
        api.get(`/api/warehouse/projects/${projectId}/summary`),
        api.get("/api/warehouse/statuses"),
        api.get(`/api/warehouse/projects/${projectId}/lists`)
      ]);

      const loadedLists = Array.isArray(listsRes.data) ? listsRes.data : [];

      setProject(projectRes.data);
      setSummary(summaryRes.data || {});
      setStatuses(Array.isArray(statusesRes.data) ? statusesRes.data : []);
      setLists(loadedLists);
      setSelectedList(loadedLists[0] || null);
      if (!loadedLists.length) setLines([]);
    } catch (err) {
      console.error("Failed to load project:", err);
      setError(err.response?.data?.error || err.response?.data?.message || "Failed to load project.");
    } finally {
      setLoading(false);
    }
  }

  async function refreshSummaryAndLists() {
    const [summaryRes, listsRes] = await Promise.all([
      api.get(`/api/warehouse/projects/${projectId}/summary`),
      api.get(`/api/warehouse/projects/${projectId}/lists`)
    ]);

    const loadedLists = Array.isArray(listsRes.data) ? listsRes.data : [];

    setSummary(summaryRes.data || {});
    setLists(loadedLists);

    return loadedLists;
  }

  async function loadLines(listId) {
    try {
      setLinesLoading(true);
      setError("");

      const res = await api.get(`/api/warehouse/lists/${listId}/lines`);
      setLines(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error("Failed to load lines:", err);
      setError("Failed to load material lines.");
    } finally {
      setLinesLoading(false);
    }
  }

  async function createList() {
    try {
      setSaving(true);
      setError("");

      const res = await api.post(`/api/warehouse/projects/${projectId}/lists`, {
        listType: newListType,
        listName: newListName || (newListType === "RACK" ? "Rack Material List" : "Fab Shop List"),
        createdBy: currentUser()
      });

      setCreateListOpen(false);
      setNewListName("");
      setSelectedList(res.data);
      setManualRows(makeRows(newListType, 8));

      await refreshSummaryAndLists();
    } catch (err) {
      console.error("Failed to create list:", err);
      setError(err.response?.data?.error || err.response?.data?.message || "Failed to create list.");
    } finally {
      setSaving(false);
    }
  }

  function pasteFromClipboard(event) {
    const text = event.clipboardData.getData("text");
    if (!text.includes("\t")) return;

    event.preventDefault();

    const keys = columns.map(([key]) => key);

    const pastedRows = text.trim().split(/\r?\n/).map(line => {
      const values = line.split("\t");
      const row = {
        ...(listType === "FAB" ? EMPTY_FAB : EMPTY_RACK)
      };

      keys.forEach((key, index) => {
        row[key] = values[index] ?? "";
      });

      return row;
    });

    setManualRows(pastedRows);
  }

  async function saveManualRows() {
    if (!selectedList?.ListId) return;

    try {
      setSaving(true);
      setError("");

      await api.post(`/api/warehouse/lists/${selectedList.ListId}/lines/bulk`, {
        projectId,
        lines: manualRows,
        createdBy: currentUser()
      });

      setManualOpen(false);
      setManualRows(makeRows(listType, 8));

      await loadLines(selectedList.ListId);
      await refreshSummaryAndLists();
    } catch (err) {
      console.error("Failed to save manual rows:", err);
      setError(err.response?.data?.error || err.response?.data?.message || "Failed to save rows.");
    } finally {
      setSaving(false);
    }
  }

  async function importExcel(file) {
    if (!file || !selectedList) return;

    try {
      setSaving(true);
      setError("");

      const formData = new FormData();
      formData.append("file", file);
      formData.append("projectId", projectId);
      formData.append("listType", selectedList.ListType);
      formData.append("createdBy", currentUser());

      await api.post(
        `/api/warehouse/lists/${selectedList.ListId}/import-excel`,
        formData,
        {
          headers: {
            "Content-Type": "multipart/form-data"
          }
        }
      );

      if (fileRef.current) fileRef.current.value = "";

      await loadLines(selectedList.ListId);
      await refreshSummaryAndLists();
    } catch (err) {
      console.error("Failed to import Excel:", err);
      setError(err.response?.data?.error || err.response?.data?.message || "Failed to import Excel.");
    } finally {
      setSaving(false);
    }
  }

  async function receiveLine(line) {
    try {
      await api.post(`/api/warehouse/lines/${line.LineId}/receive`, {
        qtyReceived: line.QtyRequired,
        receivedBy: currentUser()
      });

      await loadLines(selectedList.ListId);
      await refreshSummaryAndLists();
    } catch (err) {
      console.error("Failed to receive line:", err);
      setError(err.response?.data?.error || err.response?.data?.message || "Failed to receive material.");
    }
  }

  async function deleteLine(line) {
    const confirmed = window.confirm("Delete this material line?");
    if (!confirmed) return;

    try {
      await api.delete(`/api/warehouse/lines/${line.LineId}`);
      await loadLines(selectedList.ListId);
      await refreshSummaryAndLists();
    } catch (err) {
      console.error("Failed to delete line:", err);
      setError("Failed to delete material line.");
    }
  }

  return (
    <div className="warehouse-page">
      <div className="warehouse-shell">
        <header className="wo-hero">
          <button type="button" className="wo-ghost-button" onClick={() => navigate("/operations")}>
            ← Projects
          </button>

          <div>
            <span className="wo-eyebrow">Project Workspace</span>
            <h1>{project?.ProjectNumber || "Project"}</h1>
            <p>
              {project?.ProjectName || "Loading..."} {project?.Customer ? `• ${project.Customer}` : ""}
            </p>
          </div>

          <button type="button" className="wo-primary-button" onClick={() => setCreateListOpen(true)}>
            Add Material List
          </button>
        </header>

        {error && <div className="wo-error">{error}</div>}

        <section className="wo-dashboard-grid">
          <article>
            <span>Total Lines</span>
            <strong>{summary.TotalLines || 0}</strong>
            <small>all material lines</small>
          </article>

          <article>
            <span>Received</span>
            <strong>{percent(summary.ReceivedLines, summary.TotalLines)}%</strong>
            <small>{summary.ReceivedLines || 0} received</small>
          </article>

          <article>
            <span>On Order</span>
            <strong>{summary.OnOrderLines || 0}</strong>
            <small>{summary.PartialLines || 0} partial</small>
          </article>

          <article>
            <span>Issues</span>
            <strong>{summary.ActionLines || 0}</strong>
            <small>need action</small>
          </article>

          <article>
            <span>Cost</span>
            <strong>{money(summary.TotalCost)}</strong>
            <small>project material cost</small>
          </article>
        </section>

        <section className="wo-workspace">
          <aside className="wo-sidebar">
            <div className="wo-panel-header">
              <div>
                <h2>Material Lists</h2>
                <p>{lists.length} list(s)</p>
              </div>

              <button type="button" onClick={() => setCreateListOpen(true)}>+</button>
            </div>

            <div className="wo-list-stack">
              {loading ? (
                <div className="wo-empty compact">Loading lists...</div>
              ) : lists.length === 0 ? (
                <div className="wo-empty compact">
                  Create a Rack or Fab Shop material list to begin.
                </div>
              ) : (
                lists.map(list => {
                  const listPercent = percent(list.ReceivedLineCount, list.LineCount);

                  return (
                    <button
                      type="button"
                      key={list.ListId}
                      className={selectedList?.ListId === list.ListId ? "wo-list-card active" : "wo-list-card"}
                      onClick={() => setSelectedList(list)}
                    >
                      <strong>{list.ListName}</strong>
                      <span>{list.ListType === "FAB" ? "Fab Shop" : "Rack Material"}</span>

                      <div className="wo-progress small">
                        <i style={{ width: `${listPercent}%` }} />
                      </div>

                      <small>{listPercent}% received • {list.LineCount || 0} lines</small>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          <main className="wo-main-panel">
            {!selectedList ? (
              <div className="wo-empty">Select or create a material list.</div>
            ) : (
              <>
                <div className="wo-panel-header wrap">
                  <div>
                    <h2>{selectedList.ListName}</h2>
                    <p>{selectedList.ListType === "FAB" ? "Fab Shop List" : "Rack Material List"}</p>
                  </div>

                  <div className="wo-actions">
                    <input
                      ref={fileRef}
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      hidden
                      onChange={event => importExcel(event.target.files?.[0])}
                    />

                    <button type="button" disabled={saving} onClick={() => fileRef.current?.click()}>
                      Import Excel
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setManualRows(makeRows(listType, 8));
                        setManualOpen(true);
                      }}
                    >
                      Manual Bulk Entry
                    </button>
                  </div>
                </div>

                <div className="wo-line-toolbar">
                  <input
                    value={lineSearch}
                    onChange={event => setLineSearch(event.target.value)}
                    placeholder="Search part number, drawing, rack, vendor, PO, description..."
                  />

                  <select value={statusFilter} onChange={event => setStatusFilter(event.target.value)}>
                    <option value="ALL">All statuses</option>
                    {statuses.map(status => (
                      <option key={status.StatusCode} value={status.StatusCode}>
                        {status.StatusCode} — {status.StatusName}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="wo-table-wrap">
                  <table className="wo-table">
                    <thead>
                      <tr>
                        <th>Status</th>
                        <th>Rack / Where</th>
                        <th>Drawing</th>
                        <th>Item</th>
                        <th>Description</th>
                        <th>Manufacturer</th>
                        <th>Part #</th>
                        <th>PO / Vendor</th>
                        <th className="number">Qty</th>
                        <th className="number">Rcvd</th>
                        <th></th>
                      </tr>
                    </thead>

                    <tbody>
                      {linesLoading ? (
                        <tr>
                          <td colSpan="11" className="wo-empty-cell">Loading lines...</td>
                        </tr>
                      ) : filteredLines.length === 0 ? (
                        <tr>
                          <td colSpan="11" className="wo-empty-cell">No material lines found.</td>
                        </tr>
                      ) : (
                        filteredLines.map(line => (
                          <tr key={line.LineId}>
                            <td>
                              <span className={`wo-status status-${String(line.StatusCode || "").toLowerCase()}`}>
                                {line.StatusCode || "—"}
                              </span>
                              <small>{line.StatusName}</small>
                            </td>

                            <td>
                              <strong>
                                {listType === "FAB"
                                  ? line.WhereUsed || "—"
                                  : `${line.RackName || ""} ${line.RackNumber || ""}`.trim() || "—"}
                              </strong>
                            </td>

                            <td>{line.Drawing || "—"}</td>
                            <td>{line.ItemNumber || "—"}</td>

                            <td>
                              <strong>{line.Description || "—"}</strong>
                              <small>{line.Notes || ""}</small>
                            </td>

                            <td>{line.Manufacturer || "—"}</td>
                            <td>{line.PartNumber || "—"}</td>

                            <td>
                              <strong>{line.PONumber || "—"}</strong>
                              <small>{line.Vendor || ""}</small>
                            </td>

                            <td className="number">{Number(line.QtyRequired || 0).toLocaleString()}</td>
                            <td className="number">{Number(line.QtyReceived || 0).toLocaleString()}</td>

                            <td className="wo-row-actions">
                              <button type="button" onClick={() => receiveLine(line)}>Receive</button>
                              <button type="button" className="danger" onClick={() => deleteLine(line)}>Delete</button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </main>
        </section>

        {createListOpen && (
          <div className="wo-modal-backdrop">
            <div className="wo-modal">
              <header>
                <div>
                  <h2>Add Material List</h2>
                  <p>Create a Rack Material List or Fab Shop List.</p>
                </div>

                <button type="button" onClick={() => setCreateListOpen(false)}>×</button>
              </header>

              <div className="wo-choice-grid">
                <button
                  type="button"
                  className={newListType === "RACK" ? "selected" : ""}
                  onClick={() => setNewListType("RACK")}
                >
                  <strong>Rack List</strong>
                  <span>Rack name, rack number, drawing, item number, vendor, PO, date received.</span>
                </button>

                <button
                  type="button"
                  className={newListType === "FAB" ? "selected" : ""}
                  onClick={() => setNewListType("FAB")}
                >
                  <strong>Fab Shop List</strong>
                  <span>Drawing revision, where used, assembly part number, purchase required, qty received.</span>
                </button>
              </div>

              <div className="wo-form-grid one">
                <label>
                  List Name
                  <input
                    value={newListName}
                    onChange={event => setNewListName(event.target.value)}
                    placeholder={newListType === "RACK" ? "Rack Material List" : "Fab Shop List"}
                  />
                </label>
              </div>

              <footer>
                <button type="button" onClick={() => setCreateListOpen(false)}>Cancel</button>
                <button type="button" className="wo-primary-button" disabled={saving} onClick={createList}>
                  {saving ? "Creating..." : "Create List"}
                </button>
              </footer>
            </div>
          </div>
        )}

        {manualOpen && (
          <div className="wo-modal-backdrop wide">
            <div className="wo-modal wo-wide-modal">
              <header>
                <div>
                  <h2>Manual Bulk Entry</h2>
                  <p>Enter multiple rows or paste copied cells directly from Excel.</p>
                </div>

                <button type="button" onClick={() => setManualOpen(false)}>×</button>
              </header>

              <div className="wo-bulk-actions">
                <button type="button" onClick={() => setManualRows(prev => [...prev, ...makeRows(listType, 1)])}>+ Row</button>
                <button type="button" onClick={() => setManualRows(prev => [...prev, ...makeRows(listType, 10)])}>+ 10 Rows</button>
                <button type="button" onClick={() => setManualRows(makeRows(listType, 8))}>Clear</button>
                <span>Paste an Excel range into any field.</span>
              </div>

              <div className="wo-table-wrap">
                <table className="wo-bulk-table">
                  <thead>
                    <tr>
                      {columns.map(([, label]) => (
                        <th key={label}>{label}</th>
                      ))}
                      <th></th>
                    </tr>
                  </thead>

                  <tbody>
                    {manualRows.map((row, rowIndex) => (
                      <tr key={rowIndex}>
                        {columns.map(([key]) => (
                          <td key={key}>
                            <input
                              value={row[key] ?? ""}
                              onPaste={pasteFromClipboard}
                              onChange={event =>
                                setManualRows(prev =>
                                  prev.map((item, index) =>
                                    index === rowIndex
                                      ? { ...item, [key]: event.target.value }
                                      : item
                                  )
                                )
                              }
                            />
                          </td>
                        ))}

                        <td>
                          <button
                            type="button"
                            className="danger"
                            onClick={() =>
                              setManualRows(prev =>
                                prev.filter((_, index) => index !== rowIndex)
                              )
                            }
                          >
                            ×
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <footer>
                <button type="button" onClick={() => setManualOpen(false)}>Cancel</button>
                <button type="button" className="wo-primary-button" disabled={saving} onClick={saveManualRows}>
                  {saving ? "Saving..." : "Save All Rows"}
                </button>
              </footer>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
