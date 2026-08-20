import express from "express";
import {
  getMessageUsers,
  getUserConversations,
  getConversationParticipants,
  getOrCreateDirectConversation,
  createGroupConversation,
  getConversationMessages,
  createMessage,
  deleteMessage,
  addConversationParticipants,
  removeConversationParticipant,
  renameGroupConversation,
  updateParticipantPermissions,
  leaveGroupConversation,
  markUserOnline,
markUserOffline,
markConversationRead,
muteConversation,
unmuteConversation,
getRecoverableConversations,
recoverConversation,
getUnreadCount,
getNotificationSettings,
updateNotificationSettings
} from "../Database/Queries/Messages.js";

const router = express.Router();

router.route("/users").get(async (req, res) => {
  try {
    res.json(await getMessageUsers());
  } catch (err) {
    res.status(500).json({ message: "Failed to load message users.", error: err.message });
  }
});

router.route("/conversations").get(async (req, res) => {
  try {
    const { userId } = req.query;

    if (!userId) {
      return res.status(400).json({ message: "userId is required." });
    }

    res.json(await getUserConversations(userId));
  } catch (err) {
    res.status(500).json({ message: "Failed to load conversations.", error: err.message });
  }
});

router.route("/conversations/direct").post(async (req, res) => {
  try {
    const { currentUserId, targetUserId } = req.body;

    if (!currentUserId || !targetUserId) {
      return res.status(400).json({ message: "currentUserId and targetUserId are required." });
    }

    res.json(await getOrCreateDirectConversation(currentUserId, targetUserId));
  } catch (err) {
    res.status(500).json({ message: "Failed to create direct conversation.", error: err.message });
  }
});

router.route("/conversations/group").post(async (req, res) => {
  try {
    const { createdByUserId, title, userIds } = req.body;

    if (!createdByUserId || !title?.trim() || !Array.isArray(userIds) || userIds.length === 0) {
      return res.status(400).json({ message: "createdByUserId, title, and userIds are required." });
    }

    res.status(201).json(await createGroupConversation({
      createdByUserId,
      title: title.trim(),
      userIds
    }));
  } catch (err) {
    res.status(500).json({ message: "Failed to create group conversation.", error: err.message });
  }
});

router.route("/conversations/:id/participants").get(async (req, res) => {
  try {
    res.json(await getConversationParticipants(req.params.id));
  } catch (err) {
    res.status(500).json({ message: "Failed to load participants.", error: err.message });
  }
});

router.route("/conversations/:id/participants").post(async (req, res) => {
  try {
    const { actorUserId, userIds } = req.body;

    res.json(await addConversationParticipants({
      conversationId: req.params.id,
      actorUserId,
      userIds
    }));
  } catch (err) {
    res.status(500).json({ message: "Failed to add participants.", error: err.message });
  }
});

router.route("/conversations/:id/participants/:userId").delete(async (req, res) => {
  try {
    const { actorUserId } = req.body;

    res.json(await removeConversationParticipant({
      conversationId: req.params.id,
      actorUserId,
      targetUserId: req.params.userId
    }));
  } catch (err) {
    res.status(500).json({ message: "Failed to remove participant.", error: err.message });
  }
});

router.route("/conversations/:id/title").put(async (req, res) => {
  try {
    const { actorUserId, title } = req.body;

    res.json(await renameGroupConversation({
      conversationId: req.params.id,
      actorUserId,
      title: title.trim()
    }));
  } catch (err) {
    res.status(500).json({ message: "Failed to rename group.", error: err.message });
  }
});

router.route("/conversations/:id/participants/:userId/permissions").put(async (req, res) => {
  try {
    const {
      actorUserId,
      canManageParticipants,
      canRenameConversation
    } = req.body;

    res.json(await updateParticipantPermissions({
      conversationId: req.params.id,
      actorUserId,
      targetUserId: req.params.userId,
      canManageParticipants,
      canRenameConversation
    }));
  } catch (err) {
    res.status(500).json({ message: "Failed to update permissions.", error: err.message });
  }
});

router.route("/conversations/:id/leave").post(async (req, res) => {
  try {
    const { userId, nextOwnerUserId } = req.body;

    res.json(await leaveGroupConversation({
      conversationId: req.params.id,
      userId,
      nextOwnerUserId
    }));
  } catch (err) {
    res.status(500).json({
      message: "Failed to leave group.",
      error: err.message
    });
  }
});

