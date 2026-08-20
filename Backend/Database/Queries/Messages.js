//.................................IMPORTS..............................................//
import { sql, pool, poolConnect } from "../Client.js"; //SEE Backend/Database/Client.js in the README.md for details on this file
/**
 * @async @function getMessageUsers() retrieves all users who have sent or received messages in the chat system.
 * @returns {Array} An array of user objects with their details and online status
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * EXECUTE the SQL query to retrieve all users who have sent or received messages, along with their online status
 * RETURN the array of user objects with their details and online status
 */
export async function getMessageUsers() {
  await poolConnect;

  const result = await pool.request().query(`
    SELECT
      u.Id,
      u.AD_USERNAME,
      u.DISPLAY_NAME,
      u.EMAIL,
      u.GIVEN_NAME,
      u.SURNAME,
      ISNULL(p.IsOnline, 0) AS IsOnline,
      p.LastSeenAt
    FROM dbo.Users_From_LDAP u
    LEFT JOIN dbo.Chat_Presence p
      ON p.UserId = u.Id
    WHERE u.IS_ENABLED = 1
      AND u.EMAIL IS NOT NULL
      AND LTRIM(RTRIM(u.EMAIL)) <> ''
      AND u.DISPLAY_NAME IS NOT NULL
      AND LTRIM(RTRIM(u.DISPLAY_NAME)) <> ''
    ORDER BY u.DISPLAY_NAME;
  `);

  return result.recordset || [];
}
/**
 * @async @function getUserConversations() retrieves all conversations for a given user.
 * @param {number} userId - The ID of the user
 * @returns {Array} An array of conversation objects with their details and participant information
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * EXECUTE the SQL query to retrieve all conversations for the user, along with participant information
 * RETURN the array of conversation objects with their details and participant information
 */
export async function getUserConversations(userId) {
  await poolConnect;

  const result = await pool.request()
    .input("userId", sql.Int, Number(userId))
    .query(`
      SELECT *
      FROM (
        SELECT
          c.Id,
          c.ConversationType,
          c.Title,
          c.CreatedByUserId,
          c.UpdatedAt,
          cp.IsConversationOwner,
          cp.CanManageParticipants,
          cp.CanRenameConversation,
          cp.IsMuted,
          cp.MutedUntil,

          CASE
            WHEN c.ConversationType = 'DIRECT' THEN (
              SELECT TOP 1 u.DISPLAY_NAME
              FROM dbo.Chat_Participants cp2
              JOIN dbo.Users_From_LDAP u
                ON u.Id = cp2.UserId
              WHERE cp2.ConversationId = c.Id
                AND cp2.UserId <> @userId
                AND ISNULL(cp2.IsArchived, 0) = 0
                AND cp2.LeftAt IS NULL
            )
            ELSE c.Title
          END AS DisplayTitle,

          CASE
            WHEN c.ConversationType = 'DIRECT' THEN (
              SELECT TOP 1 ISNULL(p.IsOnline, 0)
              FROM dbo.Chat_Participants cp2
              JOIN dbo.Users_From_LDAP u
                ON u.Id = cp2.UserId
              LEFT JOIN dbo.Chat_Presence p
                ON p.UserId = u.Id
              WHERE cp2.ConversationId = c.Id
                AND cp2.UserId <> @userId
                AND ISNULL(cp2.IsArchived, 0) = 0
                AND cp2.LeftAt IS NULL
            )
            ELSE 0
          END AS IsOnline,

          CASE
            WHEN c.ConversationType = 'DIRECT' THEN (
              SELECT TOP 1 u.Id
              FROM dbo.Chat_Participants cp2
              JOIN dbo.Users_From_LDAP u
                ON u.Id = cp2.UserId
              WHERE cp2.ConversationId = c.Id
                AND cp2.UserId <> @userId
                AND ISNULL(cp2.IsArchived, 0) = 0
                AND cp2.LeftAt IS NULL
            )
            ELSE NULL
          END AS OtherUserId,

          (
            SELECT COUNT(m.Id)
            FROM dbo.Chat_Messages m
            WHERE m.ConversationId = c.Id
              AND m.SenderUserId <> @userId
              AND m.IsDeleted = 0
              AND m.MessageType <> 'SYSTEM'
              AND m.Id > ISNULL(cp.LastReadMessageId, 0)
          ) AS UnreadCount,

          (
            SELECT TOP 1
              CASE
                WHEN m.IsDeleted = 1 THEN 'Message deleted'
                ELSE m.Body
              END
            FROM dbo.Chat_Messages m
            WHERE m.ConversationId = c.Id
            ORDER BY m.CreatedAt DESC
          ) AS LastMessage,

          (
            SELECT TOP 1 m.CreatedAt
            FROM dbo.Chat_Messages m
            WHERE m.ConversationId = c.Id
            ORDER BY m.CreatedAt DESC
          ) AS LastMessageAt

        FROM dbo.Chat_Conversations c
        JOIN dbo.Chat_Participants cp
          ON cp.ConversationId = c.Id
        WHERE cp.UserId = @userId
          AND c.IsDeleted = 0
          AND ISNULL(cp.IsArchived, 0) = 0
          AND cp.LeftAt IS NULL
      ) x
      ORDER BY ISNULL(x.LastMessageAt, x.UpdatedAt) DESC;
    `);

  return result.recordset || [];
}

/**
 * @async @function getConversationParticipants() retrieves all participants for a given conversation.
 * @param {number} conversationId - The ID of the conversation
 * @returns {Array} An array of participant objects with their details and online status
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * EXECUTE the SQL query to retrieve all participants for the conversation, along with their details and online status
 * RETURN the array of participant objects with their details and online status
 */
export async function getConversationParticipants(conversationId) {
  await poolConnect;

  const result = await pool.request()
    .input("conversationId", sql.Int, Number(conversationId))
    .query(`
      SELECT
        cp.Id,
        cp.ConversationId,
        cp.UserId,
        u.DISPLAY_NAME,
        u.EMAIL,
        u.AD_USERNAME,
        cp.JoinedAt,
        cp.IsConversationOwner,
        cp.CanManageParticipants,
        cp.CanRenameConversation,
        ISNULL(p.IsOnline, 0) AS IsOnline,
        p.LastSeenAt
      FROM dbo.Chat_Participants cp
      JOIN dbo.Users_From_LDAP u
        ON u.Id = cp.UserId
      LEFT JOIN dbo.Chat_Presence p
        ON p.UserId = cp.UserId
      WHERE cp.ConversationId = @conversationId
        AND ISNULL(cp.IsArchived, 0) = 0
        AND cp.LeftAt IS NULL
      ORDER BY cp.IsConversationOwner DESC, u.DISPLAY_NAME ASC;
    `);

  return result.recordset || [];
}
/**
 * @async @function getOrCreateDirectConversation() retrieves an existing direct conversation between two users or creates a new one if it doesn't exist.
 * @param {number} currentUserId - The ID of the current user
 * @param {number} targetUserId - The ID of the target user
 * @returns {Object} The direct conversation object
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * EXECUTE the SQL query to check if a direct conversation exists between the two users
 * IF a conversation exists, RETURN it
 * ELSE, BEGIN a transaction
 *   CREATE a new direct conversation
 *   ADD both users as participants
 *   COMMIT the transaction
 *   RETURN the newly created conversation
 */
