import "../Design/DocumentManagement.css";
import { useEffect, useMemo, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import api from "../API/api.js";
import { useAuth } from "../../Context/Context.jsx";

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

  const [editingDocument, setEditingDocument] = useState(null);
  const [documentName, setDocumentName] = useState("");
  const [documentAuthor, setDocumentAuthor] = useState("");
  const [documentStatus, setDocumentStatus] = useState("");

  const [replaceDocument, setReplaceDocument] = useState(null);
  const [replaceFile, setReplaceFile] = useState(null);

  const [previewOpen, setPreviewOpen] = useState(false);
  const [message, setMessage] = useState("");

  const { user, isSiteAdmin, isDMSAdmin, canAccessDMS } = useAuth();

  useEffect(() => {
    loadFolders();
  }, []);

  useEffect(() => {
    if (selectedFolder?.Id && !search.trim()) {
      loadDocuments(selectedFolder.Id);
    }
  }, [selectedFolder]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (!search.trim()) {
        if (selectedFolder?.Id) {
          loadDocuments(selectedFolder.Id);
        }
        return;
      }

      searchDocuments(search);
    }, 300);

    return () => clearTimeout(timer);
  }, [search]);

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
    } catch (err) {
      console.error(err);
      setMessage("Failed to load folders.");
    }
  }

  async function loadDocuments(folderId) {
    try {
      const res = await api.get(`/api/dms/folders/${folderId}/documents`);
      setDocuments(res.data || []);
      setSelectedDocument(null);
      setPreviewOpen(false);
    } catch (err) {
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
    } catch (err) {
      console.error(err);
      setMessage("Search failed.");
    }
  }

  async function createFolder(e) {
    e.preventDefault();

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
    } catch (err) {
      console.error(err);
      setMessage(err.response?.data?.error || "Failed to create folder.");
    }
  }

  async function updateFolder(e) {
    e.preventDefault();

    if (!editingFolder) return;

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
    } catch (err) {
      console.error(err);
      setMessage(err.response?.data?.error || "Failed to update folder.");
    }
  }

  async function deleteFolder(folder) {
    if (!folder || folder.LogicalPath === "/") {
      setMessage("Root folder cannot be deleted.");
      return;
    }

    const ok = window.confirm(
      `Move folder "${folder.Name}" and its contents to the recycle bin?`
    );

    if (!ok) return;

    try {
      await api.delete(`/api/dms/folders/${folder.Id}`);

      setMessage("Folder moved to recycle bin.");
      setSelectedFolder(null);
      setSelectedDocument(null);

      await loadFolders();
    } catch (err) {
      console.error(err);
      setMessage(err.response?.data?.error || "Failed to delete folder.");
    }
  }

  async function uploadDocument(e) {
    e.preventDefault();

    if (!selectedFolder?.Id) {
      setMessage("Select a folder first.");
      return;
    }

    if (!uploadFile) {
      setMessage("Select a file to upload.");
      return;
    }

    try {
      const formData = new FormData();
      formData.append("file", uploadFile);
      formData.append("folderId", selectedFolder.Id);

      await api.post("/api/dms/documents/upload", formData, {
        headers: { "Content-Type": "multipart/form-data" }
      });

      setMessage("Document uploaded.");
      setUploadFile(null);
      setShowUploadForm(false);

      await loadDocuments(selectedFolder.Id);
    } catch (err) {
      console.error(err);
      setMessage(err.response?.data?.error || "Failed to upload document.");
    }
  }

  async function updateDocument(e) {
    e.preventDefault();

    if (!editingDocument) return;

    try {
      const res = await api.put(`/api/dms/documents/${editingDocument.Id}`, {
        originalName: documentName.trim(),
        author: documentAuthor.trim(),
        status: documentStatus.trim()
      });

      setMessage("Document updated.");
      setEditingDocument(null);

      setDocuments(prev =>
        prev.map(doc => (doc.Id === res.data.Id ? res.data : doc))
      );

      setSelectedDocument(res.data);
    } catch (err) {
      console.error(err);
      setMessage(err.response?.data?.error || "Failed to update document.");
    }
  }

  async function deleteDocument(doc) {
    const ok = window.confirm(`Move "${doc.OriginalName}" to the recycle bin?`);

    if (!ok) return;

    try {
      await api.delete(`/api/dms/documents/${doc.Id}`);

      setMessage("Document moved to recycle bin.");
      setSelectedDocument(null);

      if (selectedFolder?.Id) {
        await loadDocuments(selectedFolder.Id);
      }
    } catch (err) {
      console.error(err);
      setMessage(err.response?.data?.error || "Failed to delete document.");
    }
  }

  async function replaceSelectedDocument(e) {
    e.preventDefault();

    if (!replaceDocument || !replaceFile) {
      setMessage("Select a replacement file.");
      return;
    }

    try {
      const formData = new FormData();
      formData.append("file", replaceFile);

      const res = await api.post(
        `/api/dms/documents/${replaceDocument.Id}/replace`,
        formData,
        {
          headers: { "Content-Type": "multipart/form-data" }
        }
      );

      setMessage("Document replaced.");
      setReplaceDocument(null);
      setReplaceFile(null);

      setDocuments(prev =>
        prev.map(doc => (doc.Id === res.data.Id ? res.data : doc))
      );

      setSelectedDocument(res.data);
    } catch (err) {
      console.error(err);
      setMessage(err.response?.data?.error || "Failed to replace document.");
    }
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
      } else {
        roots.push(folder);
      }
    });

    function sortTree(nodes) {
      nodes.sort((a, b) => a.Name.localeCompare(b.Name));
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
      } else {
        next.add(folderId);
      }

      return next;
    });
  }

  function selectFolder(folder) {
    setSelectedFolder(folder);
    setSelectedDocument(null);

    if (folder.children?.length > 0) {
      setExpandedFolders(prev => new Set([...prev, folder.Id]));
    }
  }

  function renderFolderNode(folder, depth = 0) {
    const hasChildren = folder.children?.length > 0;
    const expanded = expandedFolders.has(folder.Id);
    const isActive = selectedFolder?.Id === folder.Id;
    const isRoot = folder.LogicalPath === "/";

    return (
      <div key={folder.Id} className="dms-tree-node">
        <div
          className={isActive ? "dms-folder-row active" : "dms-folder-row"}
          style={{ paddingLeft: `${10 + depth * 16}px` }}
        >
          <button
            type="button"
            className="dms-folder-toggle"
            onClick={e => {
              e.stopPropagation();
              if (hasChildren) toggleFolder(folder.Id);
            }}
            aria-label={expanded ? "Collapse folder" : "Expand folder"}
          >
            {hasChildren && (
              <FontAwesomeIcon
                className={expanded ? "dms-chevron-icon open" : "dms-chevron-icon"}
                icon="chevron-right"
              />
            )}
          </button>

          <button
            type="button"
            className="dms-folder-name"
            onClick={() => selectFolder(folder)}
          >
            <FontAwesomeIcon
              className="dms-folder-fa-icon"
              icon={isRoot ? "home" : expanded ? "folder-open" : "folder"}
            />

            <span className="dms-folder-label">
              {isRoot ? "Root" : folder.Name}
            </span>
          </button>
        </div>

        {hasChildren && expanded && (
          <div className="dms-folder-children">
            {folder.children.map(child => renderFolderNode(child, depth + 1))}
          </div>
        )}
      </div>
    );
  }

  function openEditFolder(folder) {
    setEditingFolder(folder);
    setEditingFolderName(folder.Name);
  }

  function openEditDocument(doc) {
    setEditingDocument(doc);
    setDocumentName(doc.OriginalName || "");
    setDocumentAuthor(doc.Author || "");
    setDocumentStatus(doc.Status || "Available");
  }

  function formatBytes(bytes) {
    if (!bytes && bytes !== 0) return "—";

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
    if (!date) return "—";
    return new Date(date).toLocaleString();
  }

  const canAdmin = Boolean(user && isSiteAdmin());

  return (
    <main className="dms-page">
      <section className="dms-shell">
        <header className="dms-header">
          <div>
            <h1>
              <FontAwesomeIcon className="dms-title-icon" icon="file" />
              MAETS DMS
            </h1>
            <p>Upload, download, organize, and manage document metadata.</p>
          </div>

          <div className="dms-header-actions">
            {isSiteAdmin() || isDMSAdmin() ? (
              <>
              <button type="button" onClick={() => setShowFolderForm(true)}>
                <FontAwesomeIcon icon="plus" />
                <span>New Folder</span>
              </button>
           

            <button type="button" onClick={() => setShowUploadForm(true)}>
              <FontAwesomeIcon icon="upload" />
              <span>Upload Document</span>
            </button>
          </>
          ) : (
            null
          )}
          </div>
        </header>

        <div className="dms-toolbar">
          <div className="dms-search-wrap">
            <FontAwesomeIcon className="dms-search-icon" icon="search" />
            <input
              className="dms-search"
              type="text"
              placeholder="Search documents..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>

          <select className="dms-filter" disabled>
            <option>All Document Types</option>
          </select>

          <select className="dms-filter" disabled>
            <option>All Metadata</option>
          </select>
        </div>

        {message && (
          <div className="dms-message">
            <FontAwesomeIcon icon="info-circle" />
            <span>{message}</span>
          </div>
        )}

        <div className="dms-content">
          <aside className="dms-sidebar">
            <div className="dms-sidebar-header">
              <h3>
                <FontAwesomeIcon icon="folder" />
                Folders
              </h3>
            </div>

            <div className="dms-folder-list">
              {folderTree.map(folder => renderFolderNode(folder))}
            </div>
          </aside>

          <section className="dms-table-card">
            <div className="dms-table-header">
              <div>
                <h3>
                  <FontAwesomeIcon icon="file-alt" />
                  Documents
                </h3>
                <p>
                  Current folder:{" "}
                  <strong>{selectedFolder?.LogicalPath || "/"}</strong>
                </p>
              </div>

              <span>{documents.length} documents found</span>
            </div>

            {documents.length === 0 ? (
              <div className="dms-empty">
                <div className="dms-empty-icon">
                  <FontAwesomeIcon icon="file-alt" />
                </div>
                <h2>No documents found</h2>
                <p>Select a folder, upload a file, or search for documents.</p>
              </div>
            ) : (
              <div className="dms-table-wrap">
                <table className="dms-table">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Type</th>
                      <th>Size</th>
                      <th>Author</th>
                      <th>Status</th>
                      <th>Created</th>
                    </tr>
                  </thead>

                  <tbody>
                    {documents.map(doc => (
                      <tr
                        key={doc.Id}
                        className={
                          selectedDocument?.Id === doc.Id ? "active" : ""
                        }
                        onClick={() => setSelectedDocument(doc)}
                      >
                        <td>
                          <strong>
                            <FontAwesomeIcon icon="file-alt" />
                            {doc.OriginalName}
                          </strong>
                          <span>{doc.FolderPath}</span>
                        </td>
                        <td>{doc.Extension}</td>
                        <td>{formatBytes(doc.SizeBytes)}</td>
                        <td>{doc.Author || "—"}</td>
                        <td>{doc.Status || "—"}</td>
                        <td>{formatDate(doc.CreatedAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <aside className="dms-properties">
            <h3>
              <FontAwesomeIcon icon="info-circle" />
              Properties
            </h3>

            {selectedDocument ? (
              <>
                <div className="dms-actions-card">
                  <button
                    type="button"
                    className="dms-preview-button"
                    onClick={() => setPreviewOpen(true)}
                    disabled={selectedDocument.MimeType !== "application/pdf"}
                  >
                    <FontAwesomeIcon icon="eye" />
                    <span>Preview</span>
                  </button>

                  <a
                    className="dms-download-button"
                    href={`${api.defaults.baseURL}/api/dms/documents/${selectedDocument.Id}/download`}
                    download
                  >
                    <FontAwesomeIcon icon="download" />
                    <span>Download</span>
                  </a>

                  {isSiteAdmin() || isDMSAdmin() ? (
                    <>
                      <button
                        type="button"
                        className="dms-secondary-button"
                        onClick={() => openEditDocument(selectedDocument)}
                      >
                        <FontAwesomeIcon icon="edit" />
                        <span>Edit Metadata</span>
                      </button>

                      <button
                        type="button"
                        className="dms-secondary-button"
                        onClick={() => {
                          setReplaceDocument(selectedDocument);
                          setReplaceFile(null);
                        }}
                      >
                        <FontAwesomeIcon icon="sync-alt" />
                        <span>Replace File</span>
                      </button>

                      <button
                        type="button"
                        className="dms-danger-button"
                        onClick={() => deleteDocument(selectedDocument)}
                      >
                        <FontAwesomeIcon icon="trash" />
                        <span>Delete Document</span>
                      </button>
                    </>
                  ) : (
                    null
                  )}
                </div>

                <div className="dms-meta">
                  <h4>Selected Document</h4>

                  <div><span>Name</span><strong>{selectedDocument.OriginalName}</strong></div>
                  <div><span>Folder</span><strong>{selectedDocument.FolderPath}</strong></div>
                  <div><span>File Type</span><strong>{selectedDocument.MimeType}</strong></div>
                  <div><span>Extension</span><strong>{selectedDocument.Extension}</strong></div>
                  <div><span>Size</span><strong>{formatBytes(selectedDocument.SizeBytes)}</strong></div>
                  <div><span>Author</span><strong>{selectedDocument.Author || "—"}</strong></div>
                  <div><span>Version</span><strong>{selectedDocument.VersionNumber}</strong></div>
                  <div><span>Status</span><strong>{selectedDocument.Status}</strong></div>
                  <div><span>Created</span><strong>{formatDate(selectedDocument.CreatedAt)}</strong></div>
                </div>
              </>
            ) : (
              <>
                {selectedFolder?.LogicalPath !== "/" && isDMSAdmin() || isSiteAdmin() ? (
                  <div className="dms-actions-card">
                    <button
                      type="button"
                      className="dms-secondary-button"
                      disabled={!selectedFolder}
                      onClick={() => openEditFolder(selectedFolder)}
                    >
                      <FontAwesomeIcon icon="edit" />
                      <span>Rename Folder</span>
                    </button>

                    <button
                      type="button"
                      className="dms-danger-button"
                      disabled={!selectedFolder}
                      onClick={() => deleteFolder(selectedFolder)}
                    >
                      <FontAwesomeIcon icon="trash" />
                      <span>Delete Folder</span>
                    </button>
                  </div>
                ):(
                  null
                )}

                <div className="dms-meta">
                  <h4>Selected Folder</h4>

                  <div><span>Name</span><strong>{selectedFolder?.Name || "—"}</strong></div>
                  <div><span>Logical Path</span><strong>{selectedFolder?.LogicalPath || "—"}</strong></div>
                  <div><span>Physical Path</span><strong>{selectedFolder?.PhysicalPath || "—"}</strong></div>
                  <div><span>Author</span><strong>{selectedFolder?.CreatedBy || "—"}</strong></div>
                  <div><span>Created</span><strong>{formatDate(selectedFolder?.CreatedAt)}</strong></div>
                  <div><span>Updated</span><strong>{formatDate(selectedFolder?.UpdatedAt)}</strong></div>
                </div>
              </>
            )}
          </aside>
        </div>
      </section>

      {showFolderForm && (
        <div className="dms-modal-backdrop">
          <div className="dms-modal">
            <div className="dms-modal-header">
              <h2>
                <FontAwesomeIcon icon="folder" />
                Create Folder
              </h2>
              <button type="button" onClick={() => setShowFolderForm(false)}>×</button>
            </div>

            <form onSubmit={createFolder}>
              <label>
                Parent Folder
                <input value={selectedFolder?.LogicalPath || "/"} disabled />
              </label>

              <label>
                Folder Name
                <input
                  value={folderName}
                  onChange={e => setFolderName(e.target.value)}
                  placeholder="Example: Contracts"
                  autoFocus
                />
              </label>

              <div className="dms-modal-actions">
                <button type="button" onClick={() => setShowFolderForm(false)}>Cancel</button>
                <button type="submit">Create Folder</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editingFolder && (
        <div className="dms-modal-backdrop">
          <div className="dms-modal">
            <div className="dms-modal-header">
              <h2>
                <FontAwesomeIcon icon="edit" />
                Rename Folder
              </h2>
              <button type="button" onClick={() => setEditingFolder(null)}>×</button>
            </div>

            <form onSubmit={updateFolder}>
              <label>
                Folder Name
                <input
                  value={editingFolderName}
                  onChange={e => setEditingFolderName(e.target.value)}
                  autoFocus
                />
              </label>

              <div className="dms-modal-actions">
                <button type="button" onClick={() => setEditingFolder(null)}>Cancel</button>
                <button type="submit">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showUploadForm && (
        <div className="dms-modal-backdrop">
          <div className="dms-modal">
            <div className="dms-modal-header">
              <h2>
                <FontAwesomeIcon icon="upload" />
                Upload Document
              </h2>
              <button type="button" onClick={() => setShowUploadForm(false)}>×</button>
            </div>

            <form onSubmit={uploadDocument}>
              <label>
                Upload To
                <input value={selectedFolder?.LogicalPath || "/"} disabled />
              </label>

              <label>
                Document File
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.txt"
                  onChange={e => setUploadFile(e.target.files?.[0] || null)}
                />
              </label>

              <div className="dms-modal-actions">
                <button type="button" onClick={() => setShowUploadForm(false)}>Cancel</button>
                <button type="submit">Upload</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editingDocument && (
        <div className="dms-modal-backdrop">
          <div className="dms-modal">
            <div className="dms-modal-header">
              <h2>
                <FontAwesomeIcon icon="edit" />
                Edit Document Metadata
              </h2>
              <button type="button" onClick={() => setEditingDocument(null)}>×</button>
            </div>

            <form onSubmit={updateDocument}>
              <label>
                Document Name
                <input
                  value={documentName}
                  onChange={e => setDocumentName(e.target.value)}
                />
              </label>

              <label>
                Author
                <input
                  value={documentAuthor}
                  onChange={e => setDocumentAuthor(e.target.value)}
                />
              </label>

              <label>
                Status
                <select
                  value={documentStatus}
                  onChange={e => setDocumentStatus(e.target.value)}
                >
                  <option value="Available">Available</option>
                  <option value="Archived">Archived</option>
                  <option value="Checked Out">Checked Out</option>
                </select>
              </label>

              <div className="dms-modal-actions">
                <button type="button" onClick={() => setEditingDocument(null)}>Cancel</button>
                <button type="submit">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {replaceDocument && (
        <div className="dms-modal-backdrop">
          <div className="dms-modal">
            <div className="dms-modal-header">
              <h2>
                <FontAwesomeIcon icon="sync-alt" />
                Replace File
              </h2>
              <button type="button" onClick={() => setReplaceDocument(null)}>×</button>
            </div>

            <form onSubmit={replaceSelectedDocument}>
              <p className="dms-modal-note">
                Replacing: <strong>{replaceDocument.OriginalName}</strong>
              </p>

              <label>
                New File
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.txt"
                  onChange={e => setReplaceFile(e.target.files?.[0] || null)}
                />
              </label>

              <div className="dms-modal-actions">
                <button type="button" onClick={() => setReplaceDocument(null)}>Cancel</button>
                <button type="submit">Replace</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {previewOpen && selectedDocument && (
        <div className="dms-preview-modal-backdrop">
          <div className="dms-preview-modal">
            <div className="dms-preview-modal-header">
              <h2>
                <FontAwesomeIcon icon="file-alt" />
                {selectedDocument.OriginalName}
              </h2>
              <button type="button" onClick={() => setPreviewOpen(false)}>×</button>
            </div>

            <iframe
              src={`${api.defaults.baseURL}/api/dms/documents/${selectedDocument.Id}/preview`}
              title="Document Preview"
              className="dms-preview-modal-frame"
            />
          </div>
        </div>
      )}
    </main>
  );
}

export default DocumentManagement;