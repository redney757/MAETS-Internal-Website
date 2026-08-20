import { useEffect, useMemo, useState } from "react";
import api from "../API/api";
import { useAuth } from "../../Context/Context";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";

export default function NotificationPermissionNudge() {
  const { user } = useAuth();

  const [users, setUsers] = useState([]);
  const [settings, setSettings] = useState(null);
  const [dismissed, setDismissed] = useState(() => {
  return localStorage.getItem("notificationPermissionNudgeDismissed") === "1";
});
  const [permission, setPermission] = useState(
    "Notification" in window ? Notification.permission : "unsupported"
  );

  const currentDbUser = useMemo(() => {
    if (!user || users.length === 0) return null;

    const username = String(user.username || user.AD_USERNAME || "").toLowerCase();
    const email = String(user.email || user.EMAIL || "").toLowerCase();
    const displayName = String(user.displayName || user.DISPLAY_NAME || "").toLowerCase();

    return users.find(dbUser =>
      String(dbUser.AD_USERNAME || "").toLowerCase() === username ||
      String(dbUser.EMAIL || "").toLowerCase() === email ||
      String(dbUser.DISPLAY_NAME || "").toLowerCase() === displayName
    );
  }, [user, users]);

  const isEdge = navigator.userAgent.includes("Edg/");

  useEffect(() => {
    if (!user) return;

    async function loadUsers() {
      const res = await api.get("/api/messages/users");
      setUsers(Array.isArray(res.data) ? res.data : []);
    }

    loadUsers();
  }, [user]);

  useEffect(() => {
    if (!currentDbUser?.Id) return;

    async function loadSettings() {
      const res = await api.get("/api/messages/notifications/settings", {
        params: { userId: currentDbUser.Id }
      });

      setSettings(res.data);
    }

    loadSettings();
  }, [currentDbUser?.Id]);

  async function allowNotifications() {
    if (!("Notification" in window)) {
      setPermission("unsupported");
      return;
    }

    if (!window.isSecureContext) {
      setPermission("insecure");
      return;
    }

    const result = await Notification.requestPermission();

    setPermission(result);

    if (result !== "granted") {
      return;
    }

    if (currentDbUser?.Id) {
      await api.put("/api/messages/notifications/settings", {
        userId: currentDbUser.Id,
        desktopNotificationsEnabled: true,
        browserNotificationsEnabled: true,
        soundEnabled: true
      });
    }

    new Notification("Notifications enabled", {
      body: "You will receive desktop notifications for new messages."
    });

localStorage.setItem("notificationPermissionNudgeDismissed", "1");
setDismissed(true);
  }

if (!user || dismissed) return null;
if (!settings) return null;
if (!settings.DesktopNotificationsEnabled) return null;
if (settings.BrowserNotificationsEnabled === false) return null;
if (permission !== "default") return null;

  return (
    <div className="notification-permission-modal-backdrop">
      <div className="notification-permission-modal">
        <div className="notification-permission-icon">
          <FontAwesomeIcon icon="bell" />
        </div>

        <h2>Enable desktop notifications?</h2>

        <p>
          MAETS can alert you when you receive new messages while the site is not active.
        </p>

        {isEdge ? (
          <div className="notification-edge-note">
            If you're using Microsoft Edge, your browser may not show the standard permission prompt upon clicking "Allow". Instead, please click the bell icon in the address bar in the top right corner and select "Allow" to enable notifications for this site.  
            <strong> Allow</strong>.
          </div>
        ) : (
          <div className="notification-edge-note">
            Your browser may ask you to allow notifications. Choose
            <strong> Allow</strong> to receive message alerts.
          </div>
        )}

        <div className="notification-permission-actions">
          <button
            type="button"
            className="notification-primary-button"
            onClick={allowNotifications}
          >
            Allow Notifications
          </button>

          <button
            type="button"
            className="notification-secondary-button"
            onClick={() => {
  localStorage.setItem("notificationPermissionNudgeDismissed", "1");
  setDismissed(true);
}}
          >
            Not Now
          </button>
        </div>

        {permission === "default" && (
          <small>
            Browser permission status: waiting for approval
          </small>
        )}

        {permission === "insecure" && (
          <small>
            Notifications require HTTPS.
          </small>
        )}
      </div>
    </div>
  );
}