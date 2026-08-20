//--------------------------IMPORTS-----------------------------//

import MainLayout from "../Layout/MainLayout"; // Main Layout component is used as the consistent layout for the application, providing a common structure and styling across different pages.
import { Route, Routes, Navigate, useLocation } from "react-router"; // React Router components for defining routes, handling navigation, and managing the application's routing logic.
import Landing from "../Content/Landing/Landing"; // Landing / Dashboard component serves as the initial page that users are presented with upon accessing the web application.
import Directory from "../Content/Directory"; // Directory component handles the display of employee contact information, allowing users to search and view said information in a structured manner.
import LoggedOut from "../Content/LoggedOut"; // LoggedOut Comoponent handles the logged out state of the application, provi
import { useAuth } from "../../Context/Context"; // Context component is a custom hook for accessing authentication-related data and functions or settings, enabling component continuity and state management related to user authentication or settings.
import Account from "../Content/Account"; // Account component handles the display and while not currently implemented, management of user account information, allowing users to view and potentially update their personal details.
import Settings from "../Content/Settings"; // Settings component handles the display and management of application settings allowing administrative users to configure the web application according to preferences or requirements. Also allowing users to customize their experience within the applicaiton.
import FrequentlyAsked from "../Content/FrequentlyAsked.jsx"; // FrequentlyAsked component handles the display of frequently asked questions, providing users with a resource to find answers to common inquiries or issues related and non-related to the web application.
import StatusPage from "../Content/StatusPage.jsx"; // StatusPage component handles the display of the current staus of muultiple services from other servers, providing usres with up-to-date information on the availability and performance of these services, helping them understand any potential issues or disruptions that may be affecting their application experience.
import DocumentManagement from "../Content/DocumentManagement.jsx"; // DocumentManagement component handles the display and management of documents within the web application, allowing users to upload, organize, and access important files or resources in a centralized manner. This component was created as a possible solution to replace the current document management system OpenKM.
import Departments from "../Content/Departments.jsx"; // Departments component handles the display and management of departments within the web application, allowing users to view and manage department-related information in a centralized manner. This component was created as a possible solution to replace the current department management system OpenKM.
import Messaging from "../Content/Messaging.jsx";
import SitePresence from "../Content/SitePresence.jsx";
import MessagesDesktopNotifications from "../Content/MessagesDesktopNotifications.jsx";
import NotificationPermissionNudge from "../Content/NotificationPermissionNudge.jsx";
import DepartmentModules from "../Content/DepartmentModules.jsx"; // DepartmentModules component handles the display and management of department modules within the web application, allowing users to view and manage specific modules related to departments in a centralized manner. This component was created as a possible solution to replace the current department management system OpenKM.
import DepartmentDetails from "../Content/DepartmentDetails.jsx"; // DepartmentDetails component handles the display and management of department details within the web application, allowing users to view and manage specific department-related information in a centralized manner. This component was created as a possible solution to replace the current department management system OpenKM.
import Certificates from "../Content/Certificates.jsx"; // Certificates component handles the display and management of certificates within the web application, allowing users to view and manage their certificates in a centralized manner. This component was created as a possible solution to replace the current certificate management system OpenKM.
function PublicOnlyRoute({ children }) {
  const { user, loading } = useAuth();

  if (loading) return <p>Loading...</p>;

  if (user) {
    return <Navigate to="/" replace />;
  }

  return children;
}

function RequireAuth({ children }) {
  const { user, loading } = useAuth();

  if (loading) return <p>Loading...</p>;

  if (!user) {
    return <Navigate to="/" replace />;
  }

  return children;
}

function App() {
  const location = useLocation();
  const { user } = useAuth();
  const hideLayout = location.pathname === "/logged-out";

  return (
    <>
      { user && <SitePresence />}
       {user && <MessagesDesktopNotifications />}
       {user && <NotificationPermissionNudge />}
      {!hideLayout && <MainLayout />}
     

      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/myAccount" element={<RequireAuth><Account /></RequireAuth>} />
        <Route path="/directory" element={<Directory />} />
        <Route path="/status" element={<StatusPage />} />
        <Route path="/settings" element={<RequireAuth><Settings /></RequireAuth>} />
        <Route path="/certificates" element={<RequireAuth> <Certificates/> </RequireAuth>} />
        <Route path="/departments" element={<RequireAuth><Departments /></RequireAuth>} />
        <Route path="/departments/:name" element={<RequireAuth><DepartmentDetails /></RequireAuth>}/>
        <Route path="/departments/:name/:moduleId" element={<RequireAuth><DepartmentModules/></RequireAuth>}/>
        <Route path="/frequently-asked" element={<FrequentlyAsked />} />
        <Route path="/document-management" element={<RequireAuth><DocumentManagement/></RequireAuth>}/>
        <Route path="/messages" element={<RequireAuth><Messaging /></RequireAuth>} />
       

        <Route path="/logged-out" element={<LoggedOut />} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}

export default App;