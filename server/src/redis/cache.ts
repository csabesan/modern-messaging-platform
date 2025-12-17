import { redisService } from './index';
import logger from '../utils/logger';

const CACHE_TTL = 3600; // 1 hour
// Message limit is passed as parameter to methods

export class CacheService {
  // Cache recent messages per channel
  async cacheRecentMessages(channelId: number, messages: unknown[]): Promise<void> {
    try {
      const client = redisService.getClient();
      const key = `channel:${channelId}:recent_messages`;
      await client.setEx(key, CACHE_TTL, JSON.stringify(messages));
    } catch (error) {
      logger.error('Failed to cache recent messages', { channelId, error });
    }
  }

  async getRecentMessages(channelId: number): Promise<unknown[] | null> {
    try {
      const client = redisService.getClient();
      const key = `channel:${channelId}:recent_messages`;
      const cached = await client.get(key);
      return cached ? JSON.parse(cached) : null;
    } catch (error) {
      logger.error('Failed to get cached messages', { channelId, error });
      return null;
    }
  }

  async invalidateChannelCache(channelId: number): Promise<void> {
    try {
      const client = redisService.getClient();
      const key = `channel:${channelId}:recent_messages`;
      await client.del(key);
    } catch (error) {
      logger.error('Failed to invalidate channel cache', { channelId, error });
    }
  }

  // Online users tracking
  async setUserOnline(userId: number): Promise<void> {
    try {
      const client = redisService.getClient();
      const key = 'online_users';
      await client.sAdd(key, userId.toString());
    } catch (error) {
      logger.error('Failed to set user online', { userId, error });
    }
  }

  async setUserOffline(userId: number): Promise<void> {
    try {
      const client = redisService.getClient();
      const key = 'online_users';
      await client.sRem(key, userId.toString());
    } catch (error) {
      logger.error('Failed to set user offline', { userId, error });
    }
  }

  async getOnlineUsers(): Promise<number[]> {
    try {
      const client = redisService.getClient();
      const key = 'online_users';
      const users = await client.sMembers(key);
      return users.map(id => parseInt(id, 10));
    } catch (error) {
      logger.error('Failed to get online users', error);
      return [];
    }
  }

  async isUserOnline(userId: number): Promise<boolean> {
    try {
      const client = redisService.getClient();
      const key = 'online_users';
      return await client.sIsMember(key, userId.toString());
    } catch (error) {
      logger.error('Failed to check user online status', { userId, error });
      return false;
    }
  }

  // Typing indicators
  async setUserTyping(channelId: number, userId: number): Promise<void> {
    try {
      const client = redisService.getClient();
      const key = `channel:${channelId}:typing`;
      await client.sAdd(key, userId.toString());
      await client.expire(key, 5); // Auto-expire after 5 seconds
    } catch (error) {
      logger.error('Failed to set user typing', { channelId, userId, error });
    }
  }

  async removeUserTyping(channelId: number, userId: number): Promise<void> {
    try {
      const client = redisService.getClient();
      const key = `channel:${channelId}:typing`;
      await client.sRem(key, userId.toString());
    } catch (error) {
      logger.error('Failed to remove user typing', { channelId, userId, error });
    }
  }

  async getTypingUsers(channelId: number): Promise<number[]> {
    try {
      const client = redisService.getClient();
      const key = `channel:${channelId}:typing`;
      const users = await client.sMembers(key);
      return users.map(id => parseInt(id, 10));
    } catch (error) {
      logger.error('Failed to get typing users', { channelId, error });
      return [];
    }
  }
}

export const cacheService = new CacheService();
