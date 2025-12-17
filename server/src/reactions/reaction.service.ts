import { db } from '../db';
import logger from '../utils/logger';

// Allowed emoji reactions
export const ALLOWED_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🎉'];

export interface Reaction {
  id: number;
  message_id: number;
  user_id: number;
  emoji: string;
  created_at: Date;
  user_email?: string;
}

export interface ReactionCount {
  emoji: string;
  count: number;
  users: { id: number; email: string }[];
  hasReacted: boolean;
}

class ReactionService {
  // Add reaction to channel message
  async addReaction(messageId: number, userId: number, emoji: string): Promise<Reaction> {
    if (!ALLOWED_EMOJIS.includes(emoji)) {
      throw new Error(`Invalid emoji. Allowed: ${ALLOWED_EMOJIS.join(', ')}`);
    }

    try {
      const result = await db.query<Reaction>(
        `INSERT INTO message_reactions (message_id, user_id, emoji)
         VALUES ($1, $2, $3)
         ON CONFLICT (message_id, user_id, emoji) DO NOTHING
         RETURNING *`,
        [messageId, userId, emoji]
      );

      if (result.rows.length === 0) {
        // Reaction already exists, return existing
        const existing = await db.query<Reaction>(
          `SELECT * FROM message_reactions WHERE message_id = $1 AND user_id = $2 AND emoji = $3`,
          [messageId, userId, emoji]
        );
        return existing.rows[0];
      }

      logger.info('Reaction added', { messageId, userId, emoji });
      return result.rows[0];
    } catch (error) {
      logger.error('Failed to add reaction', { messageId, userId, emoji, error });
      throw error;
    }
  }

  // Remove reaction from channel message
  async removeReaction(messageId: number, userId: number, emoji: string): Promise<void> {
    try {
      await db.query(
        `DELETE FROM message_reactions WHERE message_id = $1 AND user_id = $2 AND emoji = $3`,
        [messageId, userId, emoji]
      );
      logger.info('Reaction removed', { messageId, userId, emoji });
    } catch (error) {
      logger.error('Failed to remove reaction', { messageId, userId, emoji, error });
      throw error;
    }
  }

  // Get reactions for a message
  async getReactions(messageId: number, currentUserId: number): Promise<ReactionCount[]> {
    try {
      const result = await db.query<{ emoji: string; user_id: number; user_email: string }>(
        `SELECT r.emoji, r.user_id, u.email as user_email
         FROM message_reactions r
         JOIN users u ON r.user_id = u.id
         WHERE r.message_id = $1
         ORDER BY r.emoji, r.created_at`,
        [messageId]
      );

      // Group by emoji
      const groupedReactions = new Map<string, { id: number; email: string }[]>();
      
      for (const row of result.rows) {
        if (!groupedReactions.has(row.emoji)) {
          groupedReactions.set(row.emoji, []);
        }
        groupedReactions.get(row.emoji)!.push({ id: row.user_id, email: row.user_email });
      }

      const reactionCounts: ReactionCount[] = [];
      for (const [emoji, users] of groupedReactions) {
        reactionCounts.push({
          emoji,
          count: users.length,
          users,
          hasReacted: users.some(u => u.id === currentUserId),
        });
      }

      return reactionCounts;
    } catch (error) {
      logger.error('Failed to get reactions', { messageId, error });
      throw error;
    }
  }

  // Get reactions for multiple messages (batch)
  async getReactionsBatch(messageIds: number[], currentUserId: number): Promise<Map<number, ReactionCount[]>> {
    try {
      if (messageIds.length === 0) return new Map();

      const result = await db.query<{ message_id: number; emoji: string; user_id: number; user_email: string }>(
        `SELECT r.message_id, r.emoji, r.user_id, u.email as user_email
         FROM message_reactions r
         JOIN users u ON r.user_id = u.id
         WHERE r.message_id = ANY($1)
         ORDER BY r.message_id, r.emoji, r.created_at`,
        [messageIds]
      );

      const messageReactions = new Map<number, Map<string, { id: number; email: string }[]>>();

      for (const row of result.rows) {
        if (!messageReactions.has(row.message_id)) {
          messageReactions.set(row.message_id, new Map());
        }
        const emojiMap = messageReactions.get(row.message_id)!;
        if (!emojiMap.has(row.emoji)) {
          emojiMap.set(row.emoji, []);
        }
        emojiMap.get(row.emoji)!.push({ id: row.user_id, email: row.user_email });
      }

      const result2 = new Map<number, ReactionCount[]>();
      for (const messageId of messageIds) {
        const emojiMap = messageReactions.get(messageId) || new Map();
        const counts: ReactionCount[] = [];
        for (const [emoji, users] of emojiMap) {
          counts.push({
            emoji,
            count: users.length,
            users,
            hasReacted: users.some((u: { id: number; email: string }) => u.id === currentUserId),
          });
        }
        result2.set(messageId, counts);
      }

      return result2;
    } catch (error) {
      logger.error('Failed to get reactions batch', { messageIds, error });
      throw error;
    }
  }

