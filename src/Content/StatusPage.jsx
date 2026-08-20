import "../Design/StatusPage.css";
import { useEffect, useMemo, useState } from "react";
import api from "../API/api.js";

function StatusPage() {
  const [checks, setChecks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [expandedGroups, setExpandedGroups] = useState({});
  const [expandedChecks, setExpandedChecks] = useState({});

  async function loadStatus() {
    try {
      setError("");

      const res = await api.get("/api/service-status");
      setChecks(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error("Failed to load service status:", err);
      setError(err.response?.data?.message || "Failed to load service status.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadStatus();

    const interval = setInterval(loadStatus, 30000);

    return () => clearInterval(interval);
  }, []);

  function getPriority(status, isStale) {
    if (isStale) return 3;

    switch (status) {
      case "Outage":
        return 4;
      case "Degraded":
        return 3;
      case "Unknown":
        return 0;
      case "Operational":
        return 1;
      default:
        return 0;
    }
  }

  function getGroupStatus(groupChecks) {
    let worst = "Operational";
    let worstPriority = 1;

    for (const check of groupChecks) {
      const priority = getPriority(check.STATUS, check.IS_STALE);

      if (priority > worstPriority) {
        worstPriority = priority;
        worst = check.IS_STALE ? "Stale" : check.STATUS;
      }
    }

    return worst;
  }

  function getStatusLabel(status) {
    if (status === "Stale") return "No Recent Report";
    return status || "Unknown";
  }

  function formatDate(value) {

    const date = new parseSqlDate(value)
    if (!date) return "N/A"
    
    if (Number.isNaN(date.getTime())) {
        return "N/A";
    }

    return date.toLocaleString('en-US', {
        timeZone: "America/New_York",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "numeric",
        minute: "2-digit",
        second: "2-digit",
        hour12: true
    })
  }

  function timeAgo(value) {
    const thenDate = parseSqlDate(value)
    if (!thenDate) return "N/A"

    const then = thenDate.getTime()
    const now = Date.now();
    const seconds = Math.floor((now - then) / 1000);

    if (seconds < 60) return "just now";

    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes} min ago`;

    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours} hr ago`;

    const days = Math.floor(hours / 24);
    return `${days} day${days === 1 ? "" : "s"} ago`;
  }

  function parseSqlDate(value) {
    if (!value) return null;

    const cleanValue = String(value).replace("Z", "")
    const date = new Date(cleanValue)

    if (Number.isNaN(date.getTime())) {
        return null
    }

    return date
  }

  function groupKey(category, serverName) {
    return `${category}__${serverName}`;
  }

  function toggleGroup(key) {
    setExpandedGroups(prev => ({
      ...prev,
      [key]: !prev[key]
    }));
  }

  function toggleCheck(id) {
    setExpandedChecks(prev => ({
      ...prev,
      [id]: !prev[id]
    }));
  }
  

  const groupedStatus = useMemo(() => {
    const groups = {};

    for (const check of checks) {
      const category = check.CATEGORY || "Uncategorized";
      const serverName = check.SERVER_NAME || "Unknown Server";
      const key = groupKey(category, serverName);

      if (!groups[key]) {
        groups[key] = {
          key,
          category,
          serverName,
          checks: []
        };
      }

      groups[key].checks.push(check);
    }

    return Object.values(groups).map(group => ({
      ...group,
      status: getGroupStatus(group.checks),
      lastReportedAt: group.checks
        .map(check => check.REPORTED_AT)
        .filter(Boolean)
        .sort((a, b) => parseSqlDate(b) - parseSqlDate(a))[0]
    }));
  }, [checks]);

  const overallStatus = useMemo(() => {
    if (!groupedStatus.length) return "Unknown";

    let worst = "Operational";
    let worstPriority = 1;

    for (const group of groupedStatus) {
      const priority = getPriority(group.status, false);

      if (priority > worstPriority) {
        worstPriority = priority;
        worst = group.status;
      }
    }

    return worst;
  }, [groupedStatus]);

  const counts = useMemo(() => {
    const result = {
      Operational: 0,
      Degraded: 0,
      Outage: 0,
      Unknown: 0,
      Stale: 0
    };

    for (const check of checks) {
      if (check.IS_STALE) {
        result.Stale++;
      } else if (result[check.STATUS] !== undefined) {
        result[check.STATUS]++;
      } else {
        result.Unknown++;
      }
    }

    return result;
  }, [checks]);

  return (
    <div className="statusPage">
      <div className="statusShell">
        <div className="statusHeader">
          <div>
            <h1>Service Status</h1>
            <p>Internal MAETS service health dashboard</p>
          </div>

          <button type="button" onClick={loadStatus}>
            Refresh
          </button>
        </div>

        <section className={`statusHero status-${overallStatus}`}>
          <div className="statusHeroMain">
            <span className="statusDot" />
            <div>
              <h2>
                {overallStatus === "Operational"
                  ? "All Systems Operational"
                  : getStatusLabel(overallStatus)}
              </h2>

              <p>
                {loading
                  ? "Loading latest service reports..."
                  : `${checks.length} checks loaded. Auto-refreshes every 30 seconds.`}
              </p>
            </div>
          </div>

          <div className="statusSummaryGrid">
            <div>
              <span>Operational</span>
              <strong>{counts.Operational}</strong>
            </div>

            <div>
              <span>Degraded</span>
              <strong>{counts.Degraded}</strong>
            </div>

            <div>
              <span>Outage</span>
              <strong>{counts.Outage}</strong>
            </div>

            <div>
              <span>Unknown</span>
              <strong>{counts.Unknown + counts.Stale}</strong>
            </div>
          </div>
        </section>

        {error && (
          <div className="statusError">
            {error}
          </div>
        )}

        <div className="statusContent">
          {loading ? (
            <div className="statusEmpty">
              Loading service status...
            </div>
          ) : groupedStatus.length === 0 ? (
            <div className="statusEmpty">
              No service status reports have been received yet.
            </div>
          ) : (
            groupedStatus.map(group => {
              const isOpen = expandedGroups[group.key] ?? false;

              return (
                <section key={group.key} className="statusGroupCard">
                  <button
                    type="button"
                    className="statusGroupHeader"
                    onClick={() => toggleGroup(group.key)}
                  >
                    <div className="statusGroupTitle">
                      <span className={`statusBadge status-${group.status}`}>
                        {getStatusLabel(group.status)}
                      </span>

                      <div>
                        <h2>{group.category}</h2>
                        <p>{group.serverName}</p>
                      </div>
                    </div>

                    <div className="statusGroupMeta">
                      <span>{timeAgo(group.lastReportedAt)}</span>
                      <strong>{isOpen ? "−" : "+"}</strong>
                    </div>
                  </button>

                  {isOpen && (
                    <div className="statusChecksList">
                      {group.checks
                      .slice()
                      .sort((a, b) => parseSqlDate(b.REPORTED_AT) - parseSqlDate(a.REPORTED_AT))
                      .map(check => {
                        const status = check.IS_STALE ? "Stale" : check.STATUS;
                        const checkOpen = expandedChecks[check.Id];

                        return (
                          <div key={check.Id} className="statusCheckRow">
                            <button
                              type="button"
                              className="statusCheckMain"
                              onClick={() => toggleCheck(check.Id)}
                            >
                              <div className="statusCheckLeft">
                                <span className={`statusMiniDot status-${status}`} />

                                <div>
                                  <h3>{check.CHECK_NAME}</h3>
                                  <p>{check.MESSAGE || "No message"}</p>
                                </div>
                              </div>

                              <div className="statusCheckRight">
                                <span className={`statusText status-${status}`}>
                                  {getStatusLabel(status)}
                                </span>

                                <small>{timeAgo(check.REPORTED_AT)}</small>
                              </div>
                            </button>

                            {checkOpen && (
                              <div className="statusCheckDetails">
                                <div>
                                  <span>Type</span>
                                  <strong>{check.CHECK_TYPE || "N/A"}</strong>
                                </div>

                                <div>
                                  <span>Reported</span>
                                  <strong>{formatDate(check.REPORTED_AT)}</strong>
                                </div>

                                <div>
                                  <span>Server</span>
                                  <strong>{check.SERVER_NAME}</strong>
                                </div>

                                {check.RAW_VALUE && (
                                  <pre>{check.RAW_VALUE}</pre>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

export default StatusPage;