import Login from "../Content/Login"; // Imports the login screen.
import MainLayout from "../Layout/MainLayout"; // Imports the shared page layout.
import { Route, Routes, Navigate, useLocation } from "react-router"; // Imports routing components and location access.
import Landing from "../Content/Landing/Landing"; // Imports the landing page.
import Directory from "../Content/Directory"; // Imports the directory page.
import LoggedOut from "../Content/LoggedOut"; // Imports the signed-out page.
import { useAuth } from "../../Context/Context"; // Imports the authentication hook.
import Settings from "../Content/Settings"; // Imports the settings page.
import Account from "../Content/Account"; // Imports the account page.
import FrequentlyAsked from "../Content/FrequentlyAsked"; // Imports the FAQ page.
import DocumentManagement from "../Content/DocumentManagement"; // Imports the document management page.

// Restricts these routes to signed-out visitors.
function PublicOnlyRoute({ children }) { // Defines the public-route guard.
  const { user, loading } = useAuth(); // Reads the current authentication state.
  if (loading) return <p>Loading...</p>; // Shows a message while authentication loads.
  return user ? <Navigate to="/" replace /> : children; // Sends signed-in users home or renders the public page.
} // Ends the public-route guard.

// Restricts these routes to signed-in visitors.
function RequireAuth({ children }) { // Defines the protected-route guard.
  const { user, loading } = useAuth(); // Reads the current authentication state.
  if (loading) return <p>Loading...</p>; // Shows a message while authentication loads.
  return user ? children : <Navigate to="/login" replace />; // Renders protected content or redirects to login.
} // Ends the protected-route guard.

// Configures the application layout and page routes.
function App() { // Defines the root application component.
  const { pathname } = useLocation(); // Reads the current URL path.
  const hideLayout = ["/login", "/login/admin", "/logged-out"].includes(pathname); // Hides the layout on standalone pages.

  return ( // Starts rendering the application.
    <> {/* Groups layout and routes without an extra element. */}
      {!hideLayout && <MainLayout />} {/* Renders the shared layout when appropriate. */}
      <Routes> {/* Defines the application's route table. */}
        <Route path="/" element={<Landing />} /> {/* Maps the root path to the landing page. */}
        <Route path="/directory" element={<Directory />} /> {/* Maps the directory path to its page. */}
        <Route path="/myAccount" element={<RequireAuth><Account /></RequireAuth>} /> {/* Protects the account page. */}
        <Route path="/frequently-asked" element={<FrequentlyAsked />} /> {/* Maps the FAQ path to its page. */}
        <Route path="/document-management" element={<RequireAuth><DocumentManagement /></RequireAuth>} /> {/* Protects document management. */}
        <Route path="/settings" element={<RequireAuth><Settings /></RequireAuth>} /> {/* Protects the settings page. */}
        <Route path="/login" element={<PublicOnlyRoute><Login /></PublicOnlyRoute>} /> {/* Maps the standard login path. */}
        <Route path="/login/admin" element={<PublicOnlyRoute><Login /></PublicOnlyRoute>} /> {/* Maps the admin login path. */}
        <Route path="/logged-out" element={<LoggedOut />} /> {/* Maps the signed-out path. */}
        <Route path="*" element={<Navigate to="/" replace />} /> {/* Redirects unknown paths to the landing page. */}
      </Routes> {/* Ends the route table. */}
    </> // Ends the grouping fragment.
  ); // Ends the component render expression.
} // Ends the root application component.

export default App; // Exports the root application component.
