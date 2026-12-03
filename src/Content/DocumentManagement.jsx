import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ChevronRight,
  FolderInput,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderOpen,
  House,
  Info,
  LayoutGrid,
  List,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import api from "../API/api.js";
import { useAuth } from "../../Context/Context.jsx";
import "../Design/DocumentManagement.css";

function DocumentManagement() {
  const [folders, setFolders] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [selectedFolder, setSelectedFolder] = useState(null);
  const [selectedDocument, setSelectedDocument] = useState(null);
  const [expandedFolders, setExpandedFolders] = useState(new Set());
  const [search, setSearch] = useState("");
  const [folderName, setFolderName] = useState("");
  const [showFolderForm, setShowFolderForm] = useState(false);
  const [editingFolder, setEditingFolder] = useState(null);
  const [editingFolderName, setEditingFolderName] = useState("");
  const [showUploadForm, setShowUploadForm] = useState(false);
  const [uploadFile, setUploadFile] = useState(null);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [uploadProgress, setUploadProgress] = useState(0);
  const [editingDocument, setEditingDocument] = useState(null);
  const [documentName, setDocumentName] = useState("");
  const [documentAuthor, setDocumentAuthor] = useState("");
  const [replaceDocument, setReplaceDocument] = useState(null);
  const [replaceFile, setReplaceFile] = useState(null);
  const [replaceBusy, setReplaceBusy] = useState(false);
  const [replaceError, setReplaceError] = useState("");
  const [recycleOpen, setRecycleOpen] = useState(false);
  const [recycleContents, setRecycleContents] = useState({folders:[],documents:[]});
  const [previewOpen, setPreviewOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [viewMode, setViewMode] = useState("list");
  const [actionMenu, setActionMenu] = useState(null);
  const [movingItem, setMovingItem] = useState(null); // {type: "file"|"folder", item}
  const [moveDestination, setMoveDestination] = useState("");
  const [moveBusy, setMoveBusy] = useState(false);
  const [fileSort, setFileSort] = useState("asc");
  const actionMenuRef = useRef(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [filesLoading, setFilesLoading] = useState(false);
  const latestRequest = useRef(0);
  const { hasPermission, user } = useAuth();
  useEffect(() => {
    loadFolders();
  }, []);
  useEffect(()=> {
    if (user && !hasPermission("dms.view")) {
      window.location.href = "/";
    }
  },[user])
  useEffect(() => {
    if (!selectedFolder?.Id && !search.trim()) return;
    const requestId = ++latestRequest.current;
    const timer = setTimeout(async () => {
      try {
        setFilesLoading(true);
        const query = search.trim();
        const response = query
          ? await api.get("/api/dms/documents/search", { params: { q: query } })
          : await api.get(`/api/dms/folders/${selectedFolder.Id}/documents`);
        if (requestId !== latestRequest.current) return;
        setDocuments(Array.isArray(response.data) ? response.data : []);
        setSelectedDocument(null);
        setDetailsOpen(false);
        setActionMenu(null);
      } catch (err) {
        if (requestId !== latestRequest.current) return;
        console.error(err);
        setDocuments([]);
        setMessage(err.response?.data?.error || "Unable to load documents.");
      } finally {
        if (requestId === latestRequest.current) setFilesLoading(false);
      }
    }, search.trim() ? 300 : 0);
    return () => {
      clearTimeout(timer);
      ++latestRequest.current;
    };
  }, [selectedFolder?.Id, search]);
  async function loadFolders() {
    try {
      const res = await api.get("/api/dms/folders");
      const data = res.data || [];
      setFolders(data);
      if (!selectedFolder && data.length > 0) {
        const root = data.find(folder => folder.LogicalPath === "/") || data[0];
        setSelectedFolder(root);
        setExpandedFolders(prev => new Set([...prev, root.Id]));
      }
    }
    catch (err) {
      console.error(err);
      setMessage("Failed to load folders.");
    }
  }
  async function loadDocuments(folderId) {
    const requestId = ++latestRequest.current;
    try {
      const res = await api.get(`/api/dms/folders/${folderId}/documents`);
      if (requestId !== latestRequest.current)
        return;
      setDocuments(res.data || []);
      setSelectedDocument(null);
      setDetailsOpen(false);
      setPreviewOpen(false);
    }
    catch (err) {
      console.error(err);
      setMessage("Failed to load documents.");
    }
  }
  async function searchDocuments(value) {
    try {
      const res = await api.get("/api/dms/documents/search", {
        params: { q: value }
      });
      setDocuments(res.data || []);
      setSelectedDocument(null);
    }
    catch (err) {
      console.error(err);
      setMessage("Search failed.");
    }
  }
  async function createFolder(e) {
    e.preventDefault();
    if (!hasPermission("dms.upload"))
      return;
    const cleanName = folderName.trim();
    if (!cleanName) {
      setMessage("Folder name is required.");
      return;
    }
    if (!selectedFolder?.Id) {
      setMessage("Select a parent folder first.");
      return;
    }
    try {
      const res = await api.post("/api/dms/folders", {
        name: cleanName,
        parentId: selectedFolder.Id
      });
      setMessage("Folder created.");
      setFolderName("");
      setShowFolderForm(false);
      await loadFolders();
      setSelectedFolder(res.data);
      setExpandedFolders(prev => new Set([...prev, selectedFolder.Id]));
    }
    catch (err) {
      console.error(err);
      setMessage(err.response?.data?.error || "Failed to create folder.");
    }
  }
  async function updateFolder(e) {
    e.preventDefault();
    if (!editingFolder)
      return;
    const cleanName = editingFolderName.trim();
    if (!cleanName) {
      setMessage("Folder name is required.");
      return;
    }
    try {
      const res = await api.put(`/api/dms/folders/${editingFolder.Id}`, {
        name: cleanName
      });
      setMessage("Folder updated.");
      setEditingFolder(null);
      setEditingFolderName("");
      await loadFolders();
      setSelectedFolder(res.data);
    }
    catch (err) {
      console.error(err);
      setMessage(err.response?.data?.error || "Failed to update folder.");
    }
  }
  async function deleteFolder(folder) {
    if (!folder || folder.LogicalPath === "/") {
      setMessage("Root folder cannot be deleted.");
      return;
    }
    const ok = window.confirm(`Move folder "${folder.Name}" and its contents to the recycle bin?`);
    if (!ok)
      return;
    try {
      await api.delete(`/api/dms/folders/${folder.Id}`);
      setMessage("Folder moved to recycle bin.");
      setSelectedDocument(null);
      await loadFolders();
      setSelectedFolder(folders.find(item => item.LogicalPath === "/") || null);
    }
    catch (err) {
      console.error(err);
      setMessage(err.response?.data?.error || "Failed to delete folder.");
    }
  }
  async function uploadDocument(e) {
    e.preventDefault();
    if (uploadBusy) return;
    setUploadError("");
    if (!hasPermission("dms.upload")) {
      setUploadError("You do not have permission to upload documents (dms.upload).");
      return;
    }
    if (!selectedFolder?.Id) {
      setUploadError("Select a destination folder before uploading.");
      return;
    }
    if (!uploadFile) {
      setUploadError("Choose a document to upload.");
      return;
    }
    if (!/\.(pdf|doc|docx|xls|xlsx|txt)$/i.test(uploadFile.name)) {
      setUploadError("Unsupported file type. Choose a PDF, Word, Excel, or text file.");
      return;
    }
    if (uploadFile.size > 50 * 1024 * 1024) {
      setUploadError("File is larger than the 50 MB upload limit.");
      return;
    }
    setUploadBusy(true);
    setUploadProgress(0);
    try {
      const formData = new FormData();
      formData.append("file", uploadFile);
      formData.append("folderId", String(selectedFolder.Id));
      await api.post("/api/dms/documents/upload", formData, {
        onUploadProgress: ({ loaded, total }) => {
          if (total) setUploadProgress(Math.min(99, Math.round(loaded * 100 / total)));
        }
      });
      setUploadProgress(100);
      setMessage(`Document "${uploadFile.name}" uploaded successfully.`);
      setUploadFile(null);
      setShowUploadForm(false);
      // Refresh after closing the dialog. A failed refresh must not report a failed upload.
      try { await loadDocuments(selectedFolder.Id); }
      catch (refreshError) { console.error('DMS refresh after upload failed', refreshError); }
    } catch (err) {
      console.error("DMS upload failed", err);
      const status = err.response?.status;
      const details = err.response?.data?.message || err.response?.data?.error;
      setUploadError(status === 413
        ? "The server rejected the file as too large. Ask IT to check the Nginx upload limit."
        : status === 401 ? "Your session expired. Sign in and try again."
        : status === 403 ? "You do not have permission to upload documents (dms.upload)."
        : status === 409 ? (details || "A file with that name already exists in this folder.")
        : details || (err.response ? `Upload failed (HTTP ${status}).` : "Upload failed: could not contact the server."));
    } finally {
      setUploadBusy(false);
    }
  }
  async function updateDocument(e) {
    e.preventDefault();
    if (!editingDocument)
      return;
    try {
      const res = await api.put(`/api/dms/documents/${editingDocument.Id}`, {
        originalName: documentName.trim(),
        author: documentAuthor.trim()
      });
      setMessage("Document updated.");
      setEditingDocument(null);
      setDocuments(prev => prev.map(doc => (doc.Id === res.data.Id ? res.data : doc)));
      setSelectedDocument(res.data);
    }
    catch (err) {
      console.error(err);
      setMessage(err.response?.data?.error || "Failed to update document.");
    }
  }
  async function deleteDocument(doc) {
    const ok = window.confirm(`Move "${doc.OriginalName}" to the recycle bin?`);
    if (!ok)
      return;
    try {
      await api.delete(`/api/dms/documents/${doc.Id}`);
      setMessage("Document moved to recycle bin.");
      setSelectedDocument(null);
      if (search.trim()) {
        await searchDocuments(search.trim());
      }
      else if (selectedFolder?.Id) {
        await loadDocuments(selectedFolder.Id);
      }
    }
    catch (err) {
      console.error(err);
      setMessage(err.response?.data?.error || "Failed to delete document.");
    }
  }
  async function replaceSelectedDocument(e) {
    e.preventDefault();
    if (replaceBusy) return;
    setReplaceError("");
    if (!hasPermission("dms.edit")) {
      setReplaceError("You do not have permission to replace files (dms.edit).");
      return;
    }
    if (!replaceDocument || !replaceFile) {
      setReplaceError("Choose a replacement file.");
      return;
    }
    if (replaceFile.size > 50 * 1024 * 1024) {
      setReplaceError("File is larger than the 50 MB upload limit.");
      return;
    }
    setReplaceBusy(true);
    try {
      const formData = new FormData();
      formData.append("file", replaceFile);
      const res = await api.post(`/api/dms/documents/${replaceDocument.Id}/replace`, formData);
      setMessage("Document replaced. The original UUID was preserved; the prior version is archived.");
      setReplaceDocument(null);
      setReplaceFile(null);
      setDocuments(prev => prev.map(doc => (doc.Id === res.data.Id ? res.data : doc)));
      setSelectedDocument(res.data);
    } catch (err) {
      console.error("DMS replacement failed", err);
      const status = err.response?.status;
      setReplaceError(status === 413
        ? "The server rejected the file as too large. Ask IT to check the Nginx upload limit."
        : status === 401 ? "Your session expired. Sign in again."
        : status === 403 ? "You do not have permission to replace files (dms.edit)."
        : err.response?.data?.message || err.response?.data?.error || "Replacement failed. Please try again.");
    } finally {
      setReplaceBusy(false);
    }
  }
  function compareFolderNames(a, b) {
    return (a.Name || '').localeCompare(b.Name || '', undefined, { sensitivity: 'base', numeric: true });
  }
  const sortedDocuments = useMemo(() => [...documents].sort((a,b) =>
    (fileSort === 'asc' ? 1 : -1) * (a.OriginalName || '').localeCompare(b.OriginalName || '', undefined, { sensitivity:'base', numeric:true })
  ), [documents, fileSort]);
  async function openRecycle() {
    try {
      const response=await api.get('/api/dms/recycle');
      setRecycleContents(response.data || {folders:[],documents:[]});
      setRecycleOpen(true);
    } catch(e) {setMessage(e.response?.data?.message || 'Could not load recycle bin.');}
  }
  async function restoreItem(type,id) {
    try {
      await api.post(`/api/dms/recycle/${type}/${id}/restore`);
      setMessage('Item restored.');
      const response=await api.get('/api/dms/recycle');
      setRecycleContents(response.data || {folders:[],documents:[]});
      await loadFolders();
      if(selectedFolder?.Id) await loadDocuments(selectedFolder.Id);
    } catch(e) {setMessage(e.response?.data?.message || 'Restore failed.');}
  }
  const folderTree = useMemo(() => {
    const map = new Map();
    folders.forEach(folder => {
      map.set(folder.Id, { ...folder, children: [] });
    });
    const roots = [];
    map.forEach(folder => {
      if (folder.ParentId && map.has(folder.ParentId)) {
        map.get(folder.ParentId).children.push(folder);
      }
      else {
        roots.push(folder);
      }
    });
    function sortTree(nodes) {
      nodes.sort(compareFolderNames);
      nodes.forEach(node => sortTree(node.children));
    }
    sortTree(roots);
    return roots;
  }, [folders]);
  function toggleFolder(folderId) {
    setExpandedFolders(prev => {
      const next = new Set(prev);
      if (next.has(folderId)) {
        next.delete(folderId);
      }
      else {
        next.add(folderId);
      }
      return next;
    });
  }
  function selectFolder(folder) {
    setSearch("");
    setSelectedFolder(folder);
    setSelectedDocument(null);
    setDetailsOpen(false);
    setActionMenu(null);
    if (folder.children?.length > 0) {
      setExpandedFolders(prev => new Set([...prev, folder.Id]));
    }
  }
  function openEditFolder(folder) {
    setEditingFolder(folder);
    setEditingFolderName(folder.Name);
  }
  function openEditDocument(doc) {
    setEditingDocument(doc);
    setDocumentName(doc.OriginalName || "");
    setDocumentAuthor(doc.Author || "");
  }
  function formatBytes(bytes) {
    if (!bytes && bytes !== 0)
      return "—";
    const sizes = ["B", "KB", "MB", "GB"];
    let value = Number(bytes);
    let index = 0;
    while (value >= 1024 && index < sizes.length - 1) {
      value /= 1024;
      index++;
    }
    return `${value.toFixed(index === 0 ? 0 : 1)} ${sizes[index]}`;
  }
  function formatDate(date) {
    if (!date)
      return "—";
    return new Date(date).toLocaleString();
  }

  const childFolders = useMemo(() => folders
    .filter(folder => selectedFolder && folder.ParentId === selectedFolder.Id)
    .sort(compareFolderNames), [folders, selectedFolder]);
  const breadcrumbs = useMemo(() => {
    const byId = new Map(folders.map(folder => [folder.Id, folder]));
    const path = [];
    const seen = new Set();
    let node = selectedFolder;
    while (node && !seen.has(node.Id)) {
      seen.add(node.Id);
      path.unshift(node);
      node = byId.get(node.ParentId);
    }
    return path;
  }, [folders, selectedFolder]);
  const canUpload = hasPermission("dms.upload");
  const canEdit = hasPermission("dms.edit");
  const canDelete = hasPermission("dms.delete");
  function openMove(type, item) {
    setMovingItem({ type, item });
    setMoveDestination("");
    setActionMenu(null);
  }

  async function submitMove(e) {
    e.preventDefault();
    if (!movingItem || !moveDestination || moveBusy || !canEdit) return;
    setMoveBusy(true);
    try {
      const { type, item } = movingItem;
      await api.put(`/api/dms/${type === "file" ? "documents" : "folders"}/${item.Id}/move`, {
        destinationFolderId: Number(moveDestination)
      });
      setMovingItem(null);
      setMessage(type === "file" ? "Document moved." : "Folder moved.");
      await loadFolders();
      if (type === "folder" && selectedFolder?.Id === item.Id) {
        const updated = await api.get("/api/dms/folders");
        setSelectedFolder(updated.data.find(f => f.Id === item.Id) || null);
      }
      if (search.trim()) await searchDocuments(search.trim());
      else if (selectedFolder?.Id) await loadDocuments(selectedFolder.Id);
    } catch (err) {
      setMessage(err.response?.data?.message || "Move failed.");
    } finally { setMoveBusy(false); }
  }



  const isPDF = (doc) => doc?.MimeType === "application/pdf" || /\.pdf$/i.test(doc?.OriginalName || "");

  function documentIcon(doc) {
    return /\.(xls|xlsx|csv)$/i.test(doc?.OriginalName || "") ? FileSpreadsheet : FileText;
  }

  function documentTone(doc) {
    const filename = doc?.OriginalName || "";
    if (/\.(xls|xlsx|csv)$/i.test(filename)) return "dmse-type-sheet";
    if (/\.pdf$/i.test(filename)) return "dmse-type-pdf";
    if (/\.(doc|docx)$/i.test(filename)) return "dmse-type-word";
    return "dmse-type-default";
  }

  function openDocument(doc) {
    setSelectedDocument(doc);
    setDetailsOpen(true);
    setActionMenu(null);
  }
  function renderSidebarNode(folder, depth = 0) {
    const children = (folder.children || []);
    const expanded = expandedFolders.has(folder.Id);
    const active = selectedFolder?.Id === folder.Id;
    return (<div key={folder.Id}>
    <div className={`dmse-nav-line ${active ? "selected" : ""}`} style={{ paddingLeft: `${8 + depth * 14}px` }}>
      <button className="dmse-tree-toggle" type="button" disabled={!children.length} aria-label={expanded ? "Collapse folder" : "Expand folder"} onClick={() => toggleFolder(folder.Id)}>
      {children.length > 0 && <ChevronRight size={14} className={expanded ? "rotated" : ""}/>}
      </button>
      <button type="button" className="dmse-nav-folder" onClick={() => selectFolder(folder)}>
      {folder.LogicalPath === "/" ? <House className="dmse-folder-icon dmse-root-icon" size={17}/> : expanded ? <FolderOpen className="dmse-folder-icon" size={17}/> : <Folder className="dmse-folder-icon" size={17}/>}
      <span title={folder.LogicalPath === "/" ? "All files" : folder.Name}>{folder.LogicalPath === "/" ? "All files" : folder.Name}</span>
      </button>
    </div>
    {expanded && children.map(child => renderSidebarNode(child, depth + 1))}
    </div>);
  }

  function toggleActionMenu(event, doc) {
    if (actionMenu?.id === doc.Id) {
      setActionMenu(null);
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();
    const menuWidth = 196;
    const actionCount = 2 + Number(isPDF(doc)) + (canEdit ? 3 : 0) + Number(canDelete);
    const menuHeight = actionCount * 36 + 12;
    const gap = 6;
    const left = Math.max(8, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 8));
    const top = rect.bottom + menuHeight + gap > window.innerHeight
      ? Math.max(8, rect.top - menuHeight - gap)
      : rect.bottom + gap;

    setActionMenu({ id: doc.Id, left, top });
  }

  useEffect(() => {
    if (!actionMenu) return;

    function handleOutsideClick(event) {
      if (actionMenuRef.current?.contains(event.target)) return;
      if (event.target.closest?.('.dmse-ellipsis')) return;
      setActionMenu(null);
    }

    function handleEscape(event) {
      if (event.key === 'Escape') setActionMenu(null);
    }

    document.addEventListener('pointerdown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);

    return () => {
      document.removeEventListener('pointerdown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [actionMenu]);

  return (
    <>
    {user && hasPermission("dms.view") ? (
       <main className="dms-page dmse-page">
      <section className="dmse-shell">
        {message && (
          <div role="status" className="dmse-notice">
            <Info size={16} />
            <span>{message}</span>
            <button type="button" aria-label="Dismiss message" onClick={() => setMessage("")}>
              <X size={15} />
            </button>
          </div>
          )}
          <div className="dmse-main">
            <aside className="dmse-sidebar">
              <span className="dmse-side-label">LIBRARY</span>
                {canDelete && <button type="button" className="dmse-recycle-link" onClick={openRecycle}><Trash2 size={15}/> Recycle Bin</button>}
              <div className="dmse-tree">
                {folderTree.map((folder) => renderSidebarNode(folder))}
              </div>
            </aside>
            <section className="dmse-workspace">
              <div className="dmse-toolbar">
                <div className="dmse-searchbox">
                  <Search size={18} />
                  <input
                    aria-label="Search documents"
                    placeholder="Search all documents..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                  {search && (
                    <button type="button" aria-label="Clear search" onClick={() => setSearch("")}>
                      <X size={15} />
                    </button>
                  )}
                </div>
                {canUpload && (
                  <div className="dmse-toolbar-actions">
                    <button
                      type="button"
                      className="dmse-outline"
                      disabled={!selectedFolder}
                      onClick={() => setShowFolderForm(true)}
                    >
                      <Plus size={17} />
                      <span>New folder</span>
                    </button>
                    <button
                      type="button"
                      className="dmse-primary"
                      disabled={!selectedFolder}
                      onClick={() => { setUploadError(""); setUploadProgress(0); setUploadFile(null); setShowUploadForm(true); }}
                    >
                      <Upload size={17} />
                      <span>Upload file</span>
                    </button>
                  </div>
                )}
                <div className="dmse-view-switch" role="group" aria-label="File view">
                  <button
                    type="button"
                    title="List view"
                    aria-pressed={viewMode === "list"}
                    className={viewMode === "list" ? "active" : ""}
                    onClick={() => setViewMode("list")}
                  >
                    <List size={18} />
                  </button>
                  <button
                    type="button"
                    title="Grid view"
                    aria-pressed={viewMode === "grid"}
                    className={viewMode === "grid" ? "active" : ""}
                    onClick={() => setViewMode("grid")}
                  >
                    <LayoutGrid size={18} />
                  </button>
                </div>
              </div>

              <div className="dmse-breadcrumb" aria-label="Folder path">
                {search.trim() ? (
                  <>
                    <Search size={15} />
                    <span>Search results</span>
                  </>
                ) : (
                  breadcrumbs.map((folder, index) => (
                    <span key={folder.Id} className="dmse-crumb">
                      <button type="button" onClick={() => selectFolder(folder)}>
                        {folder.LogicalPath === "/" ? "All files" : folder.Name}
                      </button>
                      {index !== breadcrumbs.length - 1 && <ChevronRight size={14} />}
                    </span>
                  ))
                )}
              </div>

              <div className="dmse-results" onScroll={() => setActionMenu(null)}>
                {!search.trim() && selectedFolder?.LogicalPath !== "/" && (canEdit || canDelete) && (
                  <div className="dmse-folder-tools">
                    <span><Folder size={15} /> Current folder</span>
                    {canEdit && (
                      <button type="button" onClick={() => openEditFolder(selectedFolder)}>
                        <Pencil size={14} /> Rename
                      </button>
                    )}
                    {canEdit && (
                      <button type="button" onClick={() => openMove("folder", selectedFolder)}>
                        <FolderInput size={14} /> Move
                      </button>
                    )}
                    {canDelete && (
                      <button type="button" className="danger" onClick={() => deleteFolder(selectedFolder)}>
                        <Trash2 size={14} /> Delete
                      </button>
                    )}
                  </div>
                )}

                {!search.trim() && childFolders.length > 0 && (
                  <section className="dmse-folder-section">
                    <div className="dmse-section-heading">
                      <h2>Folders</h2>
                      <span>{childFolders.length}</span>
                    </div>
                    <div className="dmse-folder-grid">
                      {childFolders.map((folder, index) => (
                        <div key={folder.Id} className="dmse-folder-item">
                          <button type="button" className="dmse-folder-tile" onClick={() => selectFolder(folder)}>
                            <Folder className="dmse-folder-icon" size={23} />
                            <span title={folder.Name}>{folder.Name}</span>
                            <ChevronRight size={16} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                <section className="dmse-files">
                  <div className="dmse-section-heading">
                    <h2>{search.trim() ? "Search results" : "Files"}</h2>
                    <span>{documents.length} items</span>
                    <label className="dmse-sort-control">Sort files
                      <select aria-label="Sort files" value={fileSort} onChange={e => setFileSort(e.target.value)}>
                        <option value="asc">Name A–Z</option>
                        <option value="desc">Name Z–A</option>
                      </select>
                    </label>
                  </div>

                  {filesLoading ? (
                    <div className="dmse-empty">
                      <RefreshCw className="dmse-loading-icon" size={28} />
                      <strong>Loading documents</strong>
                      <p>Retrieving files from the library…</p>
                    </div>
                  ) : documents.length === 0 ? (
                    <div className="dmse-empty">
                      <FileText size={28} />
                      <strong>No documents found</strong>
                      <p>{search.trim() ? "Try different search terms." : "This folder has no documents yet."}</p>
                    </div>
                  ) : viewMode === "list" ? (
                    <div className="dmse-table-scroll">
                      <table className="dmse-file-table">
                        <thead>
                          <tr>
                            <th>Name</th>
                            <th>Size</th>
                            <th>Author</th>
                            <th>Updated / created</th>
                            <th aria-label="Actions" />
                          </tr>
                        </thead>
                        <tbody>
                          {sortedDocuments.map((doc, index) => {
                            const Icon = documentIcon(doc);
                            return (
                              <tr key={doc.Id} className={selectedDocument?.Id === doc.Id ? "selected" : ""}>
                                <td>
                                  <button type="button" className="dmse-file-name" onClick={() => openDocument(doc)}>
                                    <span className={`dmse-file-icon ${documentTone(doc)}`}>
                                      <Icon size={19} />
                                    </span>
                                    <span>
                                      <strong>{doc.OriginalName}</strong>
                                      <small>{doc.Extension || "Document"}</small>
                                    </span>
                                  </button>
                                </td>
                                <td>{formatBytes(doc.SizeBytes)}</td>
                                <td>{doc.Author || "—"}</td>
                                <td>{formatDate(doc.UpdatedAt || doc.CreatedAt)}</td>
                                <td className="dmse-menu-cell">
                                  <button
                                    type="button"
                                    className="dmse-ellipsis"
                                    aria-label={`Actions for ${doc.OriginalName}`}
                                    onClick={(event) => toggleActionMenu(event, doc)}
                                  >
                                    <MoreHorizontal size={19} />
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="dmse-file-grid">
                      {sortedDocuments.map((doc) => {
                        const Icon = documentIcon(doc);
                        return (
                          <div key={doc.Id} className="dmse-file-grid-item">
                            <button type="button" className={`dmse-file-tile ${documentTone(doc)}`} onClick={() => openDocument(doc)}>
                              <Icon size={30} />
                              <strong title={doc.OriginalName}>{doc.OriginalName}</strong>
                              <small>{formatBytes(doc.SizeBytes)} · {doc.Extension || "File"}</small>
                            </button>
                            {canEdit && !search.trim() && <div className="dmse-move-buttons">

                              <button type="button" aria-label={`Move ${doc.OriginalName} to another folder`} onClick={() => openMove("file",doc)}><FolderInput size={14}/></button>
                            </div>}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              </div>
            </section>

            {detailsOpen && selectedDocument && (
              <aside className="dmse-details">
                <div className="dmse-detail-top">
                  <h2>File details</h2>
                  <button type="button" aria-label="Close details" onClick={() => setDetailsOpen(false)}>
                    <X size={18} />
                  </button>
                </div>
                <div className="dmse-detail-file">
                  <FileText size={34} />
                  <strong>{selectedDocument.OriginalName}</strong>
                  <span>{formatBytes(selectedDocument.SizeBytes)}</span>
                </div>
                <div className="dmse-detail-actions">
                  {isPDF(selectedDocument) && (
                    <button type="button" onClick={() => setPreviewOpen(true)}>
                      <Eye size={16} /> Preview
                    </button>
                  )}
                  <a href={`/api/dms/documents/${selectedDocument.Id}/download`}>
                    <Download size={16} /> Download
                  </a>
                </div>
                <dl>
                  {[
                    ["Folder", selectedDocument.FolderPath],
                    ["Author", selectedDocument.Author],
                    ["File type", selectedDocument.MimeType],
                    ["Version", selectedDocument.VersionNumber],
                    ["Created", formatDate(selectedDocument.CreatedAt)],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value || "—"}</dd>
                    </div>
                  ))}
                </dl>
                {canEdit && (
                  <div className="dmse-detail-edit">
                    <button type="button" onClick={() => openEditDocument(selectedDocument)}>
                      <Pencil size={15} /> Edit metadata
                    </button>
                    <button type="button" onClick={() => openMove("file", selectedDocument)}><FolderInput size={15}/> Move file</button>
                    <button type="button" onClick={() => {
                      setReplaceError("");
                      setReplaceDocument(selectedDocument);
                      setReplaceFile(null);
                    }}><RefreshCw size={15} /> Replace file</button>
                  </div>
                )}
                {canDelete && (
                  <button className="dmse-delete" type="button" onClick={() => deleteDocument(selectedDocument)}>
                    <Trash2 size={15} /> Move to recycle bin
                  </button>
                )}
              </aside>
            )}
          </div>
        </section>


      {actionMenu && (() => {
        const doc = documents.find(item => item.Id === actionMenu.id);
        if (!doc) return null;

        return createPortal(
          <div
            ref={actionMenuRef}
            className="dmse-context-menu"
            role="menu"
            aria-label={`Actions for ${doc.OriginalName}`}
            style={{ top: actionMenu.top, left: actionMenu.left }}
          >
                                      <button type="button" onClick={() => openDocument(doc)}>
                                        <Info size={15} /> Details
                                      </button>
                                      {isPDF(doc) && (
                                        <button type="button" onClick={() => {
                                          setSelectedDocument(doc);
                                          setPreviewOpen(true);
                                          setActionMenu(null);
                                        }}>
                                          <Eye size={15} /> Preview PDF
                                        </button>
                                      )}
                                      <a href={`/api/dms/documents/${doc.Id}/download`} onClick={() => setActionMenu(null)}>
                                        <Download size={15} /> Download
                                      </a>
                                      {canEdit && (
                                        <>
                                          <button type="button" onClick={() => {
                                            openEditDocument(doc);
                                            setActionMenu(null);
                                          }}><Pencil size={15} /> Edit metadata</button>
                                          <button type="button" onClick={() => openMove("file", doc)}><FolderInput size={15}/> Move file</button>
                                          <button type="button" onClick={() => {
                                            setReplaceError("");
                                            setReplaceDocument(doc);
                                            setReplaceFile(null);
                                            setActionMenu(null);
                                          }}><RefreshCw size={15} /> Replace file</button>
                                        </>
                                      )}
                                      {canDelete && (
                                        <button type="button" className="danger" onClick={() => {
                                          setActionMenu(null);
                                          deleteDocument(doc);
                                        }}><Trash2 size={15} /> Delete</button>
                                      )}

          </div>,
          document.body
        );
      })()}

      {recycleOpen && <div className="dms-modal-backdrop">
        <div className="dms-modal">
          <div className="dms-modal-header"><h2><Trash2 size={18}/> Recycle Bin</h2>
            <button type="button" aria-label="Close recycle bin" onClick={()=>setRecycleOpen(false)}><X size={18}/></button></div>
          <p className="dms-modal-note">Deleted items are kept separately by UUID. Restoring requires the original parent folder and an available name.</p>
          {[...recycleContents.folders.map(f=>({...f,_type:'folders',_label:f.Name,_place:f.LogicalPath})),
            ...recycleContents.documents.map(d=>({...d,_type:'documents',_label:d.OriginalName,_place:d.FolderPath}))]
            .sort((a,b)=>new Date(b.DeletedAt||0)-new Date(a.DeletedAt||0))
            .map(item=><div key={`${item._type}-${item.Id}`} className="dmse-recycle-row">
              <div><strong>{item._label}</strong><small>{item._place}</small></div>
              <button type="button" onClick={()=>restoreItem(item._type,item.Id)}>Restore</button>
            </div>)}
          {!recycleContents.folders.length && !recycleContents.documents.length && <p>Recycle bin is empty.</p>}
          <div className="dms-modal-actions"><button type="button" onClick={()=>setRecycleOpen(false)}>Close</button></div>
        </div>
      </div>}

      {movingItem && <div className="dms-modal-backdrop">
        <div className="dms-modal">
          <div className="dms-modal-header">
            <h2><FolderInput size={18}/> Move {movingItem.type === "file" ? "document" : "folder"}</h2>
            <button type="button" aria-label="Close" onClick={() => setMovingItem(null)}><X size={18}/></button>
          </div>
          <form onSubmit={submitMove}>
            <p className="dms-modal-note">Moving: <strong>{movingItem.item.OriginalName || movingItem.item.Name}</strong></p>
            <label>Destination folder
              <select required value={moveDestination} onChange={e => setMoveDestination(e.target.value)}>
                <option value="">Select destination...</option>
                {folders.filter(f => f.IsDeleted !== true && f.IsDeleted !== 1 && (
                  movingItem.type === "file"
                    ? f.Id !== movingItem.item.FolderId
                    : f.Id !== movingItem.item.Id && f.Id !== movingItem.item.ParentId &&
                      !f.LogicalPath.startsWith(movingItem.item.LogicalPath + "/")
                )).sort((a,b) => a.LogicalPath.localeCompare(b.LogicalPath)).map(f => (
                  <option key={f.Id} value={f.Id}>{f.LogicalPath === "/" ? "All files (root)" : f.LogicalPath}</option>
                ))}
              </select>
            </label>
            <div className="dms-modal-actions">
              <button type="button" onClick={() => setMovingItem(null)}>Cancel</button>
              <button type="submit" disabled={!moveDestination || moveBusy}>{moveBusy ? "Moving..." : "Move"}</button>
            </div>
          </form>
        </div>
      </div>}

      {showFolderForm && (<div className="dms-modal-backdrop">
          <div className="dms-modal">
            <div className="dms-modal-header">
              <h2>
                <Folder size={18}/>
                Create Folder
              </h2>
              <button type="button" onClick={() => setShowFolderForm(false)}><X size={18} aria-hidden="true"/></button>
            </div>

            <form onSubmit={createFolder}>
              <label>
                Parent Folder
                <input value={selectedFolder?.LogicalPath || "/"} disabled/>
              </label>

              <label>
                Folder Name
                <input value={folderName} onChange={e => setFolderName(e.target.value)} placeholder="Example: Contracts" autoFocus/>
              </label>

              <div className="dms-modal-actions">
                <button type="button" onClick={() => setShowFolderForm(false)}>Cancel</button>
                <button type="submit">Create Folder</button>
              </div>
            </form>
          </div>
        </div>)}

      {editingFolder && (<div className="dms-modal-backdrop">
          <div className="dms-modal">
            <div className="dms-modal-header">
              <h2>
                <Pencil size={17}/>
                Rename Folder
              </h2>
              <button type="button" onClick={() => setEditingFolder(null)}><X size={18} aria-hidden="true"/></button>
            </div>

            <form onSubmit={updateFolder}>
              <label>
                Folder Name
                <input value={editingFolderName} onChange={e => setEditingFolderName(e.target.value)} autoFocus/>
              </label>

              <div className="dms-modal-actions">
                <button type="button" onClick={() => setEditingFolder(null)}>Cancel</button>
                <button type="submit">Save</button>
              </div>
            </form>
          </div>
        </div>)}

      {showUploadForm && (<div className="dms-modal-backdrop">
          <div className="dms-modal">
            <div className="dms-modal-header">
              <h2>
                <Upload size={17}/>
                Upload Document
              </h2>
              <button type="button" disabled={uploadBusy} onClick={() => setShowUploadForm(false)}><X size={18} aria-hidden="true"/></button>
            </div>

            <form onSubmit={uploadDocument}>
              <label>
                Upload To
                <input value={selectedFolder?.LogicalPath || "/"} disabled/>
              </label>

              <label>
                Document File
                <input type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.txt" required disabled={uploadBusy} onChange={e => { setUploadError(""); setUploadProgress(0); setUploadFile(e.target.files?.[0] || null); }}/>
              </label>

              {uploadError && <p className="dms-operation-error" role="alert">{uploadError}</p>}
              {uploadBusy && <p className="dms-operation-status" role="status">{uploadProgress < 100 ? `Uploading ${uploadProgress}%…` : "Upload received; saving document and metadata…"}</p>}
              <div className="dms-modal-actions">
                <button type="button" disabled={uploadBusy} onClick={() => setShowUploadForm(false)}>Cancel</button>
                <button type="submit" disabled={uploadBusy || !uploadFile}>{uploadBusy ? "Uploading…" : "Upload"}</button>
              </div>
            </form>
          </div>
        </div>)}

      {editingDocument && (<div className="dms-modal-backdrop">
          <div className="dms-modal">
            <div className="dms-modal-header">
              <h2>
                <Pencil size={17}/>
                Edit Document Metadata
              </h2>
              <button type="button" onClick={() => setEditingDocument(null)}><X size={18} aria-hidden="true"/></button>
            </div>

            <form onSubmit={updateDocument}>
              <label>
                Document Name
                <input value={documentName} onChange={e => setDocumentName(e.target.value)}/>
              </label>

              <label>
                Author
                <input value={documentAuthor} onChange={e => setDocumentAuthor(e.target.value)}/>
              </label>

              <div className="dms-modal-actions">
                <button type="button" onClick={() => setEditingDocument(null)}>Cancel</button>
                <button type="submit">Save</button>
              </div>
            </form>
          </div>
        </div>)}

      {replaceDocument && (<div className="dms-modal-backdrop">
          <div className="dms-modal">
            <div className="dms-modal-header">
              <h2>
                <RefreshCw size={17}/>
                Replace File
              </h2>
              <button type="button" disabled={replaceBusy} onClick={() => setReplaceDocument(null)}><X size={18} aria-hidden="true"/></button>
            </div>

            <form onSubmit={replaceSelectedDocument}>
              <p className="dms-modal-note">
                Replacing: <strong>{replaceDocument.OriginalName}</strong>
              </p>

              <label>
                New File
                <input type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.txt" required disabled={replaceBusy} onChange={e => { setReplaceError(""); setReplaceFile(e.target.files?.[0] || null); }}/>
              </label>

              {replaceError && <p className="dms-operation-error" role="alert">{replaceError}</p>}
              {replaceBusy && <p className="dms-operation-status" role="status">Replacing file and updating metadata…</p>}
              <div className="dms-modal-actions">
                <button type="button" disabled={replaceBusy} onClick={() => setReplaceDocument(null)}>Cancel</button>
                <button type="submit" disabled={replaceBusy || !replaceFile}>{replaceBusy ? "Replacing…" : "Replace"}</button>
              </div>
            </form>
          </div>
        </div>)}

      {previewOpen && selectedDocument && (<div className="dms-preview-modal-backdrop">
          <div className="dms-preview-modal">
            <div className="dms-preview-modal-header">
              <h2>
                <FileText size={18}/>
                {selectedDocument.OriginalName}
              </h2>
              <button type="button" onClick={() => setPreviewOpen(false)}><X size={18} aria-hidden="true"/></button>
            </div>

            <iframe src={`/api/dms/documents/${selectedDocument.Id}/preview`} title="Document Preview" className="dms-preview-modal-frame"/>
          </div>
        </div>)}
    </main>
    ):(
      <p>You do not have permission to view this content.</p>
    )}
    
    </>
   );
}
export default DocumentManagement;