router.route("/conversations/:id/messages").get(async (req, res) => {
  try {
    res.json(await getConversationMessages(req.params.id));
  } catch (err) {
    res.status(500).json({ message: "Failed to load messages.", error: err.message });
  }
});

router.route("/messages").post(async (req, res) => {
  try {
    const { conversationId, senderUserId, body, parentMessageId } = req.body;

    if (!conversationId || !senderUserId || !body?.trim()) {
      return res.status(400).json({
        message: "conversationId, senderUserId, and body are required."
      });
    }

    res.status(201).json(await createMessage({
      conversationId,
      senderUserId,
      body: body.trim(),
      parentMessageId
    }));
  } catch (err) {
    res.status(500).json({ message: "Failed to send message.", error: err.message });
  }
});

router.route("/messages/:id").delete(async (req, res) => {
  try {
    const { deletedByUserId, deleteReason } = req.body;

    if (!deletedByUserId) {
      return res.status(400).json({ message: "deletedByUserId is required." });
    }

    res.json(await deleteMessage({
      messageId: req.params.id,
      deletedByUserId,
      deleteReason
    }));
  } catch (err) {
    res.status(500).json({ message: "Failed to delete message.", error: err.message });
  }
});
router.route("/presence/online").post(async (req, res) => {
  try {
    const { userId } = req.body;
    res.json(await markUserOnline(userId));
  } catch (err) {
    res.status(500).json({ message: "Failed to mark user online.", error: err.message });
  }
});

router.route("/presence/offline").post(async (req, res) => {
  try {
    const { userId } = req.body;
    res.json(await markUserOffline(userId));
  } catch (err) {
    res.status(500).json({ message: "Failed to mark user offline.", error: err.message });
  }
});

router.route("/unread-count").get(async (req, res) => {
  try {
    const { userId } = req.query;
    res.json(await getUnreadCount(userId));
  } catch (err) {
    res.status(500).json({ message: "Failed to load unread count.", error: err.message });
  }
});

router.route("/conversations/:id/read").post(async (req, res) => {
  try {
    const { userId } = req.body;

    res.json(await markConversationRead({
      conversationId: req.params.id,
      userId
    }));
  } catch (err) {
    res.status(500).json({ message: "Failed to mark conversation read.", error: err.message });
  }
});

router.route("/notifications/settings").get(async (req, res) => {
  try {
    const { userId } = req.query;
    res.json(await getNotificationSettings(userId));
  } catch (err) {
    res.status(500).json({ message: "Failed to load notification settings.", error: err.message });
  }
});

router.route("/notifications/settings").put(async (req, res) => {
  try {
    res.json(await updateNotificationSettings(req.body));
  } catch (err) {
    res.status(500).json({ message: "Failed to update notification settings.", error: err.message });
  }
});

router.route("/conversations/:id/mute").put(async (req, res) => {
  try {
    const { userId, mutedUntil } = req.body;

    res.json(await muteConversation({
      conversationId: req.params.id,
      userId,
      mutedUntil
    }));
  } catch (err) {
    res.status(500).json({
      message: "Failed to mute conversation.",
      error: err.message
    });
  }
});

router.route("/conversations/:id/unmute").put(async (req, res) => {
  try {
    const { userId } = req.body;

    res.json(await unmuteConversation({
      conversationId: req.params.id,
      userId
    }));
  } catch (err) {
    res.status(500).json({
      message: "Failed to unmute conversation.",
      error: err.message
    });
  }
});

router.route("/conversations/:id/delete").post(async (req, res) => {
  try {
    const { userId, nextOwnerUserId } = req.body;

    res.json(await leaveGroupConversation({
      conversationId: req.params.id,
      userId,
      nextOwnerUserId
    }));
  } catch (err) {
    res.status(500).json({
      message: "Failed to delete conversation.",
      error: err.message
    });
  }
});
router.route("/conversations/recoverable").get(async (req, res) => {
  try {
    const { userId } = req.query;

    res.json(await getRecoverableConversations(userId));
  } catch (err) {
    res.status(500).json({
      message: "Failed to load recoverable conversations.",
      error: err.message
    });
  }
});

router.route("/conversations/:id/recover").post(async (req, res) => {
  try {
    const { userId } = req.body;

    res.json(await recoverConversation({
      conversationId: req.params.id,
      userId
    }));
  } catch (err) {
    res.status(500).json({
      message: "Failed to recover conversation.",
      error: err.message
    });
  }
});
export default router;