import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import api from "../../API/api.js";
import { useAuth } from "../../../Context/Context.jsx";
import "../../Design/WarehouseProjectMaterials.css"

export default function WarehouseProjectMaterials() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [projects, setProjects] = useState([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [createOpen, setCreateOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({ projectNumber: "", projectName: "", customer: "", awardDate: "", dueDate: "" });

  useEffect(() => { loadProjects(); }, []);

  const filteredProjects = useMemo(() => {
    const value = search.trim().toLowerCase();
    return projects.filter(project => {
      const matchesSearch = !value ||
        String(project.ProjectNumber || "").toLowerCase().includes(value) ||
        String(project.ProjectName || "").toLowerCase().includes(value) ||
        String(project.Customer || "").toLowerCase().includes(value);
      const matchesStatus = statusFilter === "ALL" || String(project.Status || "ACTIVE").toUpperCase() === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [projects, search, statusFilter]);

  const dashboard = useMemo(() => {
    const total = projects.length;
    const active = projects.filter(p => ["ACTIVE", "OPEN", "IN_PROGRESS"].includes(String(p.Status || "ACTIVE").toUpperCase())).length;
    const lines = projects.reduce((sum, p) => sum + Number(p.LineCount || 0), 0);
    const received = projects.reduce((sum, p) => sum + Number(p.ReceivedLineCount || 0), 0);
    const cost = projects.reduce((sum, p) => sum + Number(p.TotalCost || 0), 0);
    return { total, active, lines, received, cost, percent: lines ? Math.round((received / lines) * 100) : 0 };
  }, [projects]);

  function getCurrentUsername() { return user?.username || user?.AD_USERNAME || user?.displayName || user?.email || "Current User"; }
  function formatDate(value) { if (!value) return "—"; const d = new Date(value); return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString(); }
  function formatCurrency(value) { return Number(value || 0).toLocaleString(undefined, { style: "currency", currency: "USD" }); }
  function projectProgress(project) { const total = Number(project.LineCount || 0); const received = Number(project.ReceivedLineCount || 0); return total ? Math.round((received / total) * 100) : 0; }
  function updateForm(field, value) { setForm(prev => ({ ...prev, [field]: value })); }

  async function loadProjects() {
    try {
      setLoading(true); setError("");
      const res = await api.get("/api/warehouse/project-materials/projects");
      setProjects(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error("Failed to load project materials:", err);
      setError(err.response?.data?.error || err.response?.data?.message || "Failed to load project materials.");
    } finally { setLoading(false); }
  }

  async function createProject() {
    if (!form.projectNumber.trim() || !form.projectName.trim()) { setError("Project number and project name are required."); return; }
    try {
      setSaving(true); setError("");
      const res = await api.post("/api/warehouse/project-materials/projects", { ...form, createdBy: getCurrentUsername() });
      setCreateOpen(false);
      setForm({ projectNumber: "", projectName: "", customer: "", awardDate: "", dueDate: "" });
      await loadProjects();
      navigate(`/operations/project-materials/${res.data.ProjectId}`);
    } catch (err) {
      console.error("Failed to create project:", err);
      setError(err.response?.data?.error || err.response?.data?.message || "Failed to create project.");
    } finally { setSaving(false); }
  }

  return (
    <div className="pm-page"><div className="pm-shell">
      <header className="pm-hero">
        <div className="pm-hero-left">
          <button type="button" className="pm-back-button" onClick={() => navigate("/operations")}>← Warehouse</button>
          <div><p className="pm-eyebrow">Warehouse Operations</p><h1>Project Materials</h1><p className="pm-hero-text">Track rack lists, fab shop lists, ordering, receiving, and project completion.</p></div>
        </div>
        <button type="button" className="pm-primary-button" onClick={() => setCreateOpen(true)}>New Project</button>
      </header>
      {error && <div className="pm-error">{error}</div>}
      <section className="pm-dashboard-grid">
        <div className="pm-stat-card"><span>Projects</span><strong>{dashboard.total}</strong><small>{dashboard.active} active</small></div>
        <div className="pm-stat-card"><span>Material Lines</span><strong>{dashboard.lines}</strong><small>{dashboard.received} received</small></div>
        <div className="pm-stat-card"><span>Overall Received</span><strong>{dashboard.percent}%</strong><small>across all projects</small></div>
        <div className="pm-stat-card"><span>Total Cost</span><strong>{formatCurrency(dashboard.cost)}</strong><small>from project lines</small></div>
      </section>
      <section className="pm-toolbar-card">
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search project number, name, or customer..." />
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}><option value="ALL">All statuses</option><option value="ACTIVE">Active</option><option value="OPEN">Open</option><option value="IN_PROGRESS">In Progress</option><option value="COMPLETE">Complete</option><option value="CANCELLED">Cancelled</option></select>
      </section>
      <section className="pm-project-grid">
        {loading ? <div className="pm-empty">Loading projects...</div> : filteredProjects.length === 0 ? <div className="pm-empty">No project material projects found.</div> : filteredProjects.map(project => {
          const progress = projectProgress(project);
          return <button type="button" key={project.ProjectId} className="pm-project-card" onClick={() => navigate(`/operations/project-materials/${project.ProjectId}`)}>
            <div className="pm-project-card-header"><div><span className="pm-project-number">{project.ProjectNumber}</span><h2>{project.ProjectName}</h2></div><span className="pm-status">{project.Status || "ACTIVE"}</span></div>
            <p>{project.Customer || "No customer listed"}</p>
            <div className="pm-progress-row"><div className="pm-progress-bar"><span style={{ width: `${progress}%` }} /></div><small>{progress}% received</small></div>
            <div className="pm-project-meta"><span>{project.ListCount || 0} lists</span><span>{project.LineCount || 0} lines</span><span>{formatCurrency(project.TotalCost)}</span><span>Due {formatDate(project.DueDate)}</span></div>
          </button>;
        })}
      </section>
      {createOpen && <div className="pm-modal-backdrop"><div className="pm-modal">
        <div className="pm-modal-header"><div><h2>Create Project</h2><p>Start a project workspace for rack and fab shop material tracking.</p></div><button type="button" onClick={() => setCreateOpen(false)}>×</button></div>
        <div className="pm-form-grid">
          <label>Project Number<input value={form.projectNumber} onChange={e => updateForm("projectNumber", e.target.value)} placeholder="OXX-6" /></label>
          <label>Project Name<input value={form.projectName} onChange={e => updateForm("projectName", e.target.value)} placeholder="Project name" /></label>
          <label>Customer<input value={form.customer} onChange={e => updateForm("customer", e.target.value)} placeholder="Customer" /></label>
          <label>Award Date<input type="date" value={form.awardDate} onChange={e => updateForm("awardDate", e.target.value)} /></label>
          <label>Due Date<input type="date" value={form.dueDate} onChange={e => updateForm("dueDate", e.target.value)} /></label>
        </div>
        <div className="pm-modal-actions"><button type="button" onClick={() => setCreateOpen(false)}>Cancel</button><button type="button" className="pm-primary-button" disabled={saving} onClick={createProject}>{saving ? "Creating..." : "Create Project"}</button></div>
      </div></div>}
    </div></div>
  );
}
