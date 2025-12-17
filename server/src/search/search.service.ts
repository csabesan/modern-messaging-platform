import { db } from '../db';
import logger from '../utils/logger';

export interface SearchResult {
  type: 'message' | 'channel' | 'user' | 'dm';
  id: number;
  content?: string;
  name?: string;
  email?: string;
  channel_id?: number;
  channel_name?: string;
  user_id?: number;
  user_email?: string;
  created_at?: Date;
  relevance?: number;
}

class SearchService {
  // Search messages in channels user is member of
  async searchMessages(userId: number, query: string, limit: number = 20): Promise<SearchResult[]> {
    try {
      const result = await db.query<SearchResult>(
        `SELECT 
          'message' as type,
          m.id,
          m.content,
          m.channel_id,
          c.name as channel_name,
          m.user_id,
          u.email as user_email,
          m.created_at,
          ts_rank(to_tsvector('english', m.content), plainto_tsquery('english', $2)) as relevance
         FROM messages m
         JOIN channels c ON m.channel_id = c.id
         JOIN channel_members cm ON c.id = cm.channel_id
         JOIN users u ON m.user_id = u.id
         WHERE cm.user_id = $1
           AND m.deleted_at IS NULL
           AND to_tsvector('english', m.content) @@ plainto_tsquery('english', $2)
         ORDER BY relevance DESC, m.created_at DESC
         LIMIT $3`,
        [userId, query, limit]
      );

      return result.rows;
    } catch (error) {
      logger.error('Search messages failed', { userId, query, error });
      throw error;
    }
  }

  // Search DMs
  async searchDMs(userId: number, query: string, limit: number = 20): Promise<SearchResult[]> {
    try {
      const result = await db.query<SearchResult>(
        `SELECT 
          'dm' as type,
          dm.id,
          dm.content,
          CASE WHEN dm.sender_id = $1 THEN dm.recipient_id ELSE dm.sender_id END as user_id,
          u.email as user_email,
          dm.created_at,
          ts_rank(to_tsvector('english', dm.content), plainto_tsquery('english', $2)) as relevance
         FROM direct_messages dm
         JOIN users u ON (CASE WHEN dm.sender_id = $1 THEN dm.recipient_id ELSE dm.sender_id END) = u.id
         WHERE (dm.sender_id = $1 OR dm.recipient_id = $1)
           AND dm.deleted_at IS NULL
           AND to_tsvector('english', dm.content) @@ plainto_tsquery('english', $2)
         ORDER BY relevance DESC, dm.created_at DESC
         LIMIT $3`,
        [userId, query, limit]
      );

      return result.rows;
    } catch (error) {
      logger.error('Search DMs failed', { userId, query, error });
      throw error;
    }
  }

  // Search channels (all channels)
  async searchChannels(query: string, limit: number = 10): Promise<SearchResult[]> {
    try {
      const result = await db.query<SearchResult>(
        `SELECT 
          'channel' as type,
          c.id,
          c.name,
          c.owner_id as user_id,
          u.email as user_email,
          c.created_at,
          ts_rank(to_tsvector('english', c.name), plainto_tsquery('english', $1)) as relevance
         FROM channels c
         JOIN users u ON c.owner_id = u.id
         WHERE to_tsvector('english', c.name) @@ plainto_tsquery('english', $1)
            OR c.name ILIKE $2
         ORDER BY relevance DESC, c.created_at DESC
         LIMIT $3`,
        [query, `%${query}%`, limit]
      );

      return result.rows;
    } catch (error) {
      logger.error('Search channels failed', { query, error });
      throw error;
    }
  }

  // Search users
  async searchUsers(query: string, excludeUserId?: number, limit: number = 10): Promise<SearchResult[]> {
    try {
      let sql = `
        SELECT 
          'user' as type,
          id,
          email,
          created_at
        FROM users
        WHERE email ILIKE $1
      `;
      const params: (string | number)[] = [`%${query}%`];
      let paramIndex = 2;

      if (excludeUserId) {
        sql += ` AND id != $${paramIndex}`;
        params.push(excludeUserId);
        paramIndex++;
      }

      sql += ` ORDER BY email LIMIT $${paramIndex}`;
      params.push(limit);

      const result = await db.query<SearchResult>(sql, params);
      return result.rows;
    } catch (error) {
      logger.error('Search users failed', { query, error });
      throw error;
    }
  }

  // Global search - search everything
  async searchAll(userId: number, query: string, limit: number = 10): Promise<{
    messages: SearchResult[];
    dms: SearchResult[];
    channels: SearchResult[];
    users: SearchResult[];
  }> {
    try {
      const [messages, dms, channels, users] = await Promise.all([
        this.searchMessages(userId, query, limit),
        this.searchDMs(userId, query, limit),
        this.searchChannels(query, limit),
        this.searchUsers(query, userId, limit),
      ]);

      return { messages, dms, channels, users };
    } catch (error) {
      logger.error('Global search failed', { userId, query, error });
      throw error;
    }
  }
}

export { SearchService };
export const searchService = new SearchService();
