"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.channelService = exports.ChannelService = void 0;
const db_1 = require("../db");
const logger_1 = __importDefault(require("../utils/logger"));
class ChannelService {
    async createChannel(name, ownerId) {
        try {
            return await db_1.db.transaction(async (client) => {
                // Create channel
                const channelResult = await client.query('INSERT INTO channels (name, owner_id) VALUES ($1, $2) RETURNING *', [name, ownerId]);
                const channel = channelResult.rows[0];
                // Add owner as member
                await client.query('INSERT INTO channel_members (user_id, channel_id, role) VALUES ($1, $2, $3)', [ownerId, channel.id, 'owner']);
                logger_1.default.info('Channel created', { channelId: channel.id, name, ownerId });
                return channel;
            });
        }
        catch (error) {
            logger_1.default.error('Failed to create channel', { name, ownerId, error });
            throw error;
        }
    }
    async getChannelById(channelId) {
        try {
            const result = await db_1.db.query('SELECT * FROM channels WHERE id = $1', [channelId]);
            return result.rows[0] || null;
        }
        catch (error) {
            logger_1.default.error('Failed to get channel', { channelId, error });
            throw error;
        }
    }
    async getUserChannels(userId) {
        try {
            const result = await db_1.db.query(`SELECT c.* FROM channels c
         INNER JOIN channel_members cm ON c.id = cm.channel_id
         WHERE cm.user_id = $1
         ORDER BY c.created_at DESC`, [userId]);
            return result.rows;
        }
        catch (error) {
            logger_1.default.error('Failed to get user channels', { userId, error });
            throw error;
        }
    }
    async joinChannel(userId, channelId) {
        try {
            // Check if already a member
            const existingMember = await db_1.db.query('SELECT * FROM channel_members WHERE user_id = $1 AND channel_id = $2', [userId, channelId]);
            if (existingMember.rows.length > 0) {
                throw new Error('Already a member of this channel');
            }
            // Add as member
            await db_1.db.query('INSERT INTO channel_members (user_id, channel_id, role) VALUES ($1, $2, $3)', [userId, channelId, 'member']);
            logger_1.default.info('User joined channel', { userId, channelId });
        }
        catch (error) {
            logger_1.default.error('Failed to join channel', { userId, channelId, error });
            throw error;
        }
    }
    async leaveChannel(userId, channelId) {
        try {
            // Check if user is owner
            const member = await db_1.db.query('SELECT * FROM channel_members WHERE user_id = $1 AND channel_id = $2', [userId, channelId]);
            if (member.rows.length === 0) {
                throw new Error('Not a member of this channel');
            }
            if (member.rows[0].role === 'owner') {
                throw new Error('Channel owner cannot leave. Transfer ownership or delete the channel.');
            }
            // Remove from channel
            await db_1.db.query('DELETE FROM channel_members WHERE user_id = $1 AND channel_id = $2', [userId, channelId]);
            logger_1.default.info('User left channel', { userId, channelId });
        }
        catch (error) {
            logger_1.default.error('Failed to leave channel', { userId, channelId, error });
            throw error;
        }
    }
    async isMember(userId, channelId) {
        try {
            const result = await db_1.db.query('SELECT * FROM channel_members WHERE user_id = $1 AND channel_id = $2', [userId, channelId]);
            return result.rows.length > 0;
        }
        catch (error) {
            logger_1.default.error('Failed to check membership', { userId, channelId, error });
            return false;
        }
    }
    async getChannelMembers(channelId) {
        try {
            const result = await db_1.db.query('SELECT user_id FROM channel_members WHERE channel_id = $1', [channelId]);
            return result.rows.map(row => row.user_id);
        }
        catch (error) {
            logger_1.default.error('Failed to get channel members', { channelId, error });
            throw error;
        }
    }
}
exports.ChannelService = ChannelService;
exports.channelService = new ChannelService();
//# sourceMappingURL=channel.service.js.map