export async function getOrCreateDirectConversation(currentUserId, targetUserId) {
  await poolConnect;

  const existing = await pool.request()
    .input("currentUserId", sql.Int, Number(currentUserId))
    .input("targetUserId", sql.Int, Number(targetUserId))
    .query(`
      SELECT c.Id
      FROM dbo.Chat_Conversations c
      JOIN dbo.Chat_Participants cp1
        ON cp1.ConversationId = c.Id
      JOIN dbo.Chat_Participants cp2
        ON cp2.ConversationId = c.Id
      WHERE c.ConversationType = 'DIRECT'
        AND c.IsDeleted = 0
        AND cp1.UserId = @currentUserId
        AND cp2.UserId = @targetUserId;
    `);

  if (existing.recordset[0]) {
    return existing.recordset[0];
  }

  const transaction = pool.transaction();
  await transaction.begin();

  try {
    const created = await transaction.request()
      .input("createdBy", sql.Int, Number(currentUserId))
      .query(`
        INSERT INTO dbo.Chat_Conversations (
          ConversationType,
          CreatedByUserId
        )
        OUTPUT INSERTED.Id
        VALUES (
          'DIRECT',
          @createdBy
        );
      `);

    const conversationId = created.recordset[0].Id;

    await transaction.request()
      .input("conversationId", sql.Int, conversationId)
      .input("user1", sql.Int, Number(currentUserId))
      .input("user2", sql.Int, Number(targetUserId))
      .query(`
        INSERT INTO dbo.Chat_Participants (
          ConversationId,
          UserId
        )
        VALUES
          (@conversationId, @user1),
          (@conversationId, @user2);
      `);

    await transaction.commit();

    return { Id: conversationId };
  } catch (err) {
    await transaction.rollback();
    throw err;
  }
}
/**
 * @async @function createGroupConversation() creates a new group conversation with the specified users.
 * @param {Object} params - The parameters for creating the group conversation
 * @param {number} params.createdByUserId - The ID of the user creating the conversation
 * @param {string} params.title - The title of the group conversation
 * @param {Array<number>} params.userIds - The IDs of the users to be added to the conversation
 * @returns {Object} The newly created group conversation object
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * BEGIN a transaction
 *   INSERT a new group conversation
 *   ADD the specified users as participants
 *   COMMIT the transaction
 *   RETURN the newly created conversation
 */
export async function createGroupConversation({ createdByUserId, title, userIds }) {
  await poolConnect;

  const transaction = pool.transaction();
  await transaction.begin();

  try {
    const created = await transaction.request()
      .input("title", sql.NVarChar(200), title)
      .input("createdByUserId", sql.Int, Number(createdByUserId))
      .query(`
        INSERT INTO dbo.Chat_Conversations (
          ConversationType,
          Title,
          CreatedByUserId
        )
        OUTPUT INSERTED.Id
        VALUES (
          'GROUP',
          @title,
          @createdByUserId
        );
      `);

    const conversationId = created.recordset[0].Id;
    const uniqueUserIds = [...new Set([Number(createdByUserId), ...userIds.map(Number)])];

    for (const userId of uniqueUserIds) {
      await transaction.request()
        .input("conversationId", sql.Int, conversationId)
        .input("userId", sql.Int, userId)
        .input("isOwner", sql.Bit, userId === Number(createdByUserId) ? 1 : 0)
        .input("canManage", sql.Bit, userId === Number(createdByUserId) ? 1 : 0)
        .input("canRename", sql.Bit, userId === Number(createdByUserId) ? 1 : 0)
        .query(`
          INSERT INTO dbo.Chat_Participants (
            ConversationId,
            UserId,
            IsConversationOwner,
            CanManageParticipants,
            CanRenameConversation
          )
          VALUES (
            @conversationId,
            @userId,
            @isOwner,
            @canManage,
            @canRename
          );
        `);
    }

    await transaction.request()
      .input("conversationId", sql.Int, conversationId)
      .input("senderUserId", sql.Int, Number(createdByUserId))
      .input("body", sql.NVarChar(sql.MAX), `Group "${title}" was created.`)
      .query(`
        INSERT INTO dbo.Chat_Messages (
          ConversationId,
          SenderUserId,
          Body,
          MessageType
        )
        VALUES (
          @conversationId,
          @senderUserId,
          @body,
          'SYSTEM'
        );
      `);

    await transaction.commit();

    return { Id: conversationId };
  } catch (err) {
    await transaction.rollback();
    throw err;
  }
}
/**
 * @async @function getConversationMessages() retrieves all messages for a given conversation.
 * @param {number} conversationId - The ID of the conversation
 * @returns {Array} An array of message objects with their details and sender information
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * EXECUTE the SQL query to retrieve all messages for the conversation, along with sender information
 * RETURN the array of message objects with their details and sender information
 */
