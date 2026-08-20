import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router";
import api from "../API/api";
import socket from "../API/socket";
import { useAuth } from "../../Context/Context";

export default function MessagesBadge() {
  const { user } = useAuth();
  const location = useLocation();

  const [users, setUsers] = useState([]);
  const [count, setCount] = useState(0);

  const activeConversationIdRef = useRef(
    localStorage.getItem("activeMessagesConversationId")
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

  async function loadUsers() {
    const res = await api.get("/api/messages/users");
    setUsers(Array.isArray(res.data) ? res.data : []);
  }

  async function loadUnreadCount(userId) {
    const res = await api.get("/api/messages/unread-count", {
      params: { userId }
    });

    setCount(Number(res.data?.UnreadCount || 0));
  }

  

  useEffect(() => {
    loadUsers();
  }, []);

  useEffect(() => {
    const handleActiveConversation = event => {
      const conversationId = event.detail?.conversationId || null;

      activeConversationIdRef.current = conversationId;

      if (conversationId) {
        localStorage.setItem("activeMessagesConversationId", String(conversationId));
      } else {
        localStorage.removeItem("activeMessagesConversationId");
      }
    };

    window.addEventListener(
      "messages-active-conversation",
      handleActiveConversation
    );

    return () => {
      window.removeEventListener(
        "messages-active-conversation",
        handleActiveConversation
      );
    };
  }, []);

  useEffect(() => {
    if (!currentDbUser?.Id) return;

    loadUnreadCount(currentDbUser.Id);

    const handleConversationUpdated = payload => {
  loadUnreadCount(currentDbUser.Id);
};

const handleConversationRead = payload => {
  loadUnreadCount(currentDbUser.Id);
};

    socket.on("messages:conversation-updated", handleConversationUpdated);
    socket.on("messages:conversation-read", handleConversationRead);

    return () => {
      socket.off("messages:conversation-updated", handleConversationUpdated);
      socket.off("messages:conversation-read", handleConversationRead);
    };
  }, [currentDbUser?.Id, location.pathname]);

  if (!count) return null;

  return (
    <span className="messages-nav-badge" style={{"padding-top": "10px", "padding-bottom": "12px", "padding-left": "8px", "padding-right": "8px"}}>
      {count > 99 ? "99+" : count}
    </span>
  );
}