import "../../Design/Landing.css";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { Link } from "react-router";
import QuickAccessPanel from "./QuickAccessPanel.jsx";
import PayrollHolidaysPanel from "./PayrollHolidaysPanel.jsx";
import ResourceListPanel from "./ResourceListPanel.jsx";
import AnnouncementsEventsPanel from "./AnnouncementsEventsPanel.jsx";
import {
  internalResources,
  employeeResources
} from "./LandingData.js";

function Landing() {
  return (
    <div className="content landing-page">
      <div className="landing-shell">
      

        <section className="landing-content">
          <div className="landing-main-grid landing-main-grid-hr-focus">
            <div className="landing-left-column">
              <QuickAccessPanel />
              <AnnouncementsEventsPanel />
            </div>

            <aside className="landing-right-column landing-hr-column">
              <PayrollHolidaysPanel />
            </aside>
          </div>

          <ResourceListPanel
            title="Internal Resources"
            resources={internalResources}
          />

          <ResourceListPanel
            title="Employee Resources"
            subtitle="Public or external employee tools."
            resources={employeeResources}
          />
        </section>
      </div>
      <Link id="frequentAskButton" to="/frequently-asked" aria-label="Frequently Asked Questions">
        <FontAwesomeIcon icon="fa-question-circle" />
      </Link>
    </div>
  );
}

export default Landing;