export async function getConversationMessages(conversationId) {
  await poolConnect;

  const result = await pool.request()
    .input("conversationId", sql.Int, Number(conversationId))
    .query(`
      SELECT
        m.Id,
        m.ConversationId,
        m.SenderUserId,
        u.DISPLAY_NAME AS SenderDisplayName,
        u.EMAIL AS SenderEmail,
        m.ParentMessageId,
        pm.Body AS ParentBody,
        pu.DISPLAY_NAME AS ParentSenderDisplayName,
        m.Body,
        m.MessageType,
        m.CreatedAt,
        m.EditedAt,
        m.IsDeleted,

        (
          SELECT MIN(cp.LastReadAt)
          FROM dbo.Chat_Participants cp
          WHERE cp.ConversationId = m.ConversationId
            AND cp.UserId <> m.SenderUserId
            AND ISNULL(cp.LastReadMessageId, 0) >= m.Id
        ) AS ReadAt

      FROM dbo.Chat_Messages m
      JOIN dbo.Users_From_LDAP u
        ON u.Id = m.SenderUserId
      LEFT JOIN dbo.Chat_Messages pm
        ON pm.Id = m.ParentMessageId
      LEFT JOIN dbo.Users_From_LDAP pu
        ON pu.Id = pm.SenderUserId
      WHERE m.ConversationId = @conversationId
      ORDER BY m.CreatedAt ASC;
    `);

  return result.recordset || [];
}
/**
 * @async @function createMessage() creates a new message in a conversation.
 * @param {Object} params - The parameters for creating the message
 * @param {number} params.conversationId - The ID of the conversation
 * @param {number} params.senderUserId - The ID of the user sending the message
 * @param {string} params.body - The body of the message
 * @param {number} [params.parentMessageId=null] - The ID of the parent message, if this is a reply
 * @returns {Object} The newly created message object
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * INSERT the new message into the database
 * UPDATE the conversation's UpdatedAt timestamp
 * RETURN the newly created message
 */
export async function createMessage({
  conversationId,
  senderUserId,
  body,
  parentMessageId = null
}) {
  await poolConnect;

  const result = await pool.request()
    .input("conversationId", sql.Int, Number(conversationId))
    .input("senderUserId", sql.Int, Number(senderUserId))
    .input("body", sql.NVarChar(sql.MAX), body)
    .input("parentMessageId", sql.Int, parentMessageId ? Number(parentMessageId) : null)
    .query(`
      INSERT INTO dbo.Chat_Messages (
        ConversationId,
        SenderUserId,
        ParentMessageId,
        Body,
        MessageType
      )
      OUTPUT INSERTED.*
      VALUES (
        @conversationId,
        @senderUserId,
        @parentMessageId,
        @body,
        'TEXT'
      );

      UPDATE dbo.Chat_Conversations
      SET UpdatedAt = SYSUTCDATETIME()
      WHERE Id = @conversationId;
    `);

  return result.recordset[0];
}
/**
 * @async @function deleteMessage() deletes a message and logs the deletion in the audit table.
 * @param {Object} params - The parameters for deleting the message
 * @param {number} params.messageId - The ID of the message to delete
 * @param {number} params.deletedByUserId - The ID of the user deleting the message
 * @param {string} [params.deleteReason=null] - The reason for deleting the message
 * @returns {Object} An object indicating the success of the operation
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * BEGIN a transaction
 *   RETRIEVE the participants of the message
 *   INSERT the message into the audit table
 *   UPDATE the message to mark it as deleted
 *   COMMIT the transaction
 *   RETURN a success object
 */
export async function deleteMessage({ messageId, deletedByUserId, deleteReason = null }) {
  await poolConnect;

  const transaction = pool.transaction();
  await transaction.begin();

  try {
    const participants = await transaction.request()
      .input("messageId", sql.Int, Number(messageId))
      .query(`
        SELECT u.Id, u.DISPLAY_NAME, u.EMAIL
        FROM dbo.Chat_Messages m
        JOIN dbo.Chat_Participants cp
          ON cp.ConversationId = m.ConversationId
        JOIN dbo.Users_From_LDAP u
          ON u.Id = cp.UserId
        WHERE m.Id = @messageId;
      `);

    const recipientSnapshot = JSON.stringify(participants.recordset || []);

    await transaction.request()
      .input("messageId", sql.Int, Number(messageId))
      .input("deletedByUserId", sql.Int, Number(deletedByUserId))
      .input("deleteReason", sql.NVarChar(500), deleteReason)
      .input("recipientSnapshot", sql.NVarChar(sql.MAX), recipientSnapshot)
      .query(`
        INSERT INTO dbo.Chat_Message_Audit (
          OriginalMessageId,
          ConversationId,
          SenderUserId,
          DeletedByUserId,
          ParentMessageId,
          Body,
          MessageType,
          SentAt,
          DeleteReason,
          RecipientSnapshot
        )
        SELECT
          Id,
          ConversationId,
          SenderUserId,
          @deletedByUserId,
          ParentMessageId,
          Body,
          MessageType,
          CreatedAt,
          @deleteReason,
          @recipientSnapshot
        FROM dbo.Chat_Messages
        WHERE Id = @messageId;

        UPDATE dbo.Chat_Messages
        SET
          IsDeleted = 1,
          DeletedAt = SYSUTCDATETIME(),
          DeletedByUserId = @deletedByUserId,
          DeleteReason = @deleteReason,
          Body = NULL
        WHERE Id = @messageId;
      `);

    await transaction.commit();

    return { success: true };
  } catch (err) {
    await transaction.rollback();
    throw err;
  }
}
/**
 * @async @function getUserDisplayName() retrieves the display name of a user.
 * @param {number} userId - The ID of the user
 * @param {Object} [transaction=null] - The transaction object, if any
 * @returns {string} The display name of the user
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * EXECUTE the SQL query to retrieve the display name of the user
 * RETURN the display name of the user
 */
async function getUserDisplayName(userId, transaction = null) {
  const request = transaction ? transaction.request() : pool.request();

  const result = await request
    .input("userId", sql.Int, Number(userId))
    .query(`
      SELECT TOP 1 DISPLAY_NAME
      FROM dbo.Users_From_LDAP
      WHERE Id = @userId;
    `);

  return result.recordset[0]?.DISPLAY_NAME || `User ${userId}`;
}

/**
 * @async @function assertCanManageConversation() checks if a user has permission to manage a conversation.
 * @param {number} conversationId - The ID of the conversation
 * @param {number} actorUserId - The ID of the user performing the action
 * @param {Object} [transaction=null] - The transaction object, if any
 * @returns {Object} The permissions of the user for the conversation
 * @throws {Error} If the user does not have permission to manage the conversation
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * EXECUTE the SQL query to retrieve the user's permissions for the conversation
 * IF the user does not have permission, THROW an error
 * RETURN the user's permissions
 */
async function assertCanManageConversation(conversationId, actorUserId, transaction = null) {
  const request = transaction ? transaction.request() : pool.request();

  const result = await request
    .input("conversationId", sql.Int, Number(conversationId))
    .input("actorUserId", sql.Int, Number(actorUserId))
    .query(`
      SELECT TOP 1
        IsConversationOwner,
        CanManageParticipants,
        CanRenameConversation
      FROM dbo.Chat_Participants
      WHERE ConversationId = @conversationId
        AND UserId = @actorUserId;
    `);

  const permissions = result.recordset[0];

  if (!permissions || (!permissions.IsConversationOwner && !permissions.CanManageParticipants)) {
    throw new Error("You do not have permission to manage this group.");
  }

  return permissions;
}

