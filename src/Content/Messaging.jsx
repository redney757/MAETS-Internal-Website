import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import api from "../API/api";
import socket from "../API/socket";
import { useAuth } from "../../Context/Context";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import "../Design/Messaging.css";

export default function Messaging() {
  const { user } = useAuth();

  const [conversations, setConversations] = useState([]);
  const [users, setUsers] = useState([]);
  const [participants, setParticipants] = useState([]);
  const [messages, setMessages] = useState([]);

  const [selectedConversation, setSelectedConversation] = useState(null);
  const [messageText, setMessageText] = useState("");
  const [replyTo, setReplyTo] = useState(null);

  const [conversationSearch, setConversationSearch] = useState("");
  const [userSearch, setUserSearch] = useState("");

  const [showNewMenu, setShowNewMenu] = useState(false);
  const [composeMode, setComposeMode] = useState(null);

  const [groupTitle, setGroupTitle] = useState("");
  const [selectedUserIds, setSelectedUserIds] = useState([]);

  const [showGroupPanel, setShowGroupPanel] = useState(false);
  const [loading, setLoading] = useState(true);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [error, setError] = useState("");

  const [notificationSettings, setNotificationSettings] = useState(null);
  const [typingUsers, setTypingUsers] = useState([]);

  const [showOwnerTransferModal, setShowOwnerTransferModal] = useState(false);
  const [pendingLeaveAction, setPendingLeaveAction] = useState(null);
  const [nextOwnerUserId, setNextOwnerUserId] = useState("");

  const [conversationMenuOpen, setConversationMenuOpen] = useState(null);
  const [chatMenuOpen, setChatMenuOpen] = useState(false);
  const [messageEditMode, setMessageEditMode] = useState(false);
  const [selectedMessageIds, setSelectedMessageIds] = useState([]);
  const [recoverableConversations, setRecoverableConversations] = useState([]);
  const [showRecoverModal, setShowRecoverModal] = useState(false);
  const chatBodyRef = useRef(null);
  const forceScrollToBottomRef = useRef(false);
  const ignoreScrollEventsRef = useRef(false);
  const shouldStickToBottomRef = useRef(true);
  const typingTimeoutRef = useRef(null);
  const openingConversationRef = useRef(false);
  const messageInputRef = useRef(null);
  const [recoverPromptConversation, setRecoverPromptConversation] = useState(null);
const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [hasNewMessagesBelow, setHasNewMessagesBelow] = useState(false);
const [pendingConversation, setPendingConversation] = useState(null);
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

const emojiPickerRef = useRef(null);
const emojiButtonRef = useRef(null);
const emojiList = [
  "😀","😃","😄","😁","😆","😅","😂","🤣","😊","😇",
  "🙂","🙃","😉","😍","🥰","😘","😗","😙","😚","😋",
  "😛","😜","🤪","😝","🤑","🤗","🤔","🤐","🤨","😐",
  "😑","😶","😏","😒","🙄","😬","🤥","😌","😔","😪",
  "🤤","😴","😷","🤒","🤕","🤢","🤮","🤧","🥵","🥶",
  "🥴","😵","🤯","🤠","🥳","😎","🤓","🧐","😕","😟",
  "🙁","☹️","😮","😯","😲","😳","🥺","😦","😧","😨",
  "😰","😥","😢","😭","😱","😖","😣","😞","😓","😩",
  "😫","🥱","😤","😡","😠","🤬","😈","👿","💀","☠️",
  "👍","👎","👌","🤌","🤏","✌️","🤞","🤟","🤘","🤙",
  "👈","👉","👆","👇","☝️","✋","🤚","🖐️","🖖","👋",
  "🤝","👏","🙌","👐","🤲","🙏","✍️","💪","🦾","🖕",
  "❤️","🧡","💛","💚","💙","💜","🖤","🤍","🤎","💔",
  "❣️","💕","💞","💓","💗","💖","💘","💝","💟","✅",
  "❌","⚠️","🚨","🔥","⭐","🌟","💯","🎉","🎊","📌",
  "📎","📢","🔔","🕐","📅","📞","💻","🖥️","📱","📧"
];
  const currentUserId = currentDbUser?.Id;

  function findExistingDirectConversation(userId) {
  return conversations.find(item =>
    item.ConversationType === "DIRECT" &&
    Number(item.OtherUserId) === Number(userId)
  );
}
useEffect(() => {
  function handleOpenConversationRequest(event) {
    const conversationId = event.detail?.conversationId;

    if (!conversationId || conversations.length === 0) return;

    const conversation = conversations.find(
      item => Number(item.Id) === Number(conversationId)
    );

    if (!conversation) return;

    openConversation(conversation);
  }

  window.addEventListener(
    "messages-open-conversation-request",
    handleOpenConversationRequest
  );

  return () => {
    window.removeEventListener(
      "messages-open-conversation-request",
      handleOpenConversationRequest
    );
  };
}, [conversations.length, currentUserId]);


  const latestOwnMessageId = useMemo(() => {
    const ownMessages = messages.filter(message =>
      Number(message.SenderUserId) === Number(currentUserId) &&
      !message.IsDeleted &&
      message.MessageType !== "SYSTEM"
    );

    return ownMessages.length ? ownMessages[ownMessages.length - 1].Id : null;
  }, [messages, currentUserId]);
useEffect(() => {
  function handleOutsidePointerDown(event) {
    const clickedPicker = emojiPickerRef.current?.contains(event.target);
    const clickedButton = emojiButtonRef.current?.contains(event.target);

    if (!clickedPicker && !clickedButton) {
      setShowEmojiPicker(false);
    }
  }

  document.addEventListener("pointerdown", handleOutsidePointerDown, true);

  return () => {
    document.removeEventListener("pointerdown", handleOutsidePointerDown, true);
  };
}, []);
  useEffect(() => {
    loadInitialData();
  }, []);

  useEffect(() => {
    if (!currentUserId) return;

    refreshConversations();
    loadNotificationSettings();
  }, [currentUserId]);

  useEffect(() => {
    if (!currentUserId || conversations.length === 0) return;

    const openConversationId = localStorage.getItem("openConversationId");
    if (!openConversationId) return;

    const conversation = conversations.find(item => Number(item.Id) === Number(openConversationId));
    if (!conversation) return;

    localStorage.removeItem("openConversationId");
    openConversation(conversation);
  }, [currentUserId, conversations.length]);

  useEffect(() => {
    function closeMenus() {
      setConversationMenuOpen(null);
      setChatMenuOpen(false);
    }

    window.addEventListener("click", closeMenus);
    return () => window.removeEventListener("click", closeMenus);
  }, []);

  useEffect(() => {
    if (!currentUserId) return;

    const handlePresenceChanged = payload => {
      setUsers(prev => prev.map(item =>
        Number(item.Id) === Number(payload.userId)
          ? { ...item, IsOnline: payload.isOnline }
          : item
      ));

      setParticipants(prev => prev.map(item =>
        Number(item.UserId) === Number(payload.userId)
          ? { ...item, IsOnline: payload.isOnline }
          : item
      ));

      setConversations(prev => prev.map(item => {
        if (item.ConversationType === "DIRECT" && Number(item.OtherUserId) === Number(payload.userId)) {
          return { ...item, IsOnline: payload.isOnline };
        }

        return item;
      }));

      setSelectedConversation(prev => {
        if (prev?.ConversationType === "DIRECT" && Number(prev.OtherUserId) === Number(payload.userId)) {
          return { ...prev, IsOnline: payload.isOnline };
        }

        return prev;
      });
    };

    const handleConversationUpdated = async payload => {
      if (payload?.presenceOnly) {
        await refreshConversations();
        return;
      }

      const currentChatIsOpen =
        selectedConversation?.Id &&
        payload.conversationId &&
        Number(selectedConversation.Id) === Number(payload.conversationId);

      const fromSomeoneElse =
        payload.senderUserId &&
        Number(payload.senderUserId) !== Number(currentUserId);

      const userIsActuallyViewingConversation =
        currentChatIsOpen &&
        window.location.pathname === "/messages" &&
        document.visibilityState === "visible";

      if (userIsActuallyViewingConversation && fromSomeoneElse) {
        await markConversationReadLocal(selectedConversation.Id, true);
        await loadMessages(selectedConversation.Id);

        setConversations(prev => prev.map(item =>
          Number(item.Id) === Number(selectedConversation.Id)
            ? { ...item, UnreadCount: 0 }
            : item
        ));

        return;
      }

      await refreshConversations();

      if (currentChatIsOpen) {
        await loadMessages(selectedConversation.Id);
      }
    };

    const handleConversationRead = async payload => {
      if (selectedConversation?.Id && Number(selectedConversation.Id) === Number(payload.conversationId)) {
        await loadMessages(selectedConversation.Id);
      }

      await refreshConversations();
    };

    socket.on("messages:presence-changed", handlePresenceChanged);
    socket.on("messages:conversation-updated", handleConversationUpdated);
    socket.on("messages:conversation-read", handleConversationRead);

    return () => {
      socket.off("messages:presence-changed", handlePresenceChanged);
      socket.off("messages:conversation-updated", handleConversationUpdated);
      socket.off("messages:conversation-read", handleConversationRead);
    };
  }, [currentUserId, selectedConversation?.Id]);

  useEffect(() => {
    if (!selectedConversation?.Id || !currentUserId) return;

    socket.emit("messages:join-conversation", {
      conversationId: selectedConversation.Id
    });

    const handleRefresh = payload => {
      if (Number(payload.conversationId) !== Number(selectedConversation.Id)) return;

      const shouldStick = shouldStickToBottomRef.current || isNearBottom();
      setMessages(payload.messages || []);

      requestAnimationFrame(() => {
        if (shouldStick) {
          scrollToBottom(false);
        } else {
          setShowScrollBottom(true);
          setHasNewMessagesBelow(true);
        }
      });
    };

    const handleTyping = payload => {
      if (Number(payload.userId) === Number(currentUserId)) return;

      setTypingUsers(prev => {
        const exists = prev.some(item => Number(item.userId) === Number(payload.userId));
        if (exists) return prev;
        return [...prev, payload];
      });
    };

    const handleStopTyping = payload => {
      setTypingUsers(prev => prev.filter(item => Number(item.userId) !== Number(payload.userId)));
    };

    socket.on("messages:refresh", handleRefresh);
    socket.on("messages:typing", handleTyping);
    socket.on("messages:stop-typing", handleStopTyping);

    return () => {
      socket.emit("messages:leave-conversation", {
        conversationId: selectedConversation.Id
      });

      socket.off("messages:refresh", handleRefresh);
      socket.off("messages:typing", handleTyping);
      socket.off("messages:stop-typing", handleStopTyping);

      setTypingUsers([]);
    };
  }, [selectedConversation?.Id, currentUserId]);

  useLayoutEffect(() => {
    if (!selectedConversation?.Id) return;
    if (messagesLoading) return;

    const timer = setTimeout(() => {
      if (
        openingConversationRef.current ||
        forceScrollToBottomRef.current ||
        shouldStickToBottomRef.current
      ) {
        scrollToBottom(false);
      }
    }, 50);

    return () => clearTimeout(timer);
  }, [selectedConversation?.Id, messages.length, messagesLoading]);

  useEffect(() => {
    if (!messageInputRef.current) return;

messageInputRef.current.style.height = "auto";
    messageInputRef.current.style.height = `${Math.min(messageInputRef.current.scrollHeight, 180)}px`;
  }, [messageText]);
function formatConversationTime(value) {
  if (!value) return "";

  const messageDate = new Date(value);
  const now = new Date();

  if (Number.isNaN(messageDate.getTime())) return "";

  const diffMs = now.getTime() - messageDate.getTime();
  const diffHours = diffMs / (1000 * 60 * 60);
  const diffDays = diffMs / (1000 * 60 * 60 * 24);

  if (diffHours < 24) {
    return messageDate.toLocaleTimeString(undefined, {
      hour: "numeric",
      minute: "2-digit"
    });
  }

  if (diffDays < 2) {
    return "Yesterday";
  }

  if (diffDays < 7) {
    return messageDate.toLocaleDateString(undefined, {
      weekday: "short"
    });
  }

  return messageDate.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric"
  });
}
  async function loadInitialData() {
    try {
      setLoading(true);
      setError("");

      const usersRes = await api.get("/api/messages/users");
      setUsers(Array.isArray(usersRes.data) ? usersRes.data : []);
    } catch (err) {
      console.error("Failed to load users:", err);
      setError("Failed to load users.");
    } finally {
      setLoading(false);
    }
  }

  async function loadNotificationSettings() {
    if (!currentUserId) return;

    const res = await api.get("/api/messages/notifications/settings", {
      params: { userId: currentUserId }
    });

    setNotificationSettings(res.data);
  }

  async function refreshConversations() {
    if (!currentUserId) return;

    const res = await api.get("/api/messages/conversations", {
      params: { userId: currentUserId }
    });

    setConversations(Array.isArray(res.data) ? res.data : []);
  }
  function daysLeftUntilDeleted(leftAt, retentionDays = 30) {
   if (!leftAt) return "Unknown"
   const deletedDate = new Date(leftAt)

   if (Number.isNaN(deletedDate.getTime())) {
    return "Unknown"
   }
   const deleteAt = new Date(deletedDate)
   deleteAt.setDate(deleteAt.getDate() + retentionDays)

   const now = new Date()
   const msLeft = deleteAt.getTime() - now.getTime()
   const daysLeft = Math.ceil(msLeft / (1000 * 60 * 60 * 24))

   if (daysLeft <= 0) {
    return "Deletes today"
   }
   if (daysLeft === 1) {
    return "1 day left"
   }
   return `${daysLeft} days left`
  }
  async function markConversationReadLocal(conversationId, emitSocket = true) {
    if (!currentUserId || !conversationId) return;

    await api.post(`/api/messages/conversations/${conversationId}/read`, {
      userId: currentUserId
    });

    setConversations(prev => prev.map(item =>
      Number(item.Id) === Number(conversationId)
        ? { ...item, UnreadCount: 0 }
        : item
    ));

    if (emitSocket) {
      socket.emit("messages:conversation-read", {
        conversationId,
        userId: currentUserId
      });
    }
  }

  async function openConversation(conversation) {
    openingConversationRef.current = true;
    forceScrollToBottomRef.current = true;
    shouldStickToBottomRef.current = true;
    ignoreScrollEventsRef.current = true;

    setSelectedConversation(conversation);
    setConversationMenuOpen(null);
    setChatMenuOpen(false);
    setMessageEditMode(false);
    setSelectedMessageIds([]);

    window.dispatchEvent(new CustomEvent("messages-active-conversation", {
      detail: { conversationId: conversation.Id }
    }));

    localStorage.setItem("activeMessagesConversationId", String(conversation.Id));

    setReplyTo(null);
    setShowGroupPanel(false);
    setParticipants([]);
    setTypingUsers([]);
    setShowScrollBottom(false);
    setHasNewMessagesBelow(false);

    await Promise.all([
      loadMessages(conversation.Id),
      loadParticipants(conversation.Id)
    ]);

    await markConversationReadLocal(conversation.Id);
    await refreshConversations();

    setTimeout(() => scrollToBottom(false), 0);
    setTimeout(() => scrollToBottom(false), 75);

    setTimeout(() => {
      openingConversationRef.current = false;
      ignoreScrollEventsRef.current = false;
      forceScrollToBottomRef.current = false;
    }, 200);
  }
