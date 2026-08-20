import { useEffect, useMemo, useState } from "react";
import api from "../../API/api.js";
import { useAuth } from "../../../Context/Context.jsx";
import "../../Design/WarehouseOperations.css";
import { useNavigate } from "react-router";

export default function WarehouseCycleCounts() {
  const { user } = useAuth();

  const [counts, setCounts] = useState([]);
  const [selectedCount, setSelectedCount] = useState(null);
  const [countItems, setCountItems] = useState([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [countName, setCountName] = useState("");
  const [loading, setLoading] = useState(true);
  const [itemsLoading, setItemsLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [itemLimit, setItemLimit] = useState(75);
  const navigate = useNavigate();

  useEffect(() => {
    loadCounts();
  }, []);

  async function loadCounts() {
    try {
      setLoading(true);
      setError("");

      const res = await api.get("/api/warehouse/cycle-counts");
      setCounts(res.data || []);

      if ((res.data || []).length > 0 && !selectedCount) {
        await openCount(res.data[0]);
      }
    } catch (err) {
      console.error("Failed to load cycle counts:", err);
      setError("Failed to load cycle counts.");
    } finally {
      setLoading(false);
    }
  }

  async function openCount(count) {
    try {
      setSelectedCount(count);
      setCountItems([]);
      setItemsLoading(true);
      setError("");

      const res = await api.get(
        `/api/warehouse/cycle-counts/${count.CycleCountID}/items`
      );

      setCountItems(res.data || []);
    } catch (err) {
      console.error("Failed to load cycle count items:", err);
      setError("Failed to load cycle count items.");
    } finally {
      setItemsLoading(false);
    }
  }

  function getCurrentUsername() {
    return (
      user?.username ||
      user?.AD_USERNAME ||
      user?.displayName ||
      user?.email ||
      "Current User"
    );
  }

  function formatNumber(value) {
    const numberValue = Number(value || 0);

    if (Number.isNaN(numberValue)) return "0";

    return numberValue.toLocaleString(undefined, {
      maximumFractionDigits: 2,
    });
  }

  function formatDate(value) {
    if (!value) return "—";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "—";

    return date.toLocaleString();
  }

  function varianceClass(item) {
    const variance = Number(item.VarianceQuantity || 0);

    if (variance === 0) return "variance-ok";
    if (variance > 0) return "variance-over";
    return "variance-short";
  }

  function updateLocalCountItem(cycleCountItemID, field, value) {
    setCountItems(prev =>
      prev.map(item => {
        if (String(item.CycleCountItemID) !== String(cycleCountItemID)) {
          return item;
        }

        const updated = {
          ...item,
          [field]: value,
        };

        const expected = Number(updated.ExpectedQuantity || 0);
        const counted =
          updated.CountedQuantity === null ||
          updated.CountedQuantity === undefined ||
          updated.CountedQuantity === ""
            ? expected
            : Number(updated.CountedQuantity || 0);

        updated.VarianceQuantity = counted - expected;

        return updated;
      })
    );
  }

  async function createCycleCount() {
    try {
      setSaving(true);
      setError("");

      const res = await api.post("/api/warehouse/cycle-counts", {
        countName:
            countName ||
            `Random Cycle Count ${new Date().toLocaleDateString()}`,
        countType: "RANDOM_SAMPLE",
        scopeType: "RANDOM",
        itemLimit,
        recentDaysToAvoid: 90,
        createdBy: getCurrentUsername(),
        });

      setCreateOpen(false);
      setCountName("");

      await loadCounts();

      const createdID = res.data?.cycleCountID;

      if (createdID) {
        const created = {
          CycleCountID: createdID,
          CountName: countName || `Cycle Count ${new Date().toLocaleDateString()}`,
          Status: "OPEN",
        };

        await openCount(created);
      }
    } catch (err) {
      console.error("Failed to create cycle count:", err);
      setError(err?.response?.data?.error || err?.response?.data?.message || err.message);
    } finally {
      setSaving(false);
    }
  }
async function deleteSelectedCount() {
  if (!selectedCount) return;

  const confirmed = window.confirm(
    `Delete cycle count "${selectedCount.CountName}"?`
  );

  if (!confirmed) return;

  try {
    setSaving(true);
    setError("");

    await api.delete(
      `/api/warehouse/cycle-counts/${selectedCount.CycleCountID}`,
      {
        data: {
          deletedBy: getCurrentUsername(),
        },
      }
    );

    setSelectedCount(null);
    setCountItems([]);

    await loadCounts();
  } catch (err) {
    console.error("Failed to delete cycle count:", err);

    setError(
      err?.response?.data?.error ||
      err?.response?.data?.message ||
      err.message
    );
  } finally {
    setSaving(false);
  }
}
  async function saveCountItem(item) {
    try {
      setSaving(true);
      setError("");

      const expected = Number(item.ExpectedQuantity || 0);
      const counted = Number(item.CountedQuantity ?? expected);
      const variance = counted - expected;

      if (variance !== 0 && (!item.Reason || !item.Reason.trim())) {
        throw new Error("A reason is required when counted quantity does not match expected quantity.");
      }

      await api.put(`/api/warehouse/cycle-count-items/${item.CycleCountItemID}`, {
        countedQuantity: counted,
        reason: item.Reason || "",
        countedBy: getCurrentUsername(),
      });

      if (selectedCount) {
        await openCount(selectedCount);
      }
    } catch (err) {
      console.error("Failed to save cycle count item:", err);
      setError(err?.response?.data?.error || err?.response?.data?.message || err.message);
    } finally {
      setSaving(false);
    }
  }

  async function approveCount() {
    try {
      setSaving(true);
      setError("");

      const itemsNeedingReason = countItems.filter(item => {
        const variance = Number(item.VarianceQuantity || 0);
        return variance !== 0 && (!item.Reason || !item.Reason.trim());
      });

      if (itemsNeedingReason.length > 0) {
        throw new Error("Every variance must have a reason before approval.");
      }

      await api.post(
        `/api/warehouse/cycle-counts/${selectedCount.CycleCountID}/approve`,
        {
          approvedBy: getCurrentUsername(),
        }
      );

      await loadCounts();
    } catch (err) {
      console.error("Failed to approve cycle count:", err);
      setError(err?.response?.data?.error || err?.response?.data?.message || err.message);
    } finally {
      setSaving(false);
    }
  }

  function printCycleCount() {
    window.print();
  }

  const countSummary = useMemo(() => {
    const total = countItems.length;
    const counted = countItems.filter(
      item => item.CountedQuantity !== null && item.CountedQuantity !== undefined
    ).length;
    const variances = countItems.filter(
      item => Number(item.VarianceQuantity || 0) !== 0
    ).length;

    return {
      total,
      counted,
      pending: total - counted,
      variances,
    };
  }, [countItems]);

  return (
    <div className="warehouse-page cycle-page">
      <div className="warehouse-shell">
        <header className="warehouse-topbar cycle-topbar">
  <div className="cycle-topbar-row">
    <button
      type="button"
      className="back-button"
      onClick={() => navigate("/operations")}
    >
      ← Back
    </button>

    <div className="warehouse-user">
      {getCurrentUsername()}
    </div>
  </div>

  <div className="cycle-title-block">
    <h1>Cycle Counts</h1>

    <p>
      Create, print, enter counts, review variances,
      and approve inventory adjustments.
    </p>
  </div>
</header>

        {error && <div className="warehouse-error">{error}</div>}

        <section className="cycle-action-bar">
          <button type="button" onClick={() => setCreateOpen(true)}>
            New Cycle Count
          </button>

          <button
            type="button"
            disabled={!selectedCount}
            onClick={printCycleCount}
          >
            Print Count Sheet
          </button>
            <button
            type="button"
            disabled={
                !selectedCount ||
                selectedCount.Status === "COMPLETED" ||
                saving
            }
            onClick={deleteSelectedCount}
            >
            Delete Count
            </button>
          <button
            type="button"
            disabled={!selectedCount || selectedCount.Status === "COMPLETED" || saving}
            onClick={approveCount}
          >
            Approve Count
          </button>
        </section>

        <section className="cycle-layout">
          <aside className="cycle-list-panel">
            <div className="warehouse-panel-header">
              <div>
                <h2>Counts</h2>
                <p>{loading ? "Loading..." : `${counts.length} cycle counts`}</p>
              </div>
            </div>

            <div className="cycle-list">
              {counts.length > 0 ? (
                counts.map(count => (
                  <button
                    type="button"
                    key={count.CycleCountID}
                    className={
                      selectedCount?.CycleCountID === count.CycleCountID
                        ? "cycle-list-item active"
                        : "cycle-list-item"
                    }
                    onClick={() => openCount(count)}
                  >
                    <strong>{count.CountName}</strong>
                    <span>
                      {count.Status} • Created {formatDate(count.CreatedAt)}
                    </span>
                  </button>
                ))
              ) : (
                <div className="empty-state">No cycle counts found.</div>
              )}
            </div>
          </aside>

          <main className="cycle-detail-panel">
            <div className="warehouse-panel-header">
              <div>
                <h2>{selectedCount ? selectedCount.CountName : "Select a Count"}</h2>
                <p>
                  {selectedCount
                    ? `${selectedCount.Status} • ${countSummary.counted}/${countSummary.total} counted • ${countSummary.variances} variances`
                    : "Choose a cycle count to begin."}
                </p>
              </div>
            </div>

            {selectedCount ? (
              <div className="cycle-detail-content">
                <div className="cycle-summary-grid">
                  <div>
                    <span>Total Lines</span>
                    <strong>{countSummary.total}</strong>
                  </div>

                  <div>
                    <span>Counted</span>
                    <strong>{countSummary.counted}</strong>
                  </div>

                  <div>
                    <span>Pending</span>
                    <strong>{countSummary.pending}</strong>
                  </div>

                  <div>
                    <span>Variances</span>
                    <strong>{countSummary.variances}</strong>
                  </div>
                </div>

                <div className="cycle-table-wrap">
                  <table className="cycle-table">
                    <thead>
                      <tr>
                        <th>Location</th>
                        <th>Item</th>
                        <th>Part / NSN</th>
                        <th className="number">Expected</th>
                        <th className="number">Counted</th>
                        <th className="number">Variance</th>
                        <th>Reason</th>
                        <th></th>
                      </tr>
                    </thead>

                    <tbody>
                      {itemsLoading ? (
                        <tr>
                          <td colSpan="8" className="empty-cell">
                            Loading count items...
                          </td>
                        </tr>
                      ) : countItems.length > 0 ? (
                        countItems.map(item => (
                          <tr key={item.CycleCountItemID}>
                            <td>{item.StorageLocCode || "—"}</td>

                            <td>
                              <strong>{item.ItemName || "Unnamed Item"}</strong>
                            </td>

                            <td>
                              <span>{item.ItemModel_PartNo || "—"}</span>
                              <small>{item.NSN || "No NSN"}</small>
                            </td>

                            <td className="number">
                              {formatNumber(item.ExpectedQuantity)}
                            </td>

                            <td className="number">
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                disabled={selectedCount.Status === "COMPLETED"}
                                value={
                                  item.CountedQuantity === null ||
                                  item.CountedQuantity === undefined
                                    ? ""
                                    : item.CountedQuantity
                                }
                                placeholder={formatNumber(item.ExpectedQuantity)}
                                onChange={e =>
                                  updateLocalCountItem(
                                    item.CycleCountItemID,
                                    "CountedQuantity",
                                    e.target.value
                                  )
                                }
                              />
                            </td>

                            <td className={`number ${varianceClass(item)}`}>
                              {formatNumber(item.VarianceQuantity)}
                            </td>

                            <td>
                              <input
                                type="text"
                                disabled={selectedCount.Status === "COMPLETED"}
                                value={item.Reason || ""}
                                placeholder={
                                  Number(item.VarianceQuantity || 0) !== 0
                                    ? "Reason required"
                                    : "Optional"
                                }
                                onChange={e =>
                                  updateLocalCountItem(
                                    item.CycleCountItemID,
                                    "Reason",
                                    e.target.value
                                  )
                                }
                              />
                            </td>

                            <td className="cycle-save-cell">
                              <button
                                type="button"
                                disabled={
                                  selectedCount.Status === "COMPLETED" || saving
                                }
                                onClick={() => saveCountItem(item)}
                              >
                                Save
                              </button>
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan="8" className="empty-cell">
                            No items found for this count.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="empty-state">Select a cycle count.</div>
            )}
          </main>
        </section>

        {createOpen && (
          <div className="warehouse-modal-backdrop">
            <div className="warehouse-modal">
              <div className="warehouse-modal-header">
                <div>
                  <h2>New Cycle Count</h2>
                  <p>This creates a printable count sheet from current inventory.</p>
                </div>

                <button type="button" onClick={() => setCreateOpen(false)}>
                  ×
                </button>
              </div>

              <div className="warehouse-modal-body">
                <div className="modal-field">
                <label>Number of Items</label>
                <select
                    value={itemLimit}
                    onChange={e => setItemLimit(Number(e.target.value))}
                >
                    <option value={50}>50 items</option>
                    <option value={75}>75 items</option>
                    <option value={100}>100 items</option>
                </select>
                </div>

                <div className="warehouse-print-note">
                This creates a random sample count between 50 and 100 available inventory
                balances. Items counted in the last 90 days are avoided first so the same
                material is not repeatedly assigned unless inventory coverage requires it.
                </div>
              </div>

              <div className="warehouse-modal-footer">
                <button type="button" onClick={() => setCreateOpen(false)}>
                  Cancel
                </button>

                <button type="button" onClick={createCycleCount} disabled={saving}>
                  {saving ? "Creating..." : "Create Count"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}