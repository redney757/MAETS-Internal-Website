//Imports necessary modules and components for the main Layout
import "../Design/MainLayout.css";
import Logo from "../assets/Logo.avif";
import { NavLink } from "react-router-dom";
import { useAuth } from "../../Context/Context";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { LayoutDashboard, NotebookText, Folder, Settings, LogOut } from "lucide-react";
function MainLayout() {
  const { hasPermission } = useAuth();
  const {
    user,
    login,
    logout,
    
  } = useAuth();

  async function handleLogout() {
    try {
      console.log("Logging out user:", user);
      await logout();
    } catch (error) {
      console.error("Logout failed:", error);
    }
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
        {
           user && (
            
             <div className="currentUserDiv">
          <p className="userFirstInitial">{user?.givenName?.trim().charAt(0).toUpperCase()}</p>
          <p>{user?.displayName}</p>

        </div>
            
          )
        }
       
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
              <LayoutDashboard size={18} strokeWidth={2} />
              <span className="navText">
                Dashboard
              </span>
            </NavLink>

            <NavLink
              className={getNamedNavLinkClass("directory")}
              to="/directory"
            >
              <NotebookText size={18} strokeWidth={2} />
              <span className="navText">
                Directory
              </span>
            </NavLink>

            {hasPermission("dms.view") && (
              <NavLink
                className={getNamedNavLinkClass("DMS")}
                to="/document-management"
              >
                  <Folder size={18} strokeWidth={2} />

                <span className="navText">
                  DMS
                </span>
              </NavLink>
            )}

            {user ? (
              <div id="accountLogoutDiv">
                <div id="navLinkWrapper">
                 
                  { hasPermission("int.settings.edit") && (
                    <>
                    <NavLink
                    className={getNamedNavLinkClass("settings")}
                    to="/settings"
                  >
                    <Settings size={18} strokeWidth={2} />

                    <span className="navText">
                      Settings
                    </span>
                  </NavLink>
                    </>
                  )}
                  
                </div>

                <button
                  type="button"
                  className="navigationLink logout"
                  onClick={handleLogout}
                >
                  <LogOut size={18} strokeWidth={2} />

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