async function loadRecoverableConversations() {
  if (!currentUserId) return;

  try {
    const res = await api.get(
      "/api/messages/conversations/recoverable",
      {
        params: {
          userId: currentUserId
        }
      }
    );

    setRecoverableConversations(
      Array.isArray(res.data) ? res.data : []
    );

    setShowRecoverModal(true);
  } catch (err) {
    console.error("Failed to load recoverable conversations:", err);
    setError("Failed to load deleted conversations.");
  }
}
  async function loadMessages(conversationId) {
    try {
      setMessagesLoading(true);

      const res = await api.get(`/api/messages/conversations/${conversationId}/messages`);
      setMessages(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error("Failed to load messages:", err);
      setMessages([]);
    } finally {
      setMessagesLoading(false);
    }
  }

  async function loadParticipants(conversationId) {
    try {
      const res = await api.get(`/api/messages/conversations/${conversationId}/participants`);
      setParticipants(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error("Failed to load participants:", err);
      setParticipants([]);
    }
  }

  function startPendingConversation() {
  if (!currentUserId || selectedUserIds.length === 0) return;

  const selectedUsers = users.filter(item =>
    selectedUserIds.some(id => Number(id) === Number(item.Id))
  );

  if (selectedUsers.length === 0) return;

  const isDirect = selectedUsers.length === 1;

  const title = isDirect
    ? selectedUsers[0].DISPLAY_NAME || "Direct Message"
    : selectedUsers.map(item => item.DISPLAY_NAME).join(", ");

  const draftConversation = {
    Id: null,
    IsPending: true,
    ConversationType: isDirect ? "DIRECT" : "GROUP",
    DisplayTitle: title,
    Title: title,
    PendingUserIds: selectedUsers.map(item => Number(item.Id)),
    OtherUserId: isDirect ? selectedUsers[0].Id : null,
    IsOnline: isDirect ? selectedUsers[0].IsOnline : false
  };

  setPendingConversation(draftConversation);
  setSelectedConversation(draftConversation);
  setMessages([]);
  setParticipants(
    selectedUsers.map(item => ({
      UserId: item.Id,
      DISPLAY_NAME: item.DISPLAY_NAME,
      EMAIL: item.EMAIL,
      AD_USERNAME: item.AD_USERNAME,
      IsOnline: item.IsOnline
    }))
  );

  setComposeMode(null);
  setShowNewMenu(false);
  setUserSearch("");
  setSelectedUserIds([]);
  setReplyTo(null);
  setShowGroupPanel(false);
}

  async function sendMessage() {
  if (!selectedConversation || !messageText.trim() || !currentUserId) return;

  try {
    shouldStickToBottomRef.current = true;

    let conversationId = selectedConversation.Id;
    let createdConversation = null;

    if (selectedConversation.IsPending) {
      const pendingUserIds = selectedConversation.PendingUserIds || [];

      if (pendingUserIds.length === 1) {
        const res = await api.post("/api/messages/conversations/direct", {
          currentUserId,
          targetUserId: pendingUserIds[0]
        });

        conversationId = res.data.Id;

        createdConversation = {
          ...selectedConversation,
          Id: conversationId,
          IsPending: false
        };
      } else {
        const res = await api.post("/api/messages/conversations/group", {
          createdByUserId: currentUserId,
          title: selectedConversation.Title || selectedConversation.DisplayTitle || "Group Message",
          userIds: pendingUserIds
        });

        conversationId = res.data.Id;

        createdConversation = {
          ...selectedConversation,
          Id: conversationId,
          IsPending: false
        };
      }

      setPendingConversation(null);
      setSelectedConversation(createdConversation);
    }

    await api.post("/api/messages/messages", {
      conversationId,
      senderUserId: currentUserId,
      body: messageText.trim(),
      parentMessageId: replyTo?.Id || null
    });

    setMessageText("");

    if (messageInputRef.current) {
      messageInputRef.current.style.height = "auto";
    }

    setReplyTo(null);

    socket.emit("messages:stop-typing", {
      conversationId,
      userId: currentUserId
    });

    socket.emit("messages:new-message", {
      conversationId,
      senderUserId: currentUserId
    });

    await refreshConversations();
    await loadMessages(conversationId);
    await loadParticipants(conversationId);

    requestAnimationFrame(() => scrollToBottom(false));
  } catch (err) {
    console.error("Failed to send message:", err);
    setError("Failed to send message.");
  }
}

  async function deleteMessage(message) {
    if (!message || Number(message.Id) !== Number(latestOwnMessageId)) return;

    if (!window.confirm("Delete your latest message? It will remain archived for audit.")) return;

    try {
      await api.delete(`/api/messages/messages/${message.Id}`, {
        data: {
          deletedByUserId: currentUserId,
          deleteReason: "Deleted by user"
        }
      });

      setSelectedMessageIds([]);
      setMessageEditMode(false);
      await loadMessages(selectedConversation.Id);

      socket.emit("messages:new-message", {
        conversationId: selectedConversation.Id,
        senderUserId: currentUserId
      });
    } catch (err) {
      console.error("Failed to delete message:", err);
      setError("Failed to delete message.");
    }
  }

  async function deleteSelectedMessages() {
    const latestSelected = selectedMessageIds.some(id => Number(id) === Number(latestOwnMessageId));
    if (!latestSelected) return;

    const latestMessage = messages.find(message => Number(message.Id) === Number(latestOwnMessageId));
    await deleteMessage(latestMessage);
  }

  async function renameGroup() {
    const newTitle = window.prompt(
      "New group name:",
      selectedConversation?.Title || selectedConversation?.DisplayTitle || ""
    );

    if (!newTitle?.trim()) return;

    try {
      await api.put(`/api/messages/conversations/${selectedConversation.Id}/title`, {
        actorUserId: currentUserId,
        title: newTitle.trim()
      });

      setSelectedConversation(prev => ({
        ...prev,
        Title: newTitle.trim(),
        DisplayTitle: newTitle.trim()
      }));

      await Promise.all([
        refreshConversations(),
        loadMessages(selectedConversation.Id)
      ]);
    } catch (err) {
      console.error("Failed to rename group:", err);
      setError("Failed to rename group.");
    }
  }

  async function addParticipantsToGroup() {
    const userIdsToAdd = selectedUserIds.filter(
      id => !participants.some(item => Number(item.UserId) === Number(id))
    );

    if (userIdsToAdd.length === 0) return;

    try {
      await api.post(`/api/messages/conversations/${selectedConversation.Id}/participants`, {
        actorUserId: currentUserId,
        userIds: userIdsToAdd
      });

      setSelectedUserIds([]);
      setUserSearch("");

      await Promise.all([
        loadParticipants(selectedConversation.Id),
        loadMessages(selectedConversation.Id),
        refreshConversations()
      ]);
    } catch (err) {
      console.error("Failed to add participants:", err);
      setError("Failed to add participants.");
    }
  }
async function handleNewMessageOk() {
  if (!currentUserId || selectedUserIds.length === 0) return;

  const selectedIds = selectedUserIds.map(Number).sort((a, b) => a - b);

  const res = await api.get("/api/messages/conversations/recoverable", {
    params: { userId: currentUserId }
  });

  const deletedConversations = Array.isArray(res.data) ? res.data : [];
  setRecoverableConversations(deletedConversations);

  let matchingDeletedConversation = null;

  if (selectedIds.length === 1) {
    matchingDeletedConversation = deletedConversations.find(item =>
      item.ConversationType === "DIRECT" &&
      Number(item.OtherUserId) === Number(selectedIds[0])
    );
  } else {
    matchingDeletedConversation = deletedConversations.find(item => {
      if (item.ConversationType !== "GROUP") return false;

      const participantIds = Array.isArray(item.ParticipantIds)
        ? item.ParticipantIds.map(Number).sort((a, b) => a - b)
        : [];

      if (participantIds.length !== selectedIds.length + 1) return false;

      const expectedIds = [Number(currentUserId), ...selectedIds].sort((a, b) => a - b);

      return expectedIds.every((id, index) => id === participantIds[index]);
    });
  }

  if (matchingDeletedConversation) {
    setRecoverPromptConversation(matchingDeletedConversation);
    return;
  }

  startPendingConversation();
}
  async function removeParticipant(userId) {
    if (!window.confirm("Remove this participant from the group?")) return;

    try {
      await api.delete(`/api/messages/conversations/${selectedConversation.Id}/participants/${userId}`, {
        data: { actorUserId: currentUserId }
      });

      await Promise.all([
        loadParticipants(selectedConversation.Id),
        loadMessages(selectedConversation.Id),
        refreshConversations()
      ]);
    } catch (err) {
      console.error("Failed to remove participant:", err);
      setError("Failed to remove participant.");
    }
  }

  async function updatePermissions(participant, updates) {
    try {
      await api.put(`/api/messages/conversations/${selectedConversation.Id}/participants/${participant.UserId}/permissions`, {
        actorUserId: currentUserId,
        canManageParticipants: updates.canManageParticipants ?? participant.CanManageParticipants,
        canRenameConversation: updates.canRenameConversation ?? participant.CanRenameConversation
      });

      await Promise.all([
        loadParticipants(selectedConversation.Id),
        loadMessages(selectedConversation.Id)
      ]);
    } catch (err) {
      console.error("Failed to update permissions:", err);
      setError("Failed to update permissions.");
    }
  }

  async function leaveGroup(nextOwnerOverride = null) {
    if (!selectedConversation || !currentUserId) return;

    try {
      const res = await api.post(`/api/messages/conversations/${selectedConversation.Id}/leave`, {
        userId: currentUserId,
        nextOwnerUserId: nextOwnerOverride
      });

      if (res.data?.requiresNewOwner) {
        setPendingLeaveAction("leave");
        setShowOwnerTransferModal(true);
        return;
      }

      clearSelectedConversation();
      await refreshConversations();
    } catch (err) {
      console.error("Failed to leave group:", err);
      setError(err.response?.data?.message || "Failed to leave group.");
    }
  }

  async function deleteConversationById(conversationId, conversationType, nextOwnerOverride = null) {
  if (!conversationId || !currentUserId) return;

  try {
    await markConversationReadLocal(conversationId, true);

    const res = await api.post(`/api/messages/conversations/${conversationId}/delete`, {
      userId: currentUserId,
      nextOwnerUserId: nextOwnerOverride
    });

    if (res.data?.requiresNewOwner) {
      setPendingLeaveAction("delete");
      setShowOwnerTransferModal(true);
      return;
    }

    setConversations(prev =>
      prev.filter(item => Number(item.Id) !== Number(conversationId))
    );

    if (selectedConversation?.Id && Number(selectedConversation.Id) === Number(conversationId)) {
      clearSelectedConversation();
    }

    socket.emit("messages:conversation-read", {
      conversationId,
      userId: currentUserId
    });

    socket.emit("messages:new-message", {
      conversationId,
      senderUserId: currentUserId
    });

    await refreshConversations();
  } catch (err) {
    console.error("Failed to delete conversation:", err);
    setError(err.response?.data?.message || "Failed to delete conversation.");
  }
}

  async function deleteConversation(nextOwnerOverride = null) {
    if (!selectedConversation) return;
    await deleteConversationById(selectedConversation.Id, selectedConversation.ConversationType, nextOwnerOverride);
  }

  async function toggleMuteConversationById(conversationId, isMuted) {
    if (!conversationId || !currentUserId) return;

    try {
      if (isMuted) {
        await api.put(`/api/messages/conversations/${conversationId}/unmute`, {
          userId: currentUserId
        });
      } else {
        await api.put(`/api/messages/conversations/${conversationId}/mute`, {
          userId: currentUserId,
          mutedUntil: null
        });
      }

      setConversations(prev => prev.map(item =>
        Number(item.Id) === Number(conversationId)
          ? { ...item, IsMuted: !isMuted, MutedUntil: null }
          : item
      ));

      setSelectedConversation(prev =>
        prev?.Id && Number(prev.Id) === Number(conversationId)
          ? { ...prev, IsMuted: !isMuted, MutedUntil: null }
          : prev
      );

      await refreshConversations();
    } catch (err) {
      console.error("Failed to update mute setting:", err);
      setError("Failed to update mute setting.");
    }
  }

  async function toggleMuteConversation() {
    if (!selectedConversation) return;
    await toggleMuteConversationById(selectedConversation.Id, Boolean(selectedConversation.IsMuted));
  }
function cancelPendingConversation() {
  setPendingConversation(null);
  setSelectedConversation(null);
  setMessages([]);
  setParticipants([]);
  setMessageText("");
  setReplyTo(null);
  setTypingUsers([]);
  setShowGroupPanel(false);
  setShowScrollBottom(false);
  setHasNewMessagesBelow(false);
}
  function clearSelectedConversation() {
    setSelectedConversation(null);
    setMessages([]);
    setParticipants([]);
    setShowGroupPanel(false);
    setShowOwnerTransferModal(false);
    setPendingLeaveAction(null);
    setNextOwnerUserId("");
    setChatMenuOpen(false);
    setMessageEditMode(false);
    setSelectedMessageIds([]);
  }
  function isEmojiOnlyMessage(value) {
  const clean = String(value || "").trim();

  if (!clean) return false;

  const withoutEmojis = clean.replace(/\p{Extended_Pictographic}/gu, "").trim();

  return withoutEmojis.length === 0;
}

function getEmojiCount(value) {
  return Array.from(String(value || "").matchAll(/\p{Extended_Pictographic}/gu)).length;
}
  function insertEmoji(emoji) {
  const textarea = messageInputRef.current;

  if (!textarea) {
    setMessageText(prev => `${prev}${emoji}`);
    return;
  }

  const start = textarea.selectionStart;
  const end = textarea.selectionEnd;

  const nextValue =
    messageText.slice(0, start) +
    emoji +
    messageText.slice(end);

  setMessageText(nextValue);
  setShowEmojiPicker(false);

  requestAnimationFrame(() => {
    textarea.focus();
    textarea.selectionStart = start + emoji.length;
    textarea.selectionEnd = start + emoji.length;
  });
}
  function handleTyping(value) {
    setMessageText(value);

if (!selectedConversation?.Id || selectedConversation.IsPending || !currentUserId) return;
    socket.emit("messages:typing", {
      conversationId: selectedConversation.Id,
      userId: currentUserId,
      displayName: currentDbUser?.DISPLAY_NAME || user?.displayName || "Someone"
    });

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    typingTimeoutRef.current = setTimeout(() => {
      socket.emit("messages:stop-typing", {
        conversationId: selectedConversation.Id,
        userId: currentUserId
      });
    }, 1200);
  }

  function handleInputChange(e) {
    handleTyping(e.target.value);
  }

function handleMessageKeyDown(e) {
  if (e.key !== "Enter") return;

  if (e.shiftKey) {
    return;
  }

  e.preventDefault();

  if (!messageText.trim()) {
    return;
  }

  sendMessage();
}

  function isNearBottom() {
    const el = chatBodyRef.current;
    if (!el) return true;

    return el.scrollHeight - el.scrollTop - el.clientHeight < 120;
  }

  function scrollToBottom() {
    const el = chatBodyRef.current;
    if (!el) return;

    el.scrollTop = el.scrollHeight + 9999;

    setShowScrollBottom(false);
    setHasNewMessagesBelow(false);
  }

  function handleChatScroll() {
    if (ignoreScrollEventsRef.current || openingConversationRef.current) return;

    const nearBottom = isNearBottom();

    shouldStickToBottomRef.current = nearBottom;
    setShowScrollBottom(!nearBottom);

    if (nearBottom) {
      setHasNewMessagesBelow(false);
    }
  }

  function toggleSelectedUser(userId) {
    setSelectedUserIds(prev =>
      prev.includes(userId)
        ? prev.filter(id => id !== userId)
        : [...prev, userId]
    );
  }

  function toggleSelectedMessage(messageId) {
    if (Number(messageId) !== Number(latestOwnMessageId)) return;

    setSelectedMessageIds(prev =>
      prev.some(id => Number(id) === Number(messageId))
        ? prev.filter(id => Number(id) !== Number(messageId))
        : [messageId]
    );
  }

  function closeComposeModal() {
    setComposeMode(null);
    setUserSearch("");
    setGroupTitle("");
    setSelectedUserIds([]);
  }

  function formatTime(value) {
    if (!value) return "";

    return new Date(value).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit"
    });
  }

  function getInitials(name) {
    if (!name) return "M";

    const parts = String(name).split(/[,\s]+/).filter(Boolean);

    if (parts.length === 1) {
      return parts[0].charAt(0).toUpperCase();
    }

    return `${parts[0].charAt(0)}${parts[1].charAt(0)}`.toUpperCase();
  }

  function getTypingText() {
    if (typingUsers.length === 1) {
      return `${typingUsers[0].displayName} is typing...`;
    }

    if (typingUsers.length === 2) {
      return `${typingUsers[0].displayName} and ${typingUsers[1].displayName} are typing...`;
    }

    if (typingUsers.length > 2) {
      return `${typingUsers.length} people are typing...`;
    }

    return "";
  }

  function getParticipantSubtitle() {
    if (!selectedConversation) return "";

    if (selectedConversation.ConversationType === "DIRECT") {
      return selectedConversation.IsOnline ? "Online" : "Offline";
    }

    const names = participants
      .map(item => item.DISPLAY_NAME)
      .filter(Boolean)
      .slice(0, 4);

    if (participants.length > 4) {
      return `${names.join(" • ")} +${participants.length - 4}`;
    }

    return names.length ? names.join(" • ") : `${participants.length} participants`;
  }

  const filteredConversations = useMemo(() => {
    const value = conversationSearch.trim().toLowerCase();

    return conversations.filter(item => {
      const title = item.DisplayTitle || item.Title || "";
      if (!value) return true;
      return String(title).toLowerCase().includes(value);
    });
  }, [conversations, conversationSearch]);

 const filteredUsers = useMemo(() => {
  const value = userSearch.trim().toLowerCase();

  return users.filter(item => {
    if (Number(item.Id) === Number(currentUserId)) return false;

    const existingDirect = findExistingDirectConversation(item.Id);
    if (existingDirect) return false;

    if (!value) return true;

    return (
      String(item.DISPLAY_NAME || "").toLowerCase().includes(value) ||
      String(item.EMAIL || "").toLowerCase().includes(value) ||
      String(item.AD_USERNAME || "").toLowerCase().includes(value) ||
      String(item.GIVEN_NAME || "").toLowerCase().includes(value) ||
      String(item.SURNAME || "").toLowerCase().includes(value)
    );
  });
}, [users, userSearch, currentUserId, conversations]);

  const usersAvailableForGroup = useMemo(() => {
    if (!selectedConversation || selectedConversation.ConversationType !== "GROUP") {
      return filteredUsers;
    }

    return filteredUsers.filter(
      item => !participants.some(participant => Number(participant.UserId) === Number(item.Id))
    );
  }, [filteredUsers, participants, selectedConversation]);

  const currentParticipant = participants.find(item => Number(item.UserId) === Number(currentUserId));

  const canManageGroup =
    selectedConversation?.ConversationType === "GROUP" &&
    (Boolean(currentParticipant?.IsConversationOwner) || Boolean(currentParticipant?.CanManageParticipants));

  const canRenameGroup =
    selectedConversation?.ConversationType === "GROUP" &&
    (Boolean(currentParticipant?.IsConversationOwner) || Boolean(currentParticipant?.CanRenameConversation));