  async getDMReactionsBatch(messageIds: number[], currentUserId: number): Promise<Map<number, ReactionCount[]>> {
    try {
      if (messageIds.length === 0) return new Map();

      const result = await db.query<{ message_id: number; emoji: string; user_id: number; user_email: string }>(
        `SELECT r.message_id, r.emoji, r.user_id, u.email as user_email
         FROM dm_reactions r
         JOIN users u ON r.user_id = u.id
         WHERE r.message_id = ANY($1)
         ORDER BY r.message_id, r.emoji, r.created_at`,
        [messageIds]
      );

      const messageReactions = new Map<number, Map<string, { id: number; email: string }[]>>();

      for (const row of result.rows) {
        if (!messageReactions.has(row.message_id)) {
          messageReactions.set(row.message_id, new Map());
        }
        const emojiMap = messageReactions.get(row.message_id)!;
        if (!emojiMap.has(row.emoji)) {
          emojiMap.set(row.emoji, []);
        }
        emojiMap.get(row.emoji)!.push({ id: row.user_id, email: row.user_email });
      }

      const result2 = new Map<number, ReactionCount[]>();
      for (const messageId of messageIds) {
        const emojiMap = messageReactions.get(messageId) || new Map();
        const counts: ReactionCount[] = [];
        for (const [emoji, users] of emojiMap) {
          counts.push({
            emoji,
            count: users.length,
            users,
            hasReacted: users.some((u: { id: number; email: string }) => u.id === currentUserId),
          });
        }
        result2.set(messageId, counts);
      }

      return result2;
    } catch (error) {
      logger.error('Failed to get DM reactions batch', { messageIds, error });
      throw error;
    }
  }

  // Add reaction to DM
  async addDMReaction(messageId: number, userId: number, emoji: string): Promise<Reaction> {
    if (!ALLOWED_EMOJIS.includes(emoji)) {
      throw new Error(`Invalid emoji. Allowed: ${ALLOWED_EMOJIS.join(', ')}`);
    }

    try {
      // Verify user is part of the conversation
      const dm = await db.query(
        `SELECT * FROM direct_messages WHERE id = $1 AND (sender_id = $2 OR recipient_id = $2)`,
        [messageId, userId]
      );

      if (dm.rows.length === 0) {
        throw new Error('Message not found or access denied');
      }

      const result = await db.query<Reaction>(
        `INSERT INTO dm_reactions (message_id, user_id, emoji)
         VALUES ($1, $2, $3)
         ON CONFLICT (message_id, user_id, emoji) DO NOTHING
         RETURNING *`,
        [messageId, userId, emoji]
      );

      if (result.rows.length === 0) {
        const existing = await db.query<Reaction>(
          `SELECT * FROM dm_reactions WHERE message_id = $1 AND user_id = $2 AND emoji = $3`,
          [messageId, userId, emoji]
        );
        return existing.rows[0];
      }

      logger.info('DM reaction added', { messageId, userId, emoji });
      return result.rows[0];
    } catch (error) {
      logger.error('Failed to add DM reaction', { messageId, userId, emoji, error });
      throw error;
    }
  }

  // Remove DM reaction
  async removeDMReaction(messageId: number, userId: number, emoji: string): Promise<void> {
    try {
      await db.query(
        `DELETE FROM dm_reactions WHERE message_id = $1 AND user_id = $2 AND emoji = $3`,
        [messageId, userId, emoji]
      );
      logger.info('DM reaction removed', { messageId, userId, emoji });
    } catch (error) {
      logger.error('Failed to remove DM reaction', { messageId, userId, emoji, error });
      throw error;
    }
  }
}

export { ReactionService };
export const reactionService = new ReactionService();
