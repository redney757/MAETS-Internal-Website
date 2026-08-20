import {
  useCallback,
  useEffect,
  useMemo,
  useState
} from "react";

import {
  useNavigate
} from "react-router-dom";

import {
  FontAwesomeIcon
} from "@fortawesome/react-fontawesome";

import api
  from "../../API/api.js";

import informationTechnologyModules
  from "../../assets/informationTechnologyModules.js";

import "../../Design/InformationTechnology.css";

const EMPTY_SUMMARY = {
  TRACKED_ASSETS: 0,
  OPEN_TICKETS: 0,
  ACTIVE_SERVERS: 0,
  CERTIFICATES_EXPIRING_10_DAYS: 0,
  INCOMPLETE_COMPLIANCE_PRACTICES: 0,
  LOW_STOCK_ITEMS: 0
};

function InformationTechnology({
  department
}) {
  const navigate = useNavigate();

  const [summary, setSummary] =
    useState(EMPTY_SUMMARY);

  const [isLoading, setIsLoading] =
    useState(true);

  const [error, setError] =
    useState("");

  const loadSummary =
    useCallback(async () => {
      try {
        setIsLoading(true);
        setError("");

        const response = await api.get(
          "/api/information-technology/it-dashboard-summary"
        );

        setSummary({
          ...EMPTY_SUMMARY,
          ...(response.data?.data?.summary || {})
        });
      } catch (requestError) {
        console.error(
          "Failed to load IT summary:",
          requestError
        );

        setError(
          requestError.response?.data?.message ||
          "The IT summary could not be loaded."
        );
      } finally {
        setIsLoading(false);
      }
    }, []);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  const summaryItems = useMemo(
    () => [
      {
        label: "Assets",
        value: summary.TRACKED_ASSETS,
        icon: "computer"
      },
      {
        label: "Open Tickets",
        value: summary.OPEN_TICKETS,
        icon: "ticket"
      },
      {
        label: "Infrastructure",
        value: summary.ACTIVE_SERVERS,
        icon: "server"
      },
      {
        label: "Certificates Due",
        value:
          summary
            .CERTIFICATES_EXPIRING_10_DAYS,
        icon: "certificate"
      },
      {
        label: "Compliance Tasks",
        value:
          summary
            .INCOMPLETE_COMPLIANCE_PRACTICES,
        icon: "shield-halved"
      },
      {
        label: "Low Stock",
        value: summary.LOW_STOCK_ITEMS,
        icon: "boxes-stacked"
      }
    ],
    [summary]
  );

  function openModule(moduleItem) {
    navigate(
      `/departments/${department.urlv}/${moduleItem.id}`
    );
  }

  return (
    <div className="content information-technology-page">
      <div className="information-technology-shell">
        <header className="information-technology-header">
          <button
            type="button"
            className="information-technology-back"
            onClick={() =>
              navigate("/departments")
            }
          >
            <FontAwesomeIcon
              icon="arrow-left"
            />

            <span>Departments</span>
          </button>

          <div className="information-technology-heading">
            <h1>{department.name}</h1>

            <p>
              {department.description}
            </p>
          </div>
        </header>

        {error && (
          <div className="information-technology-alert">
            <FontAwesomeIcon
              icon="triangle-exclamation"
            />

            <span>{error}</span>

            <button
              type="button"
              onClick={loadSummary}
            >
              Retry
            </button>
          </div>
        )}

        <section className="information-technology-summary">
          {summaryItems.map(item => (
            <article
              key={item.label}
              className="information-technology-summary-item"
            >
              <div className="information-technology-summary-icon">
                <FontAwesomeIcon
                  icon={item.icon}
                />
              </div>

              <div>
                <span>{item.label}</span>

                <strong>
                  {isLoading
                    ? "--"
                    : Number(
                        item.value || 0
                      ).toLocaleString()}
                </strong>
              </div>
            </article>
          ))}
        </section>

        <section className="information-technology-modules">
          <header className="information-technology-section-heading">
            <div>
              <h2>IT Management</h2>

              <p>
                Select an area to open its
                management workspace.
              </p>
            </div>
          </header>

          <div className="information-technology-module-grid">
            {informationTechnologyModules.map(
              moduleItem => (
                <button
                  key={moduleItem.id}
                  type="button"
                  className="information-technology-module-card"
                  onClick={() =>
                    openModule(moduleItem)
                  }
                >
                  <div className="information-technology-module-icon">
                    <FontAwesomeIcon
                      icon={moduleItem.icon}
                    />
                  </div>

                  <div className="information-technology-module-content">
                    <h3>
                      {moduleItem.name}
                    </h3>

                    <p>
                      {
                        moduleItem.description
                      }
                    </p>
                  </div>

                  <FontAwesomeIcon
                    className="information-technology-module-arrow"
                    icon="chevron-right"
                  />
                </button>
              )
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

export default InformationTechnology;
