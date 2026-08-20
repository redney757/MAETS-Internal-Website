import "../Design/MainLayout.css";
import Logo from "../assets/Logo.avif";
import { NavLink } from "react-router-dom";
import { useAuth } from "../../Context/Context";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import MessagesBadge from "../Content/MessagesBadge";

function MainLayout() {
  const {
    user,
    login,
    logout,
    canAccessDMS
  } = useAuth();

  async function handleLogout() {
    try {
      console.log("Logging out user:", user);
      await logout();
    } catch (error) {
      console.error("Logout failed:", error);
    }
  }

  function getNavLinkClass({ isActive }) {
    return isActive
      ? "navigationLink selected"
      : "navigationLink";
  }

  function getNamedNavLinkClass(name) {
    return ({ isActive }) =>
      isActive
        ? `navigationLink ${name} selected`
        : `navigationLink ${name}`;
  }

  function toggleNavigation() {
    const sideNav =
      document.querySelector(".sideNAVDiv");

    const navigationLinks =
      document.querySelectorAll(".navigationLink");

    const rootElement =
      document.getElementById("root");

    const collapseButton =
      document.getElementById("collapseNavButton");

    if (
      !sideNav ||
      !rootElement ||
      !collapseButton
    ) {
      return;
    }

    sideNav.classList.toggle("collapsed");

    const isCollapsed =
      sideNav.classList.contains("collapsed");

    rootElement.classList.toggle(
      "collapsed",
      isCollapsed
    );

    navigationLinks.forEach(link => {
      link.classList.toggle(
        "collapsed",
        isCollapsed
      );
    });

    collapseButton.innerHTML =
      isCollapsed ? "&rarr;" : "&larr;";
  }

  const username = String(
    user?.username ||
    user?.AD_USERNAME ||
    ""
  ).toLowerCase();

  const canAccessDepartments =
    username === "readmin" ||
    username === "ntadmin";

  return (
    <>
      <header
        id="headerDiv"
        className="header"
      >
        <div id="logoDiv">
          <img
            id="MAETSLOGO"
            src={Logo}
            alt="MAETS logo"
          />
        </div>
      </header>

      <div className="sideNAVDiv nav">
        <div id="closeButtonWrapper">
          <button
            id="collapseNavButton"
            type="button"
            onClick={toggleNavigation}
            aria-label="Collapse navigation"
          >
            &larr;
          </button>
        </div>

        <div id="navWrapper">
          <nav id="mainNav">
            <NavLink
              className={getNamedNavLinkClass("home")}
              to="/"
              end
            >
              <FontAwesomeIcon icon="home" />

              <span className="navText">
                Dashboard
              </span>
            </NavLink>

            <NavLink
              className={getNamedNavLinkClass("directory")}
              to="/directory"
            >
              <FontAwesomeIcon icon="contact-book" />

              <span className="navText">
                Directory
              </span>
            </NavLink>

            {user && canAccessDMS() && (
              <NavLink
                className={getNamedNavLinkClass("DMS")}
                to="/document-management"
              >
                <FontAwesomeIcon icon="file" />

                <span className="navText">
                  MAETS DMS
                </span>
              </NavLink>
            )}

            {user && (
              <NavLink
                className={getNamedNavLinkClass("messaging")}
                to="/messages"
              >
                <FontAwesomeIcon icon="envelope" />

                <span className="navText">
                  Messaging
                </span>

                <MessagesBadge />
              </NavLink>
            )}

            {canAccessDepartments && (
              <NavLink
                className={getNamedNavLinkClass("departments")}
                to="/departments"
              >
                <FontAwesomeIcon icon="building" />

                <span className="navText">
                  Departments
                </span>
              </NavLink>
            )}

            {canAccessDepartments && (
              <NavLink
                className={getNamedNavLinkClass("certificates")}
                to="/certificates"
              >
                <FontAwesomeIcon icon="certificate" />

                <span className="navText">
                  Certificates
                </span>
              </NavLink>
            )}

            {user ? (
              <div id="accountLogoutDiv">
                <div id="navLinkWrapper">
                  <NavLink
                    className={getNamedNavLinkClass("myAccount")}
                    to="/myAccount"
                  >
                    <FontAwesomeIcon icon="user" />

                    <span className="navText">
                      Account
                    </span>
                  </NavLink>

                  <NavLink
                    className={getNamedNavLinkClass("settings")}
                    to="/settings"
                  >
                    <FontAwesomeIcon icon="cog" />

                    <span className="navText">
                      Settings
                    </span>
                  </NavLink>
                </div>

                <button
                  type="button"
                  className="navigationLink logout"
                  onClick={handleLogout}
                >
                  <FontAwesomeIcon icon="sign-out-alt" />

                  <span className="navText">
                    Logout
                  </span>
                </button>
              </div>
            ) : (
              <div id="loginDiv">
                <hr />

                <button
                  type="button"
                  className="navigationLink login"
                  onClick={login}
                >
                  <FontAwesomeIcon icon="sign-in-alt" />

                  <span className="navText">
                    Login
                  </span>
                </button>
              </div>
            )}
          </nav>
        </div>
      </div>
    </>
  );
}

export default MainLayout;