/**
 * @async @function addConversationParticipants() adds participants to a conversation.
 * @param {Object} params - The parameters for adding participants
 * @param {number} params.conversationId - The ID of the conversation
 * @param {number} params.actorUserId - The ID of the user performing the action
 * @param {number[]} params.userIds - The IDs of the users to add
 * @returns {Object} An object indicating the success of the operation
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * BEGIN a transaction
 *   ASSERT the actor can manage the conversation
 *   RETRIEVE the display name of the actor
 *   FOR each user ID
 *     RETRIEVE the display name of the user
 *     IF the user is already a participant
 *       UPDATE the participant's status
 *     ELSE
 *       INSERT the user as a new participant
 *     INSERT a system message indicating the user was added
 *   UPDATE the conversation's UpdatedAt timestamp
 *   COMMIT the transaction
 *   RETURN a success object
 */
export async function addConversationParticipants({ conversationId, actorUserId, userIds }) {
  await poolConnect;

  const transaction = pool.transaction();
  await transaction.begin();

  try {
    await assertCanManageConversation(conversationId, actorUserId, transaction);

    const actorName = await getUserDisplayName(actorUserId, transaction);

    for (const userId of userIds.map(Number)) {
      const userName = await getUserDisplayName(userId, transaction);

      await transaction.request()
        .input("conversationId", sql.Int, Number(conversationId))
        .input("userId", sql.Int, userId)
        .query(`
          IF EXISTS (
            SELECT 1
            FROM dbo.Chat_Participants
            WHERE ConversationId = @conversationId
              AND UserId = @userId
          )
          BEGIN
            UPDATE dbo.Chat_Participants
            SET
              IsArchived = 0,
              LeftAt = NULL,
              IsMuted = 0,
              MutedUntil = NULL
            WHERE ConversationId = @conversationId
              AND UserId = @userId;
          END
          ELSE
          BEGIN
            INSERT INTO dbo.Chat_Participants (
              ConversationId,
              UserId
            )
            VALUES (
              @conversationId,
              @userId
            );
          END
        `);

      await transaction.request()
        .input("conversationId", sql.Int, Number(conversationId))
        .input("actorUserId", sql.Int, Number(actorUserId))
        .input("body", sql.NVarChar(sql.MAX), `${actorName} added ${userName} to the group.`)
        .query(`
          INSERT INTO dbo.Chat_Messages (
            ConversationId,
            SenderUserId,
            Body,
            MessageType
          )
          VALUES (
            @conversationId,
            @actorUserId,
            @body,
            'SYSTEM'
          );
        `);
    }

    await transaction.request()
      .input("conversationId", sql.Int, Number(conversationId))
      .query(`
        UPDATE dbo.Chat_Conversations
        SET UpdatedAt = SYSUTCDATETIME()
        WHERE Id = @conversationId;
      `);

    await transaction.commit();

    return { success: true };
  } catch (err) {
    await transaction.rollback();
    throw err;
  }
}
/**
 * @async @function removeConversationParticipant() removes a participant from a conversation.
 * @param {Object} params - The parameters for removing a participant
 * @param {number} params.conversationId - The ID of the conversation
 * @param {number} params.actorUserId - The ID of the user performing the action
 * @param {number} params.targetUserId - The ID of the user to remove
 * @returns {Object} An object indicating the success of the operation
 * @throws {Error} If the user does not have permission to manage the conversation
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * BEGIN a transaction
 *   ASSERT the actor can manage the conversation
 *   RETRIEVE the display name of the actor and target user
 *   UPDATE the participant's status to indicate they have left
 *   INSERT a system message indicating the user was removed
 *   UPDATE the conversation's UpdatedAt timestamp
 *   COMMIT the transaction
 *   RETURN a success object
 */
export async function removeConversationParticipant({ conversationId, actorUserId, targetUserId }) {
  await poolConnect;

  const transaction = pool.transaction();
  await transaction.begin();

  try {
    await assertCanManageConversation(conversationId, actorUserId, transaction);

    const actorName = await getUserDisplayName(actorUserId, transaction);
    const targetName = await getUserDisplayName(targetUserId, transaction);

    await transaction.request()
      .input("conversationId", sql.Int, Number(conversationId))
      .input("targetUserId", sql.Int, Number(targetUserId))
      .query(`
        UPDATE dbo.Chat_Participants
        SET
          IsArchived = 1,
          LeftAt = SYSUTCDATETIME(),
          IsConversationOwner = 0,
          CanManageParticipants = 0,
          CanRenameConversation = 0
        WHERE ConversationId = @conversationId
          AND UserId = @targetUserId
          AND IsConversationOwner = 0;
      `);

    await transaction.request()
      .input("conversationId", sql.Int, Number(conversationId))
      .input("actorUserId", sql.Int, Number(actorUserId))
      .input("body", sql.NVarChar(sql.MAX), `${actorName} removed ${targetName} from the group.`)
      .query(`
        INSERT INTO dbo.Chat_Messages (
          ConversationId,
          SenderUserId,
          Body,
          MessageType
        )
        VALUES (
          @conversationId,
          @actorUserId,
          @body,
          'SYSTEM'
        );
      `);

    await transaction.request()
      .input("conversationId", sql.Int, Number(conversationId))
      .query(`
        UPDATE dbo.Chat_Conversations
        SET UpdatedAt = SYSUTCDATETIME()
        WHERE Id = @conversationId;
      `);

    await transaction.commit();

    return { success: true };
  } catch (err) {
    await transaction.rollback();
    throw err;
  }
}
/**
 * @async @function renameGroupConversation() renames a group conversation.
 * @param {Object} params - The parameters for renaming the conversation
 * @param {number} params.conversationId - The ID of the conversation
 * @param {number} params.actorUserId - The ID of the user performing the action
 * @param {string} params.title - The new title for the conversation
 * @returns {Object} An object indicating the success of the operation
 * @throws {Error} If the user does not have permission to rename the conversation
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * BEGIN a transaction
 *   RETRIEVE the user's permissions for the conversation
 *   IF the user does not have permission, THROW an error
 *   RETRIEVE the old title of the conversation
 *   RETRIEVE the display name of the actor
 *   UPDATE the conversation's title
 *   INSERT a system message indicating the conversation was renamed
 *   COMMIT the transaction
 *   RETURN a success object
 */
