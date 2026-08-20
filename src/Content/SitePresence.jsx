import { useEffect, useMemo, useState } from "react";
import api from "../API/api";
import socket from "../API/socket";
import { useAuth } from "../../Context/Context";

export default function SitePresence() {
  const { user } = useAuth();
  const [users, setUsers] = useState([]);

  useEffect(() => {
    if (!user) return;

    async function loadUsers() {
      const res = await api.get("/api/messages/users");
      setUsers(Array.isArray(res.data) ? res.data : []);
    }

    loadUsers();
  }, [user]);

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

  useEffect(() => {
    if (!currentDbUser?.Id) return;

    if (!socket.connected) {
      socket.connect();
    }

    socket.emit("messages:online", {
      userId: currentDbUser.Id
    });

    const handleBeforeUnload = () => {
      socket.emit("messages:offline", {
        userId: currentDbUser.Id
      });
    };

    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [currentDbUser?.Id]);

  return null;
}