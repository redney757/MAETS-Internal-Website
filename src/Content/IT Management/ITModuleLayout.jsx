import {
  FontAwesomeIcon
} from "@fortawesome/react-fontawesome";

import {
  useNavigate
} from "react-router-dom";

import "../../Design/ITModuleLayout.css";

function ITModuleLayout({
  department,
  module,
  children
}) {
  const navigate = useNavigate();

  const safeDepartment =
    department || {
      name: "Department",
      urlv: ""
    };

  const safeModule =
    module || {
      name: "Module",
      description: "",
      icon: "circle"
    };

  function handleBack() {
    navigate(
      safeDepartment.urlv
        ? `/departments/${safeDepartment.urlv}`
        : "/departments"
    );
  }

  return (
    <div className="it-module-shell">
      <header className="it-module-header">
        <button
          type="button"
          className="it-module-back-button"
          onClick={handleBack}
        >
          <FontAwesomeIcon
            icon="arrow-left"
          />

          <span>
            {safeDepartment.name}
          </span>
        </button>

        <div className="it-module-heading">
          <div className="it-module-heading-icon">
            <FontAwesomeIcon
              icon={
                safeModule.icon ||
                "circle"
              }
            />
          </div>

          <div>
            <h1>
              {safeModule.name}
            </h1>

            {safeModule.description && (
              <p>
                {
                  safeModule.description
                }
              </p>
            )}
          </div>
        </div>
      </header>

      <main className="it-module-content">
        {children}
      </main>
    </div>
  );
}

export default ITModuleLayout;
