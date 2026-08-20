import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import api from "../../API/api.js";
import { useAuth } from "../../../Context/Context.jsx";
import "../../Design/WarehouseOperations.css";

export default function WarehouseOperations() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [dashboard, setDashboard] = useState({});
  const [projects, setProjects] = useState([]);
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    projectNumber: "",
    projectName: "",
    customer: "",
    awardDate: "",
    dueDate: "",
    notes: ""
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    loadPage();
  }, []);

  const filteredProjects = useMemo(() => {
    const value = search.trim().toLowerCase();
    if (!value) return projects;

    return projects.filter(project =>
      String(project.ProjectNumber || "").toLowerCase().includes(value) ||
      String(project.ProjectName || "").toLowerCase().includes(value) ||
      String(project.Customer || "").toLowerCase().includes(value)
    );
  }, [projects, search]);

  function currentUser() {
    return user?.username || user?.AD_USERNAME || user?.displayName || user?.email || "Current User";
  }

  function money(value) {
    return Number(value || 0).toLocaleString(undefined, {
      style: "currency",
      currency: "USD"
    });
  }

  function date(value) {
    if (!value) return "—";
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString();
  }

  function progress(project) {
    const total = Number(project.LineCount || 0);
    const received = Number(project.ReceivedLineCount || 0);
    return total ? Math.round((received / total) * 100) : 0;
  }

  async function loadPage() {
    try {
      setLoading(true);
      setError("");

      const [dashboardRes, projectsRes] = await Promise.all([
        api.get("/api/warehouse/dashboard"),
        api.get("/api/warehouse/projects")
      ]);

      setDashboard(dashboardRes.data || {});
      setProjects(Array.isArray(projectsRes.data) ? projectsRes.data : []);
    } catch (err) {
      console.error("Failed to load warehouse operations:", err);
      setError(err.response?.data?.error || err.response?.data?.message || "Failed to load warehouse operations.");
    } finally {
      setLoading(false);
    }
  }

  function updateForm(field, value) {
    setForm(prev => ({
      ...prev,
      [field]: value
    }));
  }

  async function createProject() {
    if (!form.projectNumber.trim() || !form.projectName.trim()) {
      setError("Project number and project name are required.");
      return;
    }

    try {
      setSaving(true);
      setError("");

      const res = await api.post("/api/warehouse/projects", {
        ...form,
        createdBy: currentUser()
      });

      setCreateOpen(false);
      setForm({
        projectNumber: "",
        projectName: "",
        customer: "",
        awardDate: "",
        dueDate: "",
        notes: ""
      });

      navigate(`/operations/projects/${res.data.ProjectId}`);
    } catch (err) {
      console.error("Failed to create project:", err);
      setError(err.response?.data?.error || err.response?.data?.message || "Failed to create project.");
    } finally {
      setSaving(false);
    }
  }

  const receivedPercent = Number(dashboard.TotalLines || 0)
    ? Math.round((Number(dashboard.ReceivedLines || 0) / Number(dashboard.TotalLines || 0)) * 100)
    : 0;

  return (
    <div className="warehouse-page">
      <div className="warehouse-shell">
        <header className="wo-hero">
          <div>
            <span className="wo-eyebrow">Warehouse Operations</span>
            <h1>Project Material Control</h1>
            <p>
              Create projects, import rack and fab shop material lists, bulk-enter items, track ordering,
              receive material, and monitor completion.
            </p>
          </div>

          <button type="button" className="wo-primary-button" onClick={() => setCreateOpen(true)}>
            New Project
          </button>
        </header>

        {error && <div className="wo-error">{error}</div>}

        <section className="wo-dashboard-grid">
          <article>
            <span>Projects</span>
            <strong>{dashboard.TotalProjects || 0}</strong>
            <small>{dashboard.TotalLists || 0} material lists</small>
          </article>

          <article>
            <span>Line Items</span>
            <strong>{dashboard.TotalLines || 0}</strong>
            <small>{dashboard.InProcessLines || 0} in process</small>
          </article>

          <article>
            <span>Received</span>
            <strong>{receivedPercent}%</strong>
            <small>{dashboard.ReceivedLines || 0} received</small>
          </article>

          <article>
            <span>On Order</span>
            <strong>{dashboard.OnOrderLines || 0}</strong>
            <small>{dashboard.PartialLines || 0} partial</small>
          </article>

          <article>
            <span>Total Cost</span>
            <strong>{money(dashboard.TotalCost)}</strong>
            <small>tracked material cost</small>
          </article>
        </section>

        <section className="wo-toolbar">
          <input
            value={search}
            onChange={event => setSearch(event.target.value)}
            placeholder="Search project number, project name, or customer..."
          />

          <button type="button" onClick={loadPage}>
            Refresh
          </button>
        </section>

        <section className="wo-project-grid">
          {loading ? (
            <div className="wo-empty">Loading projects...</div>
          ) : filteredProjects.length === 0 ? (
            <div className="wo-empty">
              No projects yet. Create a project to begin the material tracking workflow.
            </div>
          ) : (
            filteredProjects.map(project => {
              const pct = progress(project);

              return (
                <button
                  type="button"
                  key={project.ProjectId}
                  className="wo-project-card"
                  onClick={() => navigate(`/operations/projects/${project.ProjectId}`)}
                >
                  <div className="wo-card-top">
                    <span>{project.ProjectNumber}</span>
                    <em>{project.ProjectStatus || "ACTIVE"}</em>
                  </div>

                  <h2>{project.ProjectName}</h2>
                  <p>{project.Customer || "No customer listed"}</p>

                  <div className="wo-progress">
                    <i style={{ width: `${pct}%` }} />
                  </div>

                  <div className="wo-card-meta">
                    <span>{pct}% received</span>
                    <span>{project.ListCount || 0} lists</span>
                    <span>{project.LineCount || 0} lines</span>
                    <span>{project.ActionLineCount || 0} issues</span>
                    <span>Due {date(project.DueDate)}</span>
                  </div>
                </button>
              );
            })
          )}
        </section>

        {createOpen && (
          <div className="wo-modal-backdrop">
            <div className="wo-modal">
              <header>
                <div>
                  <h2>Create Project</h2>
                  <p>Start a new material tracking workspace.</p>
                </div>

                <button type="button" onClick={() => setCreateOpen(false)}>×</button>
              </header>

              <div className="wo-form-grid">
                <label>
                  Project Number
                  <input value={form.projectNumber} onChange={event => updateForm("projectNumber", event.target.value)} placeholder="OXX-6" />
                </label>

                <label>
                  Project Name
                  <input value={form.projectName} onChange={event => updateForm("projectName", event.target.value)} placeholder="Project name" />
                </label>

                <label>
                  Customer
                  <input value={form.customer} onChange={event => updateForm("customer", event.target.value)} placeholder="Customer" />
                </label>

                <label>
                  Award Date
                  <input type="date" value={form.awardDate} onChange={event => updateForm("awardDate", event.target.value)} />
                </label>

                <label>
                  Due Date
                  <input type="date" value={form.dueDate} onChange={event => updateForm("dueDate", event.target.value)} />
                </label>

                <label className="wide">
                  Notes
                  <textarea value={form.notes} onChange={event => updateForm("notes", event.target.value)} placeholder="Optional project notes" />
                </label>
              </div>

              <footer>
                <button type="button" onClick={() => setCreateOpen(false)}>Cancel</button>
                <button type="button" className="wo-primary-button" disabled={saving} onClick={createProject}>
                  {saving ? "Creating..." : "Create Project"}
                </button>
              </footer>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
