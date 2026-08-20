import {
  markUserOnline,
  markUserOffline,
  getConversationMessages,
  getConversationParticipants,
} from "../Database/Queries/Messages.js";

export function registerMessagesSocket(io) {
  io.on("connection", socket => {
    socket.on("messages:online", async ({ userId }) => {
      if (!userId) return;

      socket.data.userId = Number(userId);
socket.join(`user:${Number(userId)}`);
      await markUserOnline(userId, socket.id);

      io.emit("messages:presence-changed", {
        userId: Number(userId),
        isOnline: true
      });

      io.emit("messages:conversation-updated", {
        presenceOnly: true,
        userId: Number(userId)
      });
    });

    socket.on("messages:join-conversation", ({ conversationId }) => {
      if (!conversationId) return;
      socket.join(`conversation:${conversationId}`);
    });

    socket.on("messages:leave-conversation", ({ conversationId }) => {
      if (!conversationId) return;
      socket.leave(`conversation:${conversationId}`);
    });

    socket.on("messages:new-message", async ({ conversationId, senderUserId }) => {
  if (!conversationId) return;

  const messages = await getConversationMessages(conversationId);
  const latestMessage = messages?.[messages.length - 1];

  const participants = await getConversationParticipants(conversationId);

  const activeParticipants = participants.filter(participant =>
    !participant.LeftAt &&
    !participant.IsArchived
  );

  const activeParticipantIds = activeParticipants.map(participant =>
    Number(participant.UserId)
  );

  io.to(`conversation:${conversationId}`).emit("messages:refresh", {
    conversationId,
    messages
  });

  activeParticipants.forEach(participant => {
    io.to(`user:${Number(participant.UserId)}`).emit(
      "messages:conversation-updated",
      {
        conversationId,
        senderUserId,
        recipientUserIds: activeParticipantIds,

        senderDisplayName: latestMessage?.SenderDisplayName || "New message",
        previewText: latestMessage?.IsDeleted
          ? "Message deleted"
          : latestMessage?.Body || "Sent you a message",
        messageId: latestMessage?.Id || null,

        isMuted: Boolean(participant.IsMuted),
        mutedUntil: participant.MutedUntil || null
      }
    );
  });
});

    socket.on("messages:conversation-read", async ({ conversationId, userId }) => {
      if (!conversationId || !userId) return;

      const messages = await getConversationMessages(conversationId);

      io.to(`conversation:${conversationId}`).emit("messages:refresh", {
        conversationId,
        messages
      });

      io.emit("messages:conversation-read", {
        conversationId,
        userId
      });

      io.emit("messages:conversation-updated", {
        conversationId,
        readByUserId: userId
      });
    });

    socket.on("messages:typing", ({ conversationId, userId, displayName }) => {
      if (!conversationId) return;

      socket.to(`conversation:${conversationId}`).emit("messages:typing", {
        conversationId,
        userId,
        displayName
      });
    });

    socket.on("messages:stop-typing", ({ conversationId, userId }) => {
      if (!conversationId) return;

      socket.to(`conversation:${conversationId}`).emit("messages:stop-typing", {
        conversationId,
        userId
      });
    });
    socket.on("messages:offline", async ({ userId }) => {
  if (!userId) return;

  await markUserOffline(userId);

  io.emit("messages:presence-changed", {
    userId: Number(userId),
    isOnline: false
  });

  io.emit("messages:conversation-updated", {
    presenceOnly: true,
    userId: Number(userId)
  });
});
    socket.on("disconnect", async () => {
      const userId = socket.data.userId;

      if (!userId) return;

      await markUserOffline(userId);

      io.emit("messages:presence-changed", {
        userId: Number(userId),
        isOnline: false
      });

      io.emit("messages:conversation-updated", {
        presenceOnly: true,
        userId: Number(userId)
      });
    });
  });
}