export async function renameGroupConversation({ conversationId, actorUserId, title }) {
  await poolConnect;

  const transaction = pool.transaction();
  await transaction.begin();

  try {
    const permissionResult = await transaction.request()
      .input("conversationId", sql.Int, Number(conversationId))
      .input("actorUserId", sql.Int, Number(actorUserId))
      .query(`
        SELECT TOP 1
          IsConversationOwner,
          CanRenameConversation
        FROM dbo.Chat_Participants
        WHERE ConversationId = @conversationId
          AND UserId = @actorUserId;
      `);

    const permissions = permissionResult.recordset[0];

    if (!permissions || (!permissions.IsConversationOwner && !permissions.CanRenameConversation)) {
      throw new Error("You do not have permission to rename this group.");
    }

    const oldTitleResult = await transaction.request()
      .input("conversationId", sql.Int, Number(conversationId))
      .query(`
        SELECT TOP 1 Title
        FROM dbo.Chat_Conversations
        WHERE Id = @conversationId;
      `);

    const oldTitle = oldTitleResult.recordset[0]?.Title || "Untitled Group";
    const actorName = await getUserDisplayName(actorUserId, transaction);

    await transaction.request()
      .input("conversationId", sql.Int, Number(conversationId))
      .input("title", sql.NVarChar(200), title)
      .query(`
        UPDATE dbo.Chat_Conversations
        SET
          Title = @title,
          UpdatedAt = SYSUTCDATETIME()
        WHERE Id = @conversationId
          AND ConversationType = 'GROUP';
      `);

    await transaction.request()
      .input("conversationId", sql.Int, Number(conversationId))
      .input("actorUserId", sql.Int, Number(actorUserId))
      .input("body", sql.NVarChar(sql.MAX), `${actorName} renamed the group from "${oldTitle}" to "${title}".`)
      .query(`
        INSERT INTO dbo.Chat_Messages (
          ConversationId,
          SenderUserId,
          Body,
          MessageType
        )
        VALUES (
          @conversationId,
          @actorUserId,
          @body,
          'SYSTEM'
        );
      `);

    await transaction.commit();

    return { success: true };
  } catch (err) {
    await transaction.rollback();
    throw err;
  }
}
/**
 * @async @function updateParticipantPermissions() updates the permissions of a participant in a conversation.
 * @param {Object} params - The parameters for updating the participant's permissions
 * @param {number} params.conversationId - The ID of the conversation
 * @param {number} params.actorUserId - The ID of the user performing the action
 * @param {number} params.targetUserId - The ID of the user whose permissions are being updated
 * @param {boolean} params.canManageParticipants - Whether the target user can manage participants
 * @param {boolean} params.canRenameConversation - Whether the target user can rename the conversation
 * @returns {Object} An object indicating the success of the operation
 * @throws {Error} If the user does not have permission to manage the conversation
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * BEGIN a transaction
 *   ASSERT the actor can manage the conversation
 *   RETRIEVE the display names of the actor and target user
 *   UPDATE the target user's permissions in the conversation
 *   INSERT a system message indicating the permissions were updated
 *   COMMIT the transaction
 *   RETURN a success object
 */
export async function updateParticipantPermissions({
  conversationId,
  actorUserId,
  targetUserId,
  canManageParticipants,
  canRenameConversation
}) {
  await poolConnect;

  const transaction = pool.transaction();
  await transaction.begin();

  try {
    await assertCanManageConversation(conversationId, actorUserId, transaction);

    const actorName = await getUserDisplayName(actorUserId, transaction);
    const targetName = await getUserDisplayName(targetUserId, transaction);

    await transaction.request()
      .input("conversationId", sql.Int, Number(conversationId))
      .input("targetUserId", sql.Int, Number(targetUserId))
      .input("canManageParticipants", sql.Bit, Boolean(canManageParticipants))
      .input("canRenameConversation", sql.Bit, Boolean(canRenameConversation))
      .query(`
        UPDATE dbo.Chat_Participants
        SET
          CanManageParticipants = @canManageParticipants,
          CanRenameConversation = @canRenameConversation
        WHERE ConversationId = @conversationId
          AND UserId = @targetUserId
          AND IsConversationOwner = 0;
      `);

    await transaction.request()
      .input("conversationId", sql.Int, Number(conversationId))
      .input("actorUserId", sql.Int, Number(actorUserId))
      .input("body", sql.NVarChar(sql.MAX), `${actorName} updated permissions for ${targetName}.`)
      .query(`
        INSERT INTO dbo.Chat_Messages (
          ConversationId,
          SenderUserId,
          Body,
          MessageType
        )
        VALUES (
          @conversationId,
          @actorUserId,
          @body,
          'SYSTEM'
        );
      `);

    await transaction.commit();

    return { success: true };
  } catch (err) {
    await transaction.rollback();
    throw err;
  }
}
/**
 * @async @function leaveGroupConversation() allows a user to leave a group conversation, optionally transferring ownership to another participant.
 * @param {Object} params - The parameters for leaving the conversation
 * @param {number} params.conversationId - The ID of the conversation
 * @param {number} params.userId - The ID of the user leaving the conversation
 * @param {number|null} [params.nextOwnerUserId=null] - The ID of the new owner, if applicable
 * @returns {Object} An object indicating the success of the operation or if a new owner is required
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * BEGIN a transaction
 *   RETRIEVE the user's display name
 *   CHECK if the conversation exists and its type
 *   IF it's a direct conversation, archive the participant and commit
 *   CHECK if the user is an owner and handle ownership transfer if necessary
 *   UPDATE the participant's status to indicate they have left
 *   INSERT a system message indicating the user left the group
 *   CHECK if there are any remaining active participants and handle accordingly
 *   COMMIT the transaction
 *   RETURN a success object or indicate if a new owner is required
 */