async function recoverConversation(conversationId) {
  await api.post(`/api/messages/conversations/${conversationId}/recover`, {
    userId: currentUserId
  });

  await refreshConversations();
  setShowRecoverModal(false);
}
  return (
    <div className="messages-page">
      <div className="messages-container">
        <aside className="messages-sidebar">
          <div className="messages-sidebar-header">
            <div className="messages-title-row">
              <h2>Messages</h2>

              <button
  type="button"
  className="messages-new-button"
  onClick={async () => {
  setShowNewMenu(true);
  setUserSearch("");
  setSelectedUserIds([]);

  if (currentUserId) {
    const res = await api.get("/api/messages/conversations/recoverable", {
      params: { userId: currentUserId }
    });

    setRecoverableConversations(Array.isArray(res.data) ? res.data : []);
  }
}}
  aria-label="Start new message"
>
  +
</button>
              <button
                type="button"
                className="messages-trash-button"
                onClick={loadRecoverableConversations}
                title="Deleted Conversations"
                aria-label="Deleted Conversations"
              >
                <FontAwesomeIcon icon="trash" />
              </button>
            </div>

            

            <input
              value={conversationSearch}
              onChange={e => setConversationSearch(e.target.value)}
              placeholder="Search conversations..."
            />
          </div>

          <div className="messages-conversation-list">
            {loading && <div className="messages-empty">Loading messages...</div>}

            {!loading && error && <div className="messages-error">{error}</div>}

            {!loading && filteredConversations.length === 0 && (
              <div className="messages-empty">No conversations yet. Click + to start one.</div>
            )}

            {filteredConversations.map(conversation => (
              <div
                key={conversation.Id}
                className={`messages-conversation-card ${
                  selectedConversation?.Id === conversation.Id ? "selected" : ""
                } ${Number(conversation.UnreadCount || 0) > 0 ? "unread" : ""}`}
                role="button"
                tabIndex={0}
                onClick={() => openConversation(conversation)}
                onKeyDown={e => {
                  if (e.key === "Enter") openConversation(conversation);
                }}
              >
                <div className="messages-conversation-avatar-wrap">
                  <div className="messages-conversation-avatar">
                    {getInitials(conversation.DisplayTitle || conversation.Title)}
                  </div>

                  {conversation.ConversationType === "DIRECT" && (
                    <span
                      className={`messages-online-dot conversation-dot ${
                        conversation.IsOnline ? "online" : "offline"
                      }`}
                    />
                  )}
                </div>

                <div className="messages-conversation-info">
                  <div className="messages-conversation-name-line">
                    <div className="messages-conversation-name">
                      {conversation.DisplayTitle || conversation.Title || "Untitled"}
                    </div>

                    {conversation.IsMuted && (
                      <span className="messages-muted-icon" title="Muted">Muted</span>
                    )}
                  </div>

                  <div className="messages-conversation-preview">
                    {conversation.LastMessage || "No messages yet"}
                  </div>
                </div>

                <div className="messages-conversation-side-actions">
  <div className="messages-conversation-top-meta">
    <span className="messages-conversation-time">
      {formatConversationTime(
        conversation.LastMessageAt ||
        conversation.LastMessageCreatedAt ||
        conversation.UpdatedAt ||
        conversation.CreatedAt
      )}
    </span>

    <button
      type="button"
      className="conversation-menu-button horizontal"
      onClick={e => {
        e.stopPropagation();
        setConversationMenuOpen(prev =>
          prev === conversation.Id ? null : conversation.Id
        );
      }}
      aria-label="Conversation settings"
    >
        <span className="menu-dots">•••</span>

    </button>
  </div>

  {Number(conversation.UnreadCount || 0) > 0 && (
    <span className="messages-chat-unread-dot visible">
      {conversation.UnreadCount > 99 ? "99+" : conversation.UnreadCount}
    </span>
  )}

                  {conversationMenuOpen === conversation.Id && (
                    <div className="conversation-menu-dropdown" onClick={e => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => {
                          toggleMuteConversationById(conversation.Id, Boolean(conversation.IsMuted));
                          setConversationMenuOpen(null);
                        }}
                      >
                        {conversation.IsMuted ? "Unmute" : "Mute"}
                      </button>

                      <button
                        type="button"
                        className="danger"
                        onClick={() => {
                          deleteConversationById(conversation.Id, conversation.ConversationType);
                          setConversationMenuOpen(null);
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </aside>

        <main className="messages-chat">
          {!selectedConversation ? (
            <div className="messages-welcome">
              <h2>Select a conversation</h2>
              <p>Choose an existing conversation or click + to start one.</p>
            </div>
          ) : (
            <>
              <div className="messages-chat-header">
                <div>
                  <div className="messages-chat-name">
                    {selectedConversation.DisplayTitle || selectedConversation.Title || "Conversation"}
                  </div>

                  <div className="messages-chat-status">
                    {selectedConversation.ConversationType === "DIRECT" && (
                      <span
                        className={`messages-online-dot inline ${
                          selectedConversation.IsOnline ? "online" : "offline"
                        }`}
                      />
                    )}
                    {getParticipantSubtitle()}
                  </div>
                </div>
                      {selectedConversation?.IsPending && (
  <button
    type="button"
    className="messages-cancel-pending-button"
    onClick={cancelPendingConversation}
  >
    Cancel
  </button>
)}
                {!selectedConversation?.IsPending && (
  <div className="messages-chat-header-menu-wrap" onClick={e => e.stopPropagation()}>
                  
                  <button
                    type="button"
                    className="messages-chat-menu-button"
                    onClick={() => setChatMenuOpen(prev => !prev)}
                    aria-label="Chat settings"
                  >
                    ⋮
                  </button>

                  {chatMenuOpen && (
                    <div className="messages-chat-menu-dropdown">
                      <button type="button" onClick={() => {
                        setMessageEditMode(prev => !prev);
                        setSelectedMessageIds([]);
                        setChatMenuOpen(false);
                      }}>
                        {messageEditMode ? "Done Editing" : "Edit Messages"}
                      </button>

                      <button type="button" onClick={() => {
                        toggleMuteConversation();
                        setChatMenuOpen(false);
                      }}>
                        {selectedConversation.IsMuted ? "Unmute Conversation" : "Mute Conversation"}
                      </button>

                      {selectedConversation.ConversationType === "GROUP" && canManageGroup && (
                        <button type="button" onClick={() => {
                          setShowGroupPanel(prev => !prev);
                          setChatMenuOpen(false);
                        }}>
                          Manage Participants
                        </button>
                      )}

                      {selectedConversation.ConversationType === "GROUP" && canRenameGroup && (
                        <button type="button" onClick={() => {
                          renameGroup();
                          setChatMenuOpen(false);
                        }}>
                          Rename Group
                        </button>
                      )}

                      <button type="button" className="danger" onClick={() => {
                        deleteConversation();
                        setChatMenuOpen(false);
                      }}>
                        Delete Conversation
                      </button>

                      {selectedConversation.ConversationType === "GROUP" && (
                        <button type="button" className="danger" onClick={() => {
                          leaveGroup();
                          setChatMenuOpen(false);
                        }}>
                          Leave Group
                        </button>
                      )}
                    </div>
                  )}
                </div>
                )}
              </div>
                
              {messageEditMode && (
                <div className="messages-edit-bar">
                  <span>Select your latest message to delete.</span>
                  <div>
                    <button
                      type="button"
                      disabled={!selectedMessageIds.length}
                      onClick={deleteSelectedMessages}
                    >
                      Delete Selected
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMessageEditMode(false);
                        setSelectedMessageIds([]);
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              <div className="messages-chat-layout">
                <div className="messages-chat-main">
                  <div className="messages-chat-body" ref={chatBodyRef} onScroll={handleChatScroll}>
                    {messages.length === 0 && !messagesLoading ? (
                      <div className="messages-empty">No messages yet. Start the conversation.</div>
                    ) : (
                      messages.map(message => {
                        const isOwn = Number(message.SenderUserId) === Number(currentUserId);
                        const canDelete = isOwn && Number(message.Id) === Number(latestOwnMessageId) && !message.IsDeleted;
                        const selectedForDelete = selectedMessageIds.some(id => Number(id) === Number(message.Id));

                        if (message.MessageType === "SYSTEM") {
                          return (
                            <div key={message.Id} className="message-system">
                              <span>{message.Body}</span>
                              <small>{formatTime(message.CreatedAt)}</small>
                            </div>
                          );
                        }

                        return (
                          <div key={message.Id} className={`message-row ${isOwn ? "own" : "other"}`}>
                            {messageEditMode && isOwn && (
                              <button
                                type="button"
                                className={`message-select-button ${selectedForDelete ? "selected" : ""}`}
                                disabled={!canDelete}
                                onClick={() => toggleSelectedMessage(message.Id)}
                                title={canDelete ? "Select message" : "Only your latest message can be deleted"}
                              >
                                {selectedForDelete ? "✓" : ""}
                              </button>
                            )}

                            <div className="message-stack">
                              <div className={`message-bubble ${isOwn ? "own" : "other"}`}>
                                {message.IsDeleted ? (
                                  <div className="message-deleted">Message deleted</div>
                                ) : (
                                  <>
                                    {!isOwn && (
                                      <div className="message-sender">{message.SenderDisplayName}</div>
                                    )}

                                    {message.ParentMessageId && (
                                      <div className="message-reply-preview">
                                        <strong>{message.ParentSenderDisplayName}</strong>
                                        <span>{message.ParentBody || "Deleted message"}</span>
                                      </div>
                                    )}

                                    <div
  className={
    isEmojiOnlyMessage(message.Body) && getEmojiCount(message.Body) <= 5
      ? "message-body emoji-only"
      : "message-body"
  }
>
  {message.Body}
</div>
                                  </>
                                )}
                              </div>

                              <div className={`message-meta-row ${isOwn ? "own" : "other"}`}>
                                <span>{formatTime(message.CreatedAt)}</span>

                                {isOwn && message.MessageType !== "SYSTEM" && (
                                  <span className="message-read-state">
                                    {message.ReadAt ? `Read ${formatTime(message.ReadAt)}` : "Delivered"}
                                  </span>
                                )}
                              </div>

                              {!message.IsDeleted && !messageEditMode && (
                                <div className={`message-action-row ${isOwn ? "own" : "other"}`}>
                                  <button type="button" onClick={() => setReplyTo(message)}>Reply</button>
                                  {canDelete && (
                                    <button type="button" onClick={() => deleteMessage(message)}>Delete</button>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {showScrollBottom && (
                    <button
                      type="button"
                      className={`messages-scroll-bottom ${hasNewMessagesBelow ? "has-new" : ""}`}
                      onClick={() => {
                        shouldStickToBottomRef.current = true;
                        scrollToBottom();
                      }}
                    >
                      ↓
                    </button>
                  )}

                  <div className="messages-typing-indicator">{getTypingText()}</div>

                  {replyTo && (
                    <div className="messages-reply-box">
                      <div>
                        Replying to <strong>{replyTo.SenderDisplayName}</strong>
                        <p>{replyTo.Body}</p>
                      </div>

                      <button type="button" onClick={() => setReplyTo(null)}>×</button>
                    </div>
                  )}

                  <div className="messages-chat-footer">
<div className="messages-emoji-wrap">
  <button
  ref={emojiButtonRef}
  className="messages-emoji-button"
  type="button"
  onClick={() => setShowEmojiPicker(prev => !prev)}
  title="Add emoji"
>
  <FontAwesomeIcon icon="face-smile" />
</button>

 {showEmojiPicker && (
  <div ref={emojiPickerRef} className="messages-emoji-picker">
    {emojiList.map(emoji => (
      <button
        key={emoji}
        type="button"
        onClick={() => insertEmoji(emoji)}
      >
        {emoji}
      </button>
    ))}
  </div>
)}
</div>
                    <textarea
  ref={messageInputRef}
  value={messageText}
  onKeyDown={handleMessageKeyDown}
  onChange={e => {
    handleInputChange(e);

    e.target.style.height = "auto";
    e.target.style.height =
      `${Math.min(e.target.scrollHeight, 180)}px`;
  }}
  rows={1}
  placeholder="Type a message..."
  className="messageComposer"
/>

                    <button className="messages-send-button" onClick={sendMessage}>Send</button>
                  </div>
                </div>

                {showGroupPanel && selectedConversation.ConversationType === "GROUP" && (
                  <aside className="messages-group-panel">
                    <h3>Group Management</h3>

                    <div className="messages-group-section">
                      <h4>Participants</h4>

                      {participants.map(participant => (
                        <div className="messages-participant-row" key={participant.UserId}>
                          <div className="messages-participant-main">
                            <span className={`messages-online-dot ${participant.IsOnline ? "online" : "offline"}`} />

                            <div>
                              <strong>{participant.DISPLAY_NAME}</strong>
                              <span>{participant.EMAIL}</span>
                            </div>
                          </div>

                          <div className="messages-participant-actions">
                            {participant.IsConversationOwner && <small>Owner</small>}

                            {!participant.IsConversationOwner && canManageGroup && (
                              <>
                                <label>
                                  <input
                                    type="checkbox"
                                    checked={Boolean(participant.CanManageParticipants)}
                                    onChange={e => updatePermissions(participant, { canManageParticipants: e.target.checked })}
                                  />
                                  Manage
                                </label>

                                <label>
                                  <input
                                    type="checkbox"
                                    checked={Boolean(participant.CanRenameConversation)}
                                    onChange={e => updatePermissions(participant, { canRenameConversation: e.target.checked })}
                                  />
                                  Rename
                                </label>

                                <button type="button" className="danger" onClick={() => removeParticipant(participant.UserId)}>
                                  Remove
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    {canManageGroup && (
                      <div className="messages-group-section">
                        <h4>Add Participants</h4>

                        <input
                          value={userSearch}
                          onChange={e => setUserSearch(e.target.value)}
                          placeholder="Search users..."
                        />

                        <div className="messages-picker-list compact">
                          {usersAvailableForGroup.length === 0 && (
                            <div className="messages-empty compact">No users found.</div>
                          )}

                          {usersAvailableForGroup.map(item => (
                            <button
                              key={item.Id}
                              type="button"
                              className={selectedUserIds.includes(item.Id) ? "selected" : ""}
                              onClick={() => toggleSelectedUser(item.Id)}
                            >
                              <span className="messages-picker-user-row">
                                <span className={`messages-online-dot ${item.IsOnline ? "online" : "offline"}`} />
                                <span>
                                  <strong>{item.DISPLAY_NAME}</strong>
                                  <small>{item.EMAIL}</small>
                                </span>
                              </span>
                            </button>
                          ))}
                        </div>

                        <button type="button" className="messages-send-button full" onClick={addParticipantsToGroup}>
                          Add Selected
                        </button>
                      </div>
                    )}
                  </aside>
                )}
              </div>
            </>
          )}
        </main>
      </div>

      {showNewMenu && (
  <div className="messages-modal-backdrop">
    <div className="messages-modal">
      <div className="messages-modal-header">
        <h2>New Message</h2>
        <button
          type="button"
          onClick={() => {
            setShowNewMenu(false);
            setUserSearch("");
            setSelectedUserIds([]);
          }}
        >
          ×
        </button>
      </div>

      <label className="messages-modal-label">
        Search Users
        <input
          value={userSearch}
          onChange={e => setUserSearch(e.target.value)}
          placeholder="Search by name or email..."
          autoFocus
        />
      </label>

      <div className="messages-picker-list">
        {filteredUsers.length === 0 && (
          <div className="messages-empty compact">No users found.</div>
        )}

        {filteredUsers.map(item => (
          <button
            key={item.Id}
            type="button"
            className={selectedUserIds.includes(item.Id) ? "selected" : ""}
            onClick={() => toggleSelectedUser(item.Id)}
          >
            <span className="messages-picker-user-row">
              <span className={`messages-online-dot ${item.IsOnline ? "online" : "offline"}`} />
              <span>
                <strong>{item.DISPLAY_NAME}</strong>
                <small>{item.EMAIL}</small>
              </span>
            </span>
          </button>
        ))}
      </div>

      <div className="messages-modal-actions">
        <div className="messages-selected-count">
          {selectedUserIds.length} selected
        </div>

        <button
          type="button"
          onClick={() => {
            setShowNewMenu(false);
            setUserSearch("");
            setSelectedUserIds([]);
          }}
        >
          Cancel
        </button>

        <button
          type="button"
          onClick={handleNewMessageOk}
          disabled={selectedUserIds.length === 0}
        >
          OK
        </button>
      </div>
    </div>
  </div>
)}
      {recoverPromptConversation && (
  <div className="messages-modal-backdrop">
    <div className="messages-modal">
      <div className="messages-modal-header">
        <h2>Recover Conversation</h2>

        <button
          type="button"
          onClick={() => setRecoverPromptConversation(null)}
        >
          ×
        </button>
      </div>

      <p className="messages-owner-transfer-text">
        It seems you have a deleted conversation with this user.
        Would you like to recover it or start a new conversation?
      </p>

      <div className="messages-modal-actions">
        <button
          type="button"
          onClick={() => {
            setRecoverPromptConversation(null);
            startPendingConversation();
          }}
        >
          Start New
        </button>

        <button
          type="button"
          onClick={async () => {
            await recoverConversation(recoverPromptConversation.Id);

            setRecoverPromptConversation(null);
            setShowNewMenu(false);
            setSelectedUserIds([]);
            setUserSearch("");
          }}
        >
          Recover
        </button>
      </div>
    </div>
  </div>
)}

      {showOwnerTransferModal && (
        <div className="messages-modal-backdrop">
          <div className="messages-modal">
            <div className="messages-modal-header">
              <h2>Select New Owner</h2>
              <button type="button" onClick={() => {
                setShowOwnerTransferModal(false);
                setPendingLeaveAction(null);
                setNextOwnerUserId("");
              }}>×</button>
            </div>

            <p className="messages-owner-transfer-text">
              You are the owner of this group. Select a new owner before leaving or deleting this conversation.
            </p>

            <div className="messages-picker-list">
              {participants
                .filter(participant => Number(participant.UserId) !== Number(currentUserId))
                .map(participant => (
                  <button
                    key={participant.UserId}
                    type="button"
                    className={Number(nextOwnerUserId) === Number(participant.UserId) ? "selected" : ""}
                    onClick={() => setNextOwnerUserId(participant.UserId)}
                  >
                    <span className="messages-picker-user-row">
                      <span className={`messages-online-dot ${participant.IsOnline ? "online" : "offline"}`} />
                      <span>
                        <strong>{participant.DISPLAY_NAME}</strong>
                        <small>{participant.EMAIL}</small>
                      </span>
                    </span>
                  </button>
                ))}
            </div>

            <div className="messages-modal-actions">
              <button type="button" onClick={() => {
                setShowOwnerTransferModal(false);
                setPendingLeaveAction(null);
                setNextOwnerUserId("");
              }}>Cancel</button>

              <button
                type="button"
                disabled={!nextOwnerUserId}
                onClick={() => {
                  if (pendingLeaveAction === "delete") {
                    deleteConversation(nextOwnerUserId);
                  } else {
                    leaveGroup(nextOwnerUserId);
                  }
                }}
              >
                Continue
              </button>
            </div>
          </div>
        </div>
      )}
      {showRecoverModal && (
  <div className="messages-modal-backdrop">
    <div className="messages-modal">
      <div className="messages-modal-header">
        <h2>Deleted Conversations</h2>

        <button
          type="button"
          onClick={() => setShowRecoverModal(false)}
        >
          ×
        </button>
      </div>

      <div className="messages-picker-list">
        {recoverableConversations.length === 0 ? (
          <div className="messages-empty">
            No deleted conversations found.
          </div>
        ) : (
          recoverableConversations.map(conversation => (
            <div
              key={conversation.Id}
              className="messages-recover-row"
            >
              <div>
                <strong>
                  {conversation.DisplayTitle || conversation.Title || "Deleted conversation"}
                </strong>

                <small>
                  Deleted {formatTime(conversation.LeftAt)}
                  {console.log(typeof(conversation.LeftAt))}
                </small>
                <small>
                  {daysLeftUntilDeleted(conversation.LeftAt)} Days Left
                </small>
              </div>

              <button
                type="button"
                onClick={() =>
                  recoverConversation(conversation.Id)
                }
              >
                Recover
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  </div>
)}
    </div>
  );
}
