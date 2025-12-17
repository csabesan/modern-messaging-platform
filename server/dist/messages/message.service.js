"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.messageService = exports.MessageService = void 0;
const db_1 = require("../db");
const cache_1 = require("../redis/cache");
const logger_1 = __importDefault(require("../utils/logger"));
class MessageService {
    async createMessage(channelId, userId, content) {
        try {
            const result = await db_1.db.query(`INSERT INTO messages (channel_id, user_id, content) 
         VALUES ($1, $2, $3) 
         RETURNING *`, [channelId, userId, content]);
            const message = result.rows[0];
            // Invalidate cache for this channel
            await cache_1.cacheService.invalidateChannelCache(channelId);
            logger_1.default.info('Message created', { messageId: message.id, channelId, userId });
            return message;
        }
        catch (error) {
            logger_1.default.error('Failed to create message', { channelId, userId, error });
            throw error;
        }
    }
    async getMessages(channelId, cursor, limit = 50) {
        try {
            // Try to get from cache if no cursor (first page)
            if (!cursor) {
                const cached = await cache_1.cacheService.getRecentMessages(channelId);
                if (cached) {
                    logger_1.default.debug('Retrieved messages from cache', { channelId });
                    return {
                        messages: cached,
                        nextCursor: null,
                        hasMore: false,
                    };
                }
            }
            // Parse cursor (timestamp of last message)
            const cursorDate = cursor ? new Date(cursor) : new Date();
            // Query messages with pagination
            const result = await db_1.db.query(`SELECT m.*, u.email as user_email
         FROM messages m
         INNER JOIN users u ON m.user_id = u.id
         WHERE m.channel_id = $1 AND m.created_at < $2
         ORDER BY m.created_at DESC
         LIMIT $3`, [channelId, cursorDate.toISOString(), limit + 1]);
            const messages = result.rows.slice(0, limit);
            const hasMore = result.rows.length > limit;
            const nextCursor = hasMore
                ? messages[messages.length - 1].created_at.toISOString()
                : null;
            // Cache first page
            if (!cursor && messages.length > 0) {
                await cache_1.cacheService.cacheRecentMessages(channelId, messages);
            }
            logger_1.default.debug('Retrieved messages from database', {
                channelId,
                count: messages.length,
                hasMore,
            });
            return {
                messages: messages.reverse(), // Return in chronological order
                nextCursor,
                hasMore,
            };
        }
        catch (error) {
            logger_1.default.error('Failed to get messages', { channelId, cursor, error });
            throw error;
        }
    }
    async getMessageById(messageId) {
        try {
            const result = await db_1.db.query('SELECT * FROM messages WHERE id = $1', [messageId]);
            return result.rows[0] || null;
        }
        catch (error) {
            logger_1.default.error('Failed to get message', { messageId, error });
            throw error;
        }
    }
}
exports.MessageService = MessageService;
exports.messageService = new MessageService();
//# sourceMappingURL=message.service.js.map