export async function leaveGroupConversation({ conversationId, userId, nextOwnerUserId = null }) {
  await poolConnect;

  const transaction = pool.transaction();
  await transaction.begin();

  try {
    const userName = await getUserDisplayName(userId, transaction);

    const conversationResult = await transaction.request()
      .input("conversationId", sql.Int, Number(conversationId))
      .query(`
        SELECT TOP 1 ConversationType
        FROM dbo.Chat_Conversations
        WHERE Id = @conversationId
          AND IsDeleted = 0;
      `);

    const conversationType = conversationResult.recordset[0]?.ConversationType;

    if (!conversationType) {
      throw new Error("Conversation not found.");
    }

    if (conversationType === "DIRECT") {
      await transaction.request()
        .input("conversationId", sql.Int, Number(conversationId))
        .input("userId", sql.Int, Number(userId))
        .query(`
          UPDATE dbo.Chat_Participants
          SET
            IsArchived = 1,
            LeftAt = SYSUTCDATETIME()
          WHERE ConversationId = @conversationId
            AND UserId = @userId;
        `);

      await transaction.commit();
      return { success: true };
    }

    const ownershipResult = await transaction.request()
      .input("conversationId", sql.Int, Number(conversationId))
      .input("userId", sql.Int, Number(userId))
      .query(`
        SELECT TOP 1 IsConversationOwner
        FROM dbo.Chat_Participants
        WHERE ConversationId = @conversationId
          AND UserId = @userId
          AND ISNULL(IsArchived, 0) = 0
          AND LeftAt IS NULL;
      `);

    const isOwner = Boolean(ownershipResult.recordset[0]?.IsConversationOwner);

    if (isOwner) {
      const activeParticipantCount = await transaction.request()
        .input("conversationId", sql.Int, Number(conversationId))
        .input("userId", sql.Int, Number(userId))
        .query(`
          SELECT COUNT(*) AS ActiveCount
          FROM dbo.Chat_Participants
          WHERE ConversationId = @conversationId
            AND UserId <> @userId
            AND ISNULL(IsArchived, 0) = 0
            AND LeftAt IS NULL;
        `);

      const remainingCount = Number(activeParticipantCount.recordset[0]?.ActiveCount || 0);

      if (remainingCount > 0 && !nextOwnerUserId) {
        await transaction.rollback();

        return {
          success: false,
          requiresNewOwner: true,
          message: "Select a new owner before leaving this group."
        };
      }

      if (remainingCount > 0) {
        const newOwnerCheck = await transaction.request()
          .input("conversationId", sql.Int, Number(conversationId))
          .input("nextOwnerUserId", sql.Int, Number(nextOwnerUserId))
          .query(`
            SELECT TOP 1 UserId
            FROM dbo.Chat_Participants
            WHERE ConversationId = @conversationId
              AND UserId = @nextOwnerUserId
              AND ISNULL(IsArchived, 0) = 0
              AND LeftAt IS NULL;
          `);

        if (!newOwnerCheck.recordset[0]) {
          throw new Error("Selected new owner is not an active participant.");
        }

        await transaction.request()
          .input("conversationId", sql.Int, Number(conversationId))
          .input("nextOwnerUserId", sql.Int, Number(nextOwnerUserId))
          .query(`
            UPDATE dbo.Chat_Participants
            SET
              IsConversationOwner = 1,
              CanManageParticipants = 1,
              CanRenameConversation = 1
            WHERE ConversationId = @conversationId
              AND UserId = @nextOwnerUserId;
          `);
      }
    }

    await transaction.request()
      .input("conversationId", sql.Int, Number(conversationId))
      .input("userId", sql.Int, Number(userId))
      .query(`
        UPDATE dbo.Chat_Participants
        SET
          IsArchived = 1,
          LeftAt = SYSUTCDATETIME(),
          IsConversationOwner = 0,
          CanManageParticipants = 0,
          CanRenameConversation = 0
        WHERE ConversationId = @conversationId
          AND UserId = @userId;
      `);

    await transaction.request()
      .input("conversationId", sql.Int, Number(conversationId))
      .input("userId", sql.Int, Number(userId))
      .input("body", sql.NVarChar(sql.MAX), `${userName} left the group.`)
      .query(`
        INSERT INTO dbo.Chat_Messages (
          ConversationId,
          SenderUserId,
          Body,
          MessageType
        )
        VALUES (
          @conversationId,
          @userId,
          @body,
          'SYSTEM'
        );
      `);

    const activeCountAfter = await transaction.request()
      .input("conversationId", sql.Int, Number(conversationId))
      .query(`
        SELECT COUNT(*) AS ActiveCount
        FROM dbo.Chat_Participants
        WHERE ConversationId = @conversationId
          AND ISNULL(IsArchived, 0) = 0
          AND LeftAt IS NULL;
      `);

    if (Number(activeCountAfter.recordset[0]?.ActiveCount || 0) === 0) {
      await transaction.request()
        .input("conversationId", sql.Int, Number(conversationId))
        .query(`
          UPDATE dbo.Chat_Conversations
          SET
            IsDeleted = 1,
            DeletedAt = SYSUTCDATETIME(),
            UpdatedAt = SYSUTCDATETIME()
          WHERE Id = @conversationId;
        `);
    } else {
      await transaction.request()
        .input("conversationId", sql.Int, Number(conversationId))
        .query(`
          UPDATE dbo.Chat_Conversations
          SET UpdatedAt = SYSUTCDATETIME()
          WHERE Id = @conversationId;
        `);
    }

    await transaction.commit();

    return { success: true };
  } catch (err) {
    await transaction.rollback();
    throw err;
  }
}
/**
 * @async @function muteConversation() allows a user to mute a conversation.
 * @param {Object} params - The parameters for muting the conversation
 * @param {number} params.conversationId - The ID of the conversation
 * @param {number} params.userId - The ID of the user muting the conversation
 * @param {Date|null} [params.mutedUntil=null] - The date until which the conversation is muted
 * @returns {Object} An object indicating the success of the operation
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * EXECUTE the SQL query to update the participant's mute status and muted until date
 * RETURN a success object
 */
export async function muteConversation({ conversationId, userId, mutedUntil = null }) {
  await poolConnect;

  await pool.request()
    .input("conversationId", sql.Int, Number(conversationId))
    .input("userId", sql.Int, Number(userId))
    .input("mutedUntil", sql.DateTime2, mutedUntil ? new Date(mutedUntil) : null)
    .query(`
      UPDATE dbo.Chat_Participants
      SET
        IsMuted = 1,
        MutedUntil = @mutedUntil
      WHERE ConversationId = @conversationId
        AND UserId = @userId
        AND ISNULL(IsArchived, 0) = 0
        AND LeftAt IS NULL;
    `);

  return { success: true };
}

/**
 * @async @function unmuteConversation() allows a user to unmute a conversation.
 * @param {Object} params - The parameters for unmuting the conversation
 * @param {number} params.conversationId - The ID of the conversation
 * @param {number} params.userId - The ID of the user unmuting the conversation
 * @returns {Object} An object indicating the success of the operation
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * EXECUTE the SQL query to update the participant's mute status and muted until date
 * RETURN a success object
 */
