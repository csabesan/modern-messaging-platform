import { db } from '../db';
import { cacheService } from '../redis/cache';
import logger from '../utils/logger';

export interface Attachment {
  id: number;
  filename: string;
  original_name: string;
  mime_type: string;
  size: number;
  url: string;
}

export interface Message {
  id: number;
  channel_id: number;
  user_id: number;
  content: string;
  edited_at: Date | null;
  deleted_at: Date | null;
  created_at: Date;
  user_email?: string;
  attachments?: Attachment[];
}

export interface PaginatedMessages {
  messages: Message[];
  nextCursor: string | null;
  hasMore: boolean;
}

export class MessageService {
  async createMessage(channelId: number, userId: number, content: string): Promise<Message> {
    try {
      const result = await db.query<Message>(
        `INSERT INTO messages (channel_id, user_id, content) 
         VALUES ($1, $2, $3) 
         RETURNING *`,
        [channelId, userId, content]
      );

      const message = result.rows[0];

      // Invalidate cache for this channel
      await cacheService.invalidateChannelCache(channelId);

      logger.info('Message created', { messageId: message.id, channelId, userId });
      return message;
    } catch (error) {
      logger.error('Failed to create message', { channelId, userId, error });
      throw error;
    }
  }

  async editMessage(messageId: number, userId: number, newContent: string): Promise<Message> {
    try {
      // First verify ownership
      const existing = await this.getMessageById(messageId);
      if (!existing) {
        throw new Error('Message not found');
      }
      if (existing.user_id !== userId) {
        throw new Error('Not authorized to edit this message');
      }
      if (existing.deleted_at) {
        throw new Error('Cannot edit a deleted message');
      }

      const result = await db.query<Message>(
        `UPDATE messages 
         SET content = $1, edited_at = CURRENT_TIMESTAMP 
         WHERE id = $2 AND user_id = $3 AND deleted_at IS NULL
         RETURNING *`,
        [newContent, messageId, userId]
      );

      if (result.rows.length === 0) {
        throw new Error('Failed to edit message');
      }

      const message = result.rows[0];

      // Invalidate cache for this channel
      await cacheService.invalidateChannelCache(message.channel_id);

      logger.info('Message edited', { messageId, userId });
      return message;
    } catch (error) {
      logger.error('Failed to edit message', { messageId, userId, error });
      throw error;
    }
  }

  async deleteMessage(messageId: number, userId: number): Promise<Message> {
    try {
      // First verify ownership
      const existing = await this.getMessageById(messageId);
      if (!existing) {
        throw new Error('Message not found');
      }
      if (existing.user_id !== userId) {
        throw new Error('Not authorized to delete this message');
      }

      // Soft delete - set deleted_at timestamp
      const result = await db.query<Message>(
        `UPDATE messages 
         SET deleted_at = CURRENT_TIMESTAMP, content = '[Message deleted]'
         WHERE id = $1 AND user_id = $2
         RETURNING *`,
        [messageId, userId]
      );

      if (result.rows.length === 0) {
        throw new Error('Failed to delete message');
      }

      const message = result.rows[0];

      // Invalidate cache for this channel
      await cacheService.invalidateChannelCache(message.channel_id);

      logger.info('Message deleted', { messageId, userId });
      return message;
    } catch (error) {
      logger.error('Failed to delete message', { messageId, userId, error });
      throw error;
    }
  }

  async getMessages(
    channelId: number,
    cursor?: string,
    limit: number = 50
  ): Promise<PaginatedMessages> {
    try {
      // Try to get from cache if no cursor (first page)
      if (!cursor) {
        const cached = await cacheService.getRecentMessages(channelId);
        if (cached) {
          logger.debug('Retrieved messages from cache', { channelId });
          return {
            messages: cached as Message[],
            nextCursor: null,
            hasMore: false,
          };
        }
      }

      // Parse cursor (timestamp of last message)
      const cursorDate = cursor ? new Date(cursor) : new Date();

      // Query messages with pagination
      const result = await db.query<Message>(
        `SELECT m.*, u.email as user_email
         FROM messages m
         INNER JOIN users u ON m.user_id = u.id
         WHERE m.channel_id = $1 AND m.created_at < $2
         ORDER BY m.created_at DESC
         LIMIT $3`,
        [channelId, cursorDate.toISOString(), limit + 1]
      );

      const messages = result.rows.slice(0, limit);
      
      // Fetch attachments for all messages
      if (messages.length > 0) {
        const messageIds = messages.map(m => m.id);
        const attachmentsResult = await db.query<Attachment & { message_id: number }>(
          `SELECT id, message_id, filename, original_name, mime_type, size, url
           FROM file_attachments
           WHERE message_id = ANY($1)
           ORDER BY created_at`,
          [messageIds]
        );
        
        // Group attachments by message_id
        const attachmentsByMessage = new Map<number, Attachment[]>();
        attachmentsResult.rows.forEach(att => {
          const { message_id, ...attachment } = att;
          if (!attachmentsByMessage.has(message_id)) {
            attachmentsByMessage.set(message_id, []);
          }
          attachmentsByMessage.get(message_id)!.push(attachment);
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

      // Cache first page
      if (!cursor && messages.length > 0) {
        await cacheService.cacheRecentMessages(channelId, messages);
      }

      logger.debug('Retrieved messages from database', {
        channelId,
        count: messages.length,
        hasMore,
      });

      return {
        messages: messages.reverse(), // Return in chronological order
        nextCursor,
        hasMore,
      };
    } catch (error) {
      logger.error('Failed to get messages', { channelId, cursor, error });
      throw error;
    }
  }

  async getMessageById(messageId: number): Promise<Message | null> {
    try {
      const result = await db.query<Message>(
        'SELECT * FROM messages WHERE id = $1',
        [messageId]
      );
      return result.rows[0] || null;
    } catch (error) {
      logger.error('Failed to get message', { messageId, error });
      throw error;
    }
  }
}

export const messageService = new MessageService();
