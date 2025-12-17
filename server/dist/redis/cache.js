"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.cacheService = exports.CacheService = void 0;
const index_1 = require("./index");
const logger_1 = __importDefault(require("../utils/logger"));
const CACHE_TTL = 3600; // 1 hour
// Message limit is passed as parameter to methods
class CacheService {
    // Cache recent messages per channel
    async cacheRecentMessages(channelId, messages) {
        try {
            const client = index_1.redisService.getClient();
            const key = `channel:${channelId}:recent_messages`;
            await client.setEx(key, CACHE_TTL, JSON.stringify(messages));
        }
        catch (error) {
            logger_1.default.error('Failed to cache recent messages', { channelId, error });
        }
    }
    async getRecentMessages(channelId) {
        try {
            const client = index_1.redisService.getClient();
            const key = `channel:${channelId}:recent_messages`;
            const cached = await client.get(key);
            return cached ? JSON.parse(cached) : null;
        }
        catch (error) {
            logger_1.default.error('Failed to get cached messages', { channelId, error });
            return null;
        }
    }
    async invalidateChannelCache(channelId) {
        try {
            const client = index_1.redisService.getClient();
            const key = `channel:${channelId}:recent_messages`;
            await client.del(key);
        }
        catch (error) {
            logger_1.default.error('Failed to invalidate channel cache', { channelId, error });
        }
    }
    // Online users tracking
    async setUserOnline(userId) {
        try {
            const client = index_1.redisService.getClient();
            const key = 'online_users';
            await client.sAdd(key, userId.toString());
        }
        catch (error) {
            logger_1.default.error('Failed to set user online', { userId, error });
        }
    }
    async setUserOffline(userId) {
        try {
            const client = index_1.redisService.getClient();
            const key = 'online_users';
            await client.sRem(key, userId.toString());
        }
        catch (error) {
            logger_1.default.error('Failed to set user offline', { userId, error });
        }
    }
    async getOnlineUsers() {
        try {
            const client = index_1.redisService.getClient();
            const key = 'online_users';
            const users = await client.sMembers(key);
            return users.map(id => parseInt(id, 10));
        }
        catch (error) {
            logger_1.default.error('Failed to get online users', error);
            return [];
        }
    }
    async isUserOnline(userId) {
        try {
            const client = index_1.redisService.getClient();
            const key = 'online_users';
            return await client.sIsMember(key, userId.toString());
        }
        catch (error) {
            logger_1.default.error('Failed to check user online status', { userId, error });
            return false;
        }
    }
    // Typing indicators
    async setUserTyping(channelId, userId) {
        try {
            const client = index_1.redisService.getClient();
            const key = `channel:${channelId}:typing`;
            await client.sAdd(key, userId.toString());
            await client.expire(key, 5); // Auto-expire after 5 seconds
        }
        catch (error) {
            logger_1.default.error('Failed to set user typing', { channelId, userId, error });
        }
    }
    async removeUserTyping(channelId, userId) {
        try {
            const client = index_1.redisService.getClient();
            const key = `channel:${channelId}:typing`;
            await client.sRem(key, userId.toString());
        }
        catch (error) {
            logger_1.default.error('Failed to remove user typing', { channelId, userId, error });
        }
    }
    async getTypingUsers(channelId) {
        try {
            const client = index_1.redisService.getClient();
            const key = `channel:${channelId}:typing`;
            const users = await client.sMembers(key);
            return users.map(id => parseInt(id, 10));
        }
        catch (error) {
            logger_1.default.error('Failed to get typing users', { channelId, error });
            return [];
        }
    }
}
exports.CacheService = CacheService;
exports.cacheService = new CacheService();
//# sourceMappingURL=cache.js.map