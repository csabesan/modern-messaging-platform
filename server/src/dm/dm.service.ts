import { db } from '../db';
import logger from '../utils/logger';

export interface Attachment {
  id: number;
  filename: string;
  original_name: string;
  mime_type: string;
  size: number;
  url: string;
}

export interface DirectMessage {
  id: number;
  sender_id: number;
  recipient_id: number;
  content: string;
  edited_at: Date | null;
  deleted_at: Date | null;
  read_at: Date | null;
  created_at: Date;
  sender_email?: string;
  recipient_email?: string;
  attachments?: Attachment[];
}

export interface Conversation {
  user_id: number;
  user_email: string;
  last_message: string;
  last_message_at: Date;
  unread_count: number;
}

export interface PaginatedDMs {
  messages: DirectMessage[];
  nextCursor: string | null;
  hasMore: boolean;
}

export class DMService {
  async sendMessage(senderId: number, recipientId: number, content: string): Promise<DirectMessage> {
    try {
      if (senderId === recipientId) {
        throw new Error('Cannot send message to yourself');
      }

      // Verify recipient exists
      const recipientExists = await db.query(
        'SELECT id FROM users WHERE id = $1',
        [recipientId]
      );
      if (recipientExists.rows.length === 0) {
        throw new Error('Recipient not found');
      }

      const result = await db.query<DirectMessage>(
        `INSERT INTO direct_messages (sender_id, recipient_id, content) 
         VALUES ($1, $2, $3) 
         RETURNING *`,
        [senderId, recipientId, content]
      );

      const message = result.rows[0];
      logger.info('DM sent', { messageId: message.id, senderId, recipientId });
      return message;
    } catch (error) {
      logger.error('Failed to send DM', { senderId, recipientId, error });
      throw error;
    }
  }

  async getConversation(
    userId: number,
    otherUserId: number,
    cursor?: string,
    limit: number = 50
  ): Promise<PaginatedDMs> {
    try {
      const cursorDate = cursor ? new Date(cursor) : new Date();

      const result = await db.query<DirectMessage>(
        `SELECT dm.*, 
                sender.email as sender_email, 
                recipient.email as recipient_email
         FROM direct_messages dm
         INNER JOIN users sender ON dm.sender_id = sender.id
         INNER JOIN users recipient ON dm.recipient_id = recipient.id
         WHERE ((dm.sender_id = $1 AND dm.recipient_id = $2) 
                OR (dm.sender_id = $2 AND dm.recipient_id = $1))
           AND dm.created_at < $3
         ORDER BY dm.created_at DESC
         LIMIT $4`,
        [userId, otherUserId, cursorDate.toISOString(), limit + 1]
      );

      const messages = result.rows.slice(0, limit);
      
      // Fetch attachments for all messages
      if (messages.length > 0) {
        const messageIds = messages.map(m => m.id);
        const attachmentsResult = await db.query<Attachment & { dm_id: number }>(
          `SELECT id, dm_id, filename, original_name, mime_type, size, url
           FROM file_attachments
           WHERE dm_id = ANY($1)
           ORDER BY created_at`,
          [messageIds]
        );
        
        // Group attachments by dm_id
        const attachmentsByMessage = new Map<number, Attachment[]>();
        attachmentsResult.rows.forEach(att => {
          const { dm_id, ...attachment } = att;
          if (!attachmentsByMessage.has(dm_id)) {
            attachmentsByMessage.set(dm_id, []);
          }
          attachmentsByMessage.get(dm_id)!.push(attachment);
        });
        
        // Add attachments to messages
        messages.forEach(msg => {
          msg.attachments = attachmentsByMessage.get(msg.id) || [];
        });
      }
      
      const hasMore = result.rows.length > limit;
      const nextCursor = hasMore
        ? messages[messages.length - 1].created_at.toISOString()
        : null;

      // Mark messages as read
      await this.markAsRead(userId, otherUserId);

      return {
        messages: messages.reverse(),
        nextCursor,
        hasMore,
      };
    } catch (error) {
      logger.error('Failed to get conversation', { userId, otherUserId, error });
      throw error;
    }
  }