export async function unmuteConversation({ conversationId, userId }) {
  await poolConnect;

  await pool.request()
    .input("conversationId", sql.Int, Number(conversationId))
    .input("userId", sql.Int, Number(userId))
    .query(`
      UPDATE dbo.Chat_Participants
      SET
        IsMuted = 0,
        MutedUntil = NULL
      WHERE ConversationId = @conversationId
        AND UserId = @userId;
    `);

  return { success: true };
}
/**
 * @async @function markUserOnline() marks a user as online.
 * @param {number} userId - The ID of the user
 * @param {string|null} [socketId=null] - The socket ID of the user's connection
 * @returns {Object} An object indicating the success of the operation
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * EXECUTE the SQL query to update the user's online status and socket ID
 * RETURN a success object
 */
export async function markUserOnline(userId, socketId = null) {
  await poolConnect;

  await pool.request()
    .input("userId", sql.Int, Number(userId))
    .input("socketId", sql.NVarChar(200), socketId)
    .query(`
      MERGE dbo.Chat_Presence AS target
      USING (SELECT @userId AS UserId) AS source
      ON target.UserId = source.UserId
      WHEN MATCHED THEN
        UPDATE SET
          IsOnline = 1,
          CurrentSocketId = @socketId,
          LastPresencePing = SYSUTCDATETIME(),
          UpdatedAt = SYSUTCDATETIME()
      WHEN NOT MATCHED THEN
        INSERT (UserId, IsOnline, CurrentSocketId, LastPresencePing, UpdatedAt)
        VALUES (@userId, 1, @socketId, SYSUTCDATETIME(), SYSUTCDATETIME());
    `);

  return { success: true };
}

/**
 * @async @function markUserOffline() marks a user as offline.
 * @param {number} userId - The ID of the user
 * @returns {Object} An object indicating the success of the operation
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * EXECUTE the SQL query to update the user's offline status and last seen time
 * RETURN a success object
 */
export async function markUserOffline(userId) {
  await poolConnect;

  await pool.request()
    .input("userId", sql.Int, Number(userId))
    .query(`
      MERGE dbo.Chat_Presence AS target
      USING (SELECT @userId AS UserId) AS source
      ON target.UserId = source.UserId
      WHEN MATCHED THEN
        UPDATE SET
          IsOnline = 0,
          LastSeenAt = SYSUTCDATETIME(),
          CurrentSocketId = NULL,
          UpdatedAt = SYSUTCDATETIME()
      WHEN NOT MATCHED THEN
        INSERT (UserId, IsOnline, LastSeenAt, UpdatedAt)
        VALUES (@userId, 0, SYSUTCDATETIME(), SYSUTCDATETIME());
    `);

  return { success: true };
}
/**
 * @async @function markConversationRead() marks a conversation as read for a user.
 * @param {Object} params - The parameters for marking the conversation as read
 * @param {number} params.conversationId - The ID of the conversation
 * @param {number} params.userId - The ID of the user
 * @returns {Object} An object indicating the success of the operation
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * EXECUTE the SQL query to update the participant's last read message ID and timestamp
 * RETURN a success object
 */
export async function markConversationRead({ conversationId, userId }) {
  await poolConnect;

  await pool.request()
    .input("conversationId", sql.Int, Number(conversationId))
    .input("userId", sql.Int, Number(userId))
    .query(`
      UPDATE cp
      SET
        LastReadMessageId = latest.LastMessageId,
        LastReadAt = SYSUTCDATETIME()
      FROM dbo.Chat_Participants cp
      CROSS APPLY (
        SELECT MAX(Id) AS LastMessageId
        FROM dbo.Chat_Messages
        WHERE ConversationId = @conversationId
      ) latest
      WHERE cp.ConversationId = @conversationId
        AND cp.UserId = @userId;
    `);

  return { success: true };
}
/**
 * @async @function getUnreadCount() retrieves the unread message count for a user.
 * @param {number} userId - The ID of the user
 * @returns {Object} An object containing the unread message count
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * EXECUTE the SQL query to count unread messages for the user
 * RETURN the unread message count
 */
export async function getUnreadCount(userId) {
  await poolConnect;

  const result = await pool.request()
    .input("userId", sql.Int, Number(userId))
    .query(`
      SELECT
        COUNT(m.Id) AS UnreadCount
      FROM dbo.Chat_Participants cp
      JOIN dbo.Chat_Messages m
        ON m.ConversationId = cp.ConversationId
      JOIN dbo.Chat_Conversations c
        ON c.Id = cp.ConversationId
      WHERE cp.UserId = @userId
        AND c.IsDeleted = 0
        AND ISNULL(cp.IsArchived, 0) = 0
        AND cp.LeftAt IS NULL
       
        AND m.SenderUserId <> @userId
        AND m.IsDeleted = 0
        AND m.MessageType <> 'SYSTEM'
        AND m.Id > ISNULL(cp.LastReadMessageId, 0);
    `);

  return result.recordset[0] || { UnreadCount: 0 };
}
/**
 * @async @function getNotificationSettings() retrieves the notification settings for a user.
 * @param {number} userId - The ID of the user
 * @returns {Object} An object containing the user's notification settings
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * EXECUTE the SQL query to retrieve or initialize the user's notification settings
 * RETURN the notification settings
 */
export async function getNotificationSettings(userId) {
  await poolConnect;

  const result = await pool.request()
    .input("userId", sql.Int, Number(userId))
    .query(`
      IF NOT EXISTS (
        SELECT 1
        FROM dbo.Chat_Notification_Settings
        WHERE UserId = @userId
      )
      BEGIN
        INSERT INTO dbo.Chat_Notification_Settings (
          UserId,
          DesktopNotificationsEnabled,
          BrowserNotificationsEnabled,
          SoundEnabled
        )
        VALUES (
          @userId,
          1,
          1,
          1
        );
      END

      SELECT
        UserId,
        DesktopNotificationsEnabled,
        BrowserNotificationsEnabled,
        SoundEnabled
      FROM dbo.Chat_Notification_Settings
      WHERE UserId = @userId;
    `);

  return result.recordset[0];
}
/**
 * @async @function getRecoverableConversations() retrieves recoverable conversations for a user.
 * @param {number} userId - The ID of the user
 * @returns {Array} An array of recoverable conversations
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * EXECUTE the SQL query to retrieve recoverable conversations for the user
 * RETURN the recoverable conversations
 */
