import { useEffect, useMemo, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import "../Design/Directory.css";
import api from "../API/api.js";

const PRINT_LOGO_URL =
  "https://static.wixstatic.com/media/454c6a_3a2f9503314a47c9a9067eaf90b1e479~mv2_d_3508_1725_s_2.png/v1/fill/w_186,h_88,al_c,q_85,usm_0.66_1.00_0.01,enc_avif,quality_auto/MAETS%20Logo_Full.png";

function Directory() {
  const [pbxUsers, setPBXUsers] = useState([]);
  const [pbxLoading, setPBXLoading] = useState(true);
  const [pbxError, setPBXError] = useState("");
  const [filter, setFilter] = useState("");

  useEffect(() => {
    async function loadPBXUsers() {
      try {
        setPBXLoading(true);
        setPBXError("");

        const response = await api.get("/api/pbx/users");

        const sortedUsers = Array.isArray(response.data)
          ? [...response.data].sort((a, b) =>
              (a.displayname || "").localeCompare(b.displayname || "")
            )
          : [];

        setPBXUsers(sortedUsers);
      } catch (error) {
        console.error("PBX load error:", error.response?.data || error.message);

        setPBXError(
          typeof error.response?.data === "string"
            ? error.response.data
            : error.message || "Failed to load directory."
        );
      } finally {
        setPBXLoading(false);
      }
    }

    loadPBXUsers();
  }, []);

  const filteredUsers = useMemo(() => {
    const searchValue = filter.trim().toLowerCase();

    if (!searchValue) return pbxUsers;

    return pbxUsers.filter(user => {
      return (
        (user.displayname || "").toLowerCase().includes(searchValue) ||
        (user.cell || "").toLowerCase().includes(searchValue) ||
        (user.work || "").toLowerCase().includes(searchValue) ||
        (user.title || "").toLowerCase().includes(searchValue) ||
        (user.default_extension || "").toLowerCase().includes(searchValue)
      );
    });
  }, [pbxUsers, filter]);

  const printedDate = useMemo(() => {
    return new Date().toLocaleDateString(undefined, {
      month: "long",
      day: "numeric",
      year: "numeric"
    });
  }, []);

  function displayValue(value) {
    if (!value || value === "none") return "-";
    return value;
  }

  function handlePrint() {
    const printContent = document.querySelector(".dir-print-sheet");
    
    if (printContent) {
      const printWindow = window.open("", "_blank");
      printWindow.document.write(`
        <html>
          <head>
            <title>Company Directory</title>
            <style>
  @page {
    size: Letter portrait;
    margin: 0.45in;
  }

  * {
    box-sizing: border-box;
  }

  html,
  body {
    margin: 0;
    padding: 0;
    background: #ffffff;
    font-family: Arial, Helvetica, sans-serif;
    color: #111111;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }

  .dir-print-sheet {
    display: block;
    width: 100%;
    margin: 0;
    padding: 0;
    background: #ffffff;
  }

  .dir-print-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 24px;
    margin-bottom: 12px;
    padding-bottom: 9px;
    border-bottom: 3px solid #0b5b2d;
  }

  .dir-print-header img {
    width: 1.32in;
    height: auto;
    object-fit: contain;
    flex-shrink: 0;
  }

  .dir-print-header > div {
    text-align: right;
  }

  .dir-print-header h1 {
    margin: 0;
    font-size: 21px;
    line-height: 1;
    font-weight: 900;
    color: #0b5b2d;
  }

  .dir-print-header p {
    margin: 4px 0 0;
    font-size: 10px;
    line-height: 1.15;
    font-weight: 700;
    color: #222222;
  }

  .dir-print-header small {
    display: block;
    margin-top: 3px;
    font-size: 8px;
    line-height: 1.15;
    color: #555555;
    font-weight: 600;
  }

  .dir-print-table {
    width: 100%;
    table-layout: fixed;
    border-collapse: separate;
    border-spacing: 0;
    border: 1px solid #c8d3cb;
    border-radius: 10px;
    overflow: hidden;
  }

  .dir-print-table thead th {
    background: #0b5b2d;
    color: #ffffff;
    padding: 4px 5px;
    font-size: 7.8px;
    line-height: 2;
    font-weight: 900;
    text-align: left;
    border-right: 1px solid rgba(255, 255, 255, 0.22);
  }

  .dir-print-table thead th:last-child {
    border-right: none;
    text-align: center;
  }

  .dir-print-table tbody td {
    padding: 2.6px 5px;
    font-size: 11px;
    line-height: 1.5;
    color: #111111;
    border-right: 1px solid #d7e0da;
    border-top: 1px solid #dfe7e2;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    vertical-align: middle;
  }

  .dir-print-table tbody td:last-child {
    border-right: none;
    text-align: center;
    font-weight: 900;
  }

  .dir-print-table tbody tr:nth-child(even) td {
    background: #f5f8f6;
  }

  .dir-print-table tbody tr:nth-child(odd) td {
    background: #ffffff;
  }

  .dir-print-table tbody td:first-child {
    color: #0b5b2d;
    font-weight: 900;
  }

  .dir-print-table th:nth-child(1),
  .dir-print-table td:nth-child(1) {
    width: 22%;
  }

  .dir-print-table th:nth-child(2),
  .dir-print-table td:nth-child(2) {
    width: 14%;
  }

  .dir-print-table th:nth-child(3),
  .dir-print-table td:nth-child(3) {
    width: 14%;
  }

  .dir-print-table th:nth-child(4),
  .dir-print-table td:nth-child(4) {
    width: 40%;
  }

  .dir-print-table th:nth-child(5),
  .dir-print-table td:nth-child(5) {
    width: 10%;
    text-align: center;
  }
    .dir-print-footer {
  margin-top: 8px;
  text-align: center;
  font-size: 9px;
  color: #666;
}
</style>
          </head>
          <body>
            ${printContent.outerHTML}
          </body>
          
        </html>
      `);
      printWindow.document.close();
      printWindow.focus();
      printWindow.print();
    }
  }

  return (
    <div className="content dir-page">
      <div className="dir-shell">
        <header className="dir-header">
          <div>
            <h1 className="dir-header-title">
              <FontAwesomeIcon icon="contact-book" />
              Directory
            </h1>

            <p className="dir-header-subtitle">
              Search employees by name, cell, DID, title, or extension.
            </p>
          </div>

          <button type="button" className="dir-print-button" onClick={handlePrint}>
            <FontAwesomeIcon icon="file-alt" />
            Print Directory
          </button>
        </header>

        <section className="dir-content">
          <div className="dir-toolbar">
            <div className="dir-search-row">
              <FontAwesomeIcon icon="search" />

              <input
                id="dirSearchInput"
                type="text"
                placeholder="Search directory..."
                value={filter}
                onChange={event => setFilter(event.target.value)}
              />
            </div>

            <div className="dir-count">
              <FontAwesomeIcon icon="users" />
              {filteredUsers.length} shown
            </div>

            <div className="dir-table-head">
              <div>Name</div>
              <div>Cell</div>
              <div>DID</div>
              <div>Title</div>
              <div>Extension</div>
            </div>
          </div>

          <div className="dir-list">
            {pbxLoading ? (
              <div className="dir-state-card">
                <FontAwesomeIcon className="dir-state-icon" icon="sync-alt" spin />
                <p>Loading directory...</p>
              </div>
            ) : pbxError ? (
              <div className="dir-state-card dir-state-error">
                <FontAwesomeIcon
                  className="dir-state-icon"
                  icon="exclamation-triangle"
                />
                <p>Unable to load directory.</p>
                <span>{pbxError}</span>
              </div>
            ) : filteredUsers.length === 0 ? (
              <div className="dir-state-card">
                <FontAwesomeIcon className="dir-state-icon" icon="search" />
                <p>No matching users found.</p>
                <span>Try a different search.</span>
              </div>
            ) : (
              filteredUsers.map(user => (
                <article
                  className="dir-row"
                  key={user.id || `${user.displayname}-${user.default_extension}`}
                >
                  <div className="dir-cell dir-name" data-label="Name">
                    <FontAwesomeIcon icon="user" />
                    <span>{displayValue(user.displayname)}</span>
                  </div>

                  <div className="dir-cell" data-label="Cell">
                    <FontAwesomeIcon icon="mobile-alt" />
                    <span>{displayValue(user.cell)}</span>
                  </div>

                  <div className="dir-cell" data-label="DID">
                    <FontAwesomeIcon icon="phone" />
                    <span>{displayValue(user.work)}</span>
                  </div>

                  <div className="dir-cell" data-label="Title">
                    <FontAwesomeIcon icon="contact-card" />
                    <span>{displayValue(user.title)}</span>
                  </div>

                  <div className="dir-cell dir-extension" data-label="Extension">
                    <FontAwesomeIcon icon="phone" />
                    <span>{displayValue(user.default_extension)}</span>
                  </div>
                </article>
              ))
            )}
          </div>

          <div className="dir-print-sheet">
            <div className="dir-print-header">
              <img src={PRINT_LOGO_URL} alt="MAETS Logo" />

              <div>
                <h1>Company Directory</h1>
                <p>Mid Atlantic Engineering Technical Services, Inc.</p>
                <small>
                  Generated {printedDate} · {filteredUsers.length} contact
                  {filteredUsers.length === 1 ? "" : "s"}
                </small>
              </div>
            </div>

            <table className="dir-print-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Cell</th>
                  <th>DID</th>
                  <th>Title</th>
                  <th>Ext.</th>
                </tr>
              </thead>

              <tbody>
                {filteredUsers.map(user => (
                  <tr
                    key={`print-${user.id || `${user.displayname}-${user.default_extension}`}`}
                  >
                    <td>{displayValue(user.displayname)}</td>
                    <td>{displayValue(user.cell)}</td>
                    <td>{displayValue(user.work)}</td>
                    <td>{displayValue(user.title)}</td>
                    <td>{displayValue(user.default_extension)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}

export default Directory;