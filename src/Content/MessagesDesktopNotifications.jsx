import { useEffect, useMemo, useRef, useState } from "react";
import api from "../API/api";
import socket from "../API/socket";
import { useAuth } from "../../Context/Context";

const TAB_STATE_KEY = "maetsMessagingTabState";
const SEEN_NOTIFICATIONS_KEY = "maetsSeenMessageNotifications";
const TAB_ACTIVE_MS = 12000;

function getJson(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback));
  } catch {
    return fallback;
  }
}

function setJson(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function getSeenNotifications() {
  try {
    return JSON.parse(sessionStorage.getItem(SEEN_NOTIFICATIONS_KEY) || "[]");
  } catch {
    return [];
  }
}

function rememberSeenNotification(messageId) {
  const seen = getSeenNotifications();
  const next = [...new Set([...seen, String(messageId)])].slice(-100);
  sessionStorage.setItem(SEEN_NOTIFICATIONS_KEY, JSON.stringify(next));
}

function isSeenNotification(messageId) {
  return getSeenNotifications().includes(String(messageId));
}

export default function MessagesDesktopNotifications() {
  const { user } = useAuth();

  const tabIdRef = useRef(
    crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`
  );

  const activeConversationIdRef = useRef(
    localStorage.getItem("activeMessagesConversationId")
  );

  const [users, setUsers] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [notificationSettings, setNotificationSettings] = useState(null);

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

  function updateThisTabState() {
    const state = getJson(TAB_STATE_KEY, {});

    state[tabIdRef.current] = {
      path: window.location.pathname,
      visible: document.visibilityState === "visible",
      focused: document.hasFocus(),
      activeConversationId:
        activeConversationIdRef.current ||
        localStorage.getItem("activeMessagesConversationId") ||
        null,
      lastSeen: Date.now()
    };

    setJson(TAB_STATE_KEY, state);
  }

  function cleanupOldTabs() {
    const state = getJson(TAB_STATE_KEY, {});
    const now = Date.now();

    Object.keys(state).forEach(tabId => {
      if (now - Number(state[tabId]?.lastSeen || 0) > TAB_ACTIVE_MS) {
        delete state[tabId];
      }
    });

    setJson(TAB_STATE_KEY, state);
    return state;
  }

  function isConversationMuted(conversationId) {
    const conversation = conversations.find(
      item => Number(item.Id) === Number(conversationId)
    );

    if (!conversation?.IsMuted) return false;
    if (!conversation.MutedUntil) return true;

    return new Date(conversation.MutedUntil) > new Date();
  }

  function isPayloadMuted(payload) {
  if (payload?.isMuted === true || payload?.IsMuted === true) {
    return true;
  }

  const mutedUntil = payload?.mutedUntil || payload?.MutedUntil;

  if (!mutedUntil) {
    return false;
  }

  return new Date(mutedUntil) > new Date();
}

function shouldSuppressNotification(payload) {
  if (
    isPayloadMuted(payload) ||
    isConversationMuted(payload.conversationId)
  ) {
    return true;
  }

  const state = cleanupOldTabs();
  const tabs = Object.values(state);
  const now = Date.now();

  const activeTabs = tabs.filter(tab =>
    now - Number(tab?.lastSeen || 0) <= TAB_ACTIVE_MS
  );

  const anyMaetsTabVisibleAndFocused = activeTabs.some(tab =>
    tab.visible === true &&
    tab.focused === true
  );

  if (anyMaetsTabVisibleAndFocused) {
    return true;
  }

  return false;
}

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

    async function loadConversations() {
      const res = await api.get("/api/messages/conversations", {
        params: { userId: currentDbUser.Id }
      });

      setConversations(Array.isArray(res.data) ? res.data : []);
    }

    loadConversations();

    socket.on("messages:conversation-updated", loadConversations);
    socket.on("messages:conversation-read", loadConversations);

    return () => {
      socket.off("messages:conversation-updated", loadConversations);
      socket.off("messages:conversation-read", loadConversations);
    };
  }, [currentDbUser?.Id]);

  useEffect(() => {
    if (!currentDbUser?.Id) return;

    async function loadSettings() {
      const res = await api.get("/api/messages/notifications/settings", {
        params: { userId: currentDbUser.Id }
      });

      setNotificationSettings(res.data);
    }

    loadSettings();
  }, [currentDbUser?.Id]);

  useEffect(() => {
    const handleActiveConversation = event => {
      activeConversationIdRef.current = event.detail?.conversationId || null;

      if (activeConversationIdRef.current) {
        localStorage.setItem(
          "activeMessagesConversationId",
          String(activeConversationIdRef.current)
        );
      }

      updateThisTabState();
    };

    const sync = () => updateThisTabState();

    window.addEventListener("messages-active-conversation", handleActiveConversation);
    window.addEventListener("focus", sync);
    window.addEventListener("blur", sync);
    document.addEventListener("visibilitychange", sync);

    const interval = setInterval(sync, 3000);
    sync();

    return () => {
      window.removeEventListener("messages-active-conversation", handleActiveConversation);
      window.removeEventListener("focus", sync);
      window.removeEventListener("blur", sync);
      document.removeEventListener("visibilitychange", sync);
      clearInterval(interval);

      const state = getJson(TAB_STATE_KEY, {});
      delete state[tabIdRef.current];
      setJson(TAB_STATE_KEY, state);
    };
  }, []);

  useEffect(() => {
    const channel = new BroadcastChannel("maets-messaging");

    channel.onmessage = event => {
      if (event.data?.type !== "open-conversation") return;

      localStorage.setItem("openConversationId", String(event.data.conversationId));

      if (window.location.pathname !== "/messages") {
        window.location.href = "/messages";
      } else {
        window.dispatchEvent(
          new CustomEvent("messages-open-conversation-request", {
            detail: { conversationId: event.data.conversationId }
          })
        );
      }

      window.focus();
    };

    return () => channel.close();
  }, []);

  useEffect(() => {
    if (!currentDbUser?.Id) return;

    const handleConversationUpdated = payload => {
      if (payload?.presenceOnly || payload?.readByUserId) return;

      if (!payload?.messageId || !payload?.conversationId || !payload?.senderUserId) {
        return;
      }

      if (Number(payload.senderUserId) === Number(currentDbUser.Id)) {
        return;
      }

      if (
        Array.isArray(payload.recipientUserIds) &&
        !payload.recipientUserIds.map(Number).includes(Number(currentDbUser.Id))
      ) {
        return;
      }

      if (isSeenNotification(payload.messageId)) {
        return;
      }

      if (shouldSuppressNotification(payload)) {
        rememberSeenNotification(payload.messageId);
        return;
      }

      if (
        !notificationSettings?.DesktopNotificationsEnabled ||
        !("Notification" in window) ||
        Notification.permission !== "granted"
      ) {
        return;
      }

      rememberSeenNotification(payload.messageId);

      const sender =
        payload.senderDisplayName ||
        users.find(u => Number(u.Id) === Number(payload.senderUserId))?.DISPLAY_NAME ||
        "New message";

      const preview = payload.previewText || "Sent you a message";

      const notification = new Notification(sender, {
        body: preview,
        tag: `chat-message-${payload.messageId}`,
        renotify: false,
        requireInteraction: false
      });

      notification.onclick = event => {
        event.preventDefault();

        const channel = new BroadcastChannel("maets-messaging");

        localStorage.setItem("openConversationId", String(payload.conversationId));

        channel.postMessage({
          type: "open-conversation",
          conversationId: payload.conversationId
        });

        channel.close();

        if (window.location.pathname !== "/messages") {
          window.location.href = "/messages";
        }

        window.focus();
        notification.close();
      };
    };

    socket.on("messages:conversation-updated", handleConversationUpdated);

    return () => {
      socket.off("messages:conversation-updated", handleConversationUpdated);
    };
  }, [currentDbUser?.Id, notificationSettings, users, conversations]);

  return null;
}