export async function getRecoverableConversations(userId) {
  await poolConnect;

  const result = await pool.request()
    .input("userId", sql.Int, Number(userId))
    .query(`
      SELECT
        c.Id,
        c.ConversationType,
        c.Title,
        c.CreatedByUserId,
        c.UpdatedAt,
        cp.LeftAt,
        cp.IsArchived,

        CASE
          WHEN c.ConversationType = 'DIRECT' THEN otherUser.Id
          ELSE NULL
        END AS OtherUserId,

        CASE
          WHEN c.ConversationType = 'DIRECT' THEN otherUser.DISPLAY_NAME
          ELSE c.Title
        END AS DisplayTitle,

        (
          SELECT TOP 1 m.CreatedAt
          FROM dbo.Chat_Messages m
          WHERE m.ConversationId = c.Id
          ORDER BY m.CreatedAt DESC
        ) AS LastMessageAt,

        (
          SELECT TOP 1
            CASE WHEN m.IsDeleted = 1 THEN 'Message deleted' ELSE m.Body END
          FROM dbo.Chat_Messages m
          WHERE m.ConversationId = c.Id
          ORDER BY m.CreatedAt DESC
        ) AS LastMessage

      FROM dbo.Chat_Conversations c
      JOIN dbo.Chat_Participants cp
        ON cp.ConversationId = c.Id

      LEFT JOIN dbo.Chat_Participants otherCp
        ON otherCp.ConversationId = c.Id
        AND otherCp.UserId <> @userId

      LEFT JOIN dbo.Users_From_LDAP otherUser
        ON otherUser.Id = otherCp.UserId

      WHERE cp.UserId = @userId
        AND c.IsDeleted = 0
        AND ISNULL(cp.IsArchived, 0) = 1
        AND cp.LeftAt >= DATEADD(DAY, -30, SYSUTCDATETIME())

      ORDER BY cp.LeftAt DESC;
    `);

  return result.recordset || [];
}
/**
 * @async @function recoverConversation() recovers a conversation for a user.
 * @param {Object} params - The parameters for recovering the conversation
 * @param {number} params.conversationId - The ID of the conversation
 * @param {number} params.userId - The ID of the user
 * @returns {Object} An object indicating the success of the operation
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * BEGIN a database transaction
 * EXECUTE the SQL queries to recover the conversation and update relevant fields
 * COMMIT the transaction
 * RETURN a success object
 */
export async function recoverConversation({ conversationId, userId }) {
  await poolConnect;

  const transaction = pool.transaction();
  await transaction.begin();

  try {
    const conversationResult = await transaction.request()
      .input("conversationId", sql.Int, Number(conversationId))
      .query(`
        SELECT TOP 1 ConversationType
        FROM dbo.Chat_Conversations
        WHERE Id = @conversationId
          AND IsDeleted = 0;
      `);

    const conversationType = conversationResult.recordset[0]?.ConversationType;

    if (!conversationType) {
      throw new Error("Conversation cannot be recovered.");
    }

    const ownerResult = await transaction.request()
      .input("conversationId", sql.Int, Number(conversationId))
      .query(`
        SELECT TOP 1 UserId
        FROM dbo.Chat_Participants
        WHERE ConversationId = @conversationId
          AND IsConversationOwner = 1
          AND ISNULL(IsArchived, 0) = 0
          AND LeftAt IS NULL;
      `);

    const hasActiveOwner = Boolean(ownerResult.recordset[0]);

    await transaction.request()
      .input("conversationId", sql.Int, Number(conversationId))
      .input("userId", sql.Int, Number(userId))
      .input("makeOwner", sql.Bit, conversationType === "GROUP" && !hasActiveOwner ? 1 : 0)
      .query(`
        UPDATE dbo.Chat_Participants
        SET
          IsArchived = 0,
          LeftAt = NULL,
          IsMuted = 0,
          MutedUntil = NULL,
          IsConversationOwner = CASE WHEN @makeOwner = 1 THEN 1 ELSE IsConversationOwner END,
          CanManageParticipants = CASE WHEN @makeOwner = 1 THEN 1 ELSE CanManageParticipants END,
          CanRenameConversation = CASE WHEN @makeOwner = 1 THEN 1 ELSE CanRenameConversation END
        WHERE ConversationId = @conversationId
          AND UserId = @userId
          AND IsArchived = 1
          AND LeftAt >= DATEADD(DAY, -30, SYSUTCDATETIME());
      `);

    await transaction.request()
      .input("conversationId", sql.Int, Number(conversationId))
      .query(`
        UPDATE dbo.Chat_Conversations
        SET UpdatedAt = SYSUTCDATETIME()
        WHERE Id = @conversationId;
      `);

    await transaction.commit();

    return { success: true };
  } catch (err) {
    await transaction.rollback();
    throw err;
  }
}
/**
 * @async @function updateNotificationSettings() updates the notification settings for a user.
 * @param {Object} params - The parameters for updating the notification settings
 * @param {number} params.userId - The ID of the user
 * @param {boolean} params.desktopNotificationsEnabled - Whether desktop notifications are enabled
 * @param {boolean} params.browserNotificationsEnabled - Whether browser notifications are enabled
 * @param {boolean} params.soundEnabled - Whether sound notifications are enabled
 * @returns {Object} An object containing the updated notification settings
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * EXECUTE the SQL query to update or insert the user's notification settings
 * RETURN the updated notification settings
 */
export async function updateNotificationSettings({
  userId,
  desktopNotificationsEnabled,
  browserNotificationsEnabled,
  soundEnabled
}) {
  await poolConnect;

  const result = await pool.request()
    .input("userId", sql.Int, Number(userId))
    .input("desktop", sql.Bit, Boolean(desktopNotificationsEnabled))
    .input("browser", sql.Bit, Boolean(browserNotificationsEnabled))
    .input("sound", sql.Bit, Boolean(soundEnabled))
    .query(`
      MERGE dbo.Chat_Notification_Settings AS target
      USING (SELECT @userId AS UserId) AS source
      ON target.UserId = source.UserId
      WHEN MATCHED THEN
        UPDATE SET
          DesktopNotificationsEnabled = @desktop,
          BrowserNotificationsEnabled = @browser,
          SoundEnabled = @sound,
          UpdatedAt = SYSUTCDATETIME()
      WHEN NOT MATCHED THEN
        INSERT (
          UserId,
          DesktopNotificationsEnabled,
          BrowserNotificationsEnabled,
          SoundEnabled
        )
        VALUES (
          @userId,
          @desktop,
          @browser,
          @sound
        );

      SELECT
        UserId,
        DesktopNotificationsEnabled,
        BrowserNotificationsEnabled,
        SoundEnabled
      FROM dbo.Chat_Notification_Settings
      WHERE UserId = @userId;
    `);

  return result.recordset[0];
}