  async getConversationList(userId: number): Promise<Conversation[]> {
    try {
      const result = await db.query<Conversation>(
        `WITH conversation_partners AS (
          SELECT DISTINCT 
            CASE WHEN sender_id = $1 THEN recipient_id ELSE sender_id END as partner_id
          FROM direct_messages
          WHERE sender_id = $1 OR recipient_id = $1
        ),
        latest_messages AS (
          SELECT DISTINCT ON (partner_id)
            cp.partner_id,
            dm.content as last_message,
            dm.created_at as last_message_at
          FROM conversation_partners cp
          CROSS JOIN LATERAL (
            SELECT content, created_at
            FROM direct_messages
            WHERE (sender_id = $1 AND recipient_id = cp.partner_id)
               OR (sender_id = cp.partner_id AND recipient_id = $1)
            ORDER BY created_at DESC
            LIMIT 1
          ) dm
        ),
        unread_counts AS (
          SELECT 
            sender_id as partner_id,
            COUNT(*) as unread_count
          FROM direct_messages
          WHERE recipient_id = $1 AND read_at IS NULL AND deleted_at IS NULL
          GROUP BY sender_id
        )
        SELECT 
          u.id as user_id,
          u.email as user_email,
          lm.last_message,
          lm.last_message_at,
          COALESCE(uc.unread_count, 0)::integer as unread_count
        FROM latest_messages lm
        INNER JOIN users u ON u.id = lm.partner_id
        LEFT JOIN unread_counts uc ON uc.partner_id = lm.partner_id
        ORDER BY lm.last_message_at DESC`,
        [userId]
      );

      return result.rows;
    } catch (error) {
      logger.error('Failed to get conversation list', { userId, error });
      throw error;
    }
  }

  async markAsRead(userId: number, otherUserId: number): Promise<void> {
    try {
      await db.query(
        `UPDATE direct_messages 
         SET read_at = CURRENT_TIMESTAMP 
         WHERE recipient_id = $1 AND sender_id = $2 AND read_at IS NULL`,
        [userId, otherUserId]
      );
    } catch (error) {
      logger.error('Failed to mark messages as read', { userId, otherUserId, error });
    }
  }

  async editMessage(messageId: number, userId: number, newContent: string): Promise<DirectMessage> {
    try {
      const existing = await db.query<DirectMessage>(
        'SELECT * FROM direct_messages WHERE id = $1',
        [messageId]
      );

      if (existing.rows.length === 0) {
        throw new Error('Message not found');
      }
      if (existing.rows[0].sender_id !== userId) {
        throw new Error('Not authorized to edit this message');
      }
      if (existing.rows[0].deleted_at) {
        throw new Error('Cannot edit a deleted message');
      }

      const result = await db.query<DirectMessage>(
        `UPDATE direct_messages 
         SET content = $1, edited_at = CURRENT_TIMESTAMP 
         WHERE id = $2 AND sender_id = $3 AND deleted_at IS NULL
         RETURNING *`,
        [newContent, messageId, userId]
      );

      logger.info('DM edited', { messageId, userId });
      return result.rows[0];
    } catch (error) {
      logger.error('Failed to edit DM', { messageId, userId, error });
      throw error;
    }
  }

  async deleteMessage(messageId: number, userId: number): Promise<DirectMessage> {
    try {
      const existing = await db.query<DirectMessage>(
        'SELECT * FROM direct_messages WHERE id = $1',
        [messageId]
      );

      if (existing.rows.length === 0) {
        throw new Error('Message not found');
      }
      if (existing.rows[0].sender_id !== userId) {
        throw new Error('Not authorized to delete this message');
      }

      const result = await db.query<DirectMessage>(
        `UPDATE direct_messages 
         SET deleted_at = CURRENT_TIMESTAMP, content = '[Message deleted]'
         WHERE id = $1 AND sender_id = $2
         RETURNING *`,
        [messageId, userId]
      );

      logger.info('DM deleted', { messageId, userId });
      return result.rows[0];
    } catch (error) {
      logger.error('Failed to delete DM', { messageId, userId, error });
      throw error;
    }
  }

  async getUnreadCount(userId: number): Promise<number> {
    try {
      const result = await db.query<{ count: string }>(
        `SELECT COUNT(*) as count 
         FROM direct_messages 
         WHERE recipient_id = $1 AND read_at IS NULL AND deleted_at IS NULL`,
        [userId]
      );
      return parseInt(result.rows[0].count, 10);
    } catch (error) {
      logger.error('Failed to get unread count', { userId, error });
      return 0;
    }
  }

  async getDirectMessageById(messageId: number): Promise<DirectMessage | null> {
    try {
      const result = await db.query<DirectMessage>(
        `SELECT dm.*, 
                sender.email as sender_email, 
                recipient.email as recipient_email
         FROM direct_messages dm
         INNER JOIN users sender ON dm.sender_id = sender.id
         INNER JOIN users recipient ON dm.recipient_id = recipient.id
         WHERE dm.id = $1`,
        [messageId]
      );
      
      const dm = result.rows[0] || null;
      if (dm) {
        // Fetch attachments for this DM
        const attachmentsResult = await db.query<Attachment>(
          `SELECT id, filename, original_name, mime_type, size, url
           FROM file_attachments
           WHERE dm_id = $1
           ORDER BY created_at`,
          [messageId]
        );
        dm.attachments = attachmentsResult.rows;
      }
      
      return dm;
    } catch (error) {
      logger.error('Failed to get DM by id', { messageId, error });
      throw error;
    }
  }
}

export const dmService = new DMService();
