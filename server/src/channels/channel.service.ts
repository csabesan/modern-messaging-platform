import { db } from '../db';
import logger from '../utils/logger';

export interface Channel {
  id: number;
  name: string;
  owner_id: number;
  created_at: Date;
}

export interface ChannelMember {
  user_id: number;
  channel_id: number;
  role: 'owner' | 'member';
  joined_at: Date;
}

export class ChannelService {
  async createChannel(name: string, ownerId: number): Promise<Channel> {
    try {
      return await db.transaction(async (client) => {
        // Create channel
        const channelResult = await client.query<Channel>(
          'INSERT INTO channels (name, owner_id) VALUES ($1, $2) RETURNING *',
          [name, ownerId]
        );

        const channel = channelResult.rows[0];

        // Add owner as member
        await client.query(
          'INSERT INTO channel_members (user_id, channel_id, role) VALUES ($1, $2, $3)',
          [ownerId, channel.id, 'owner']
        );

        logger.info('Channel created', { channelId: channel.id, name, ownerId });
        return channel;
      });
    } catch (error) {
      logger.error('Failed to create channel', { name, ownerId, error });
      throw error;
    }
  }

  async getChannelById(channelId: number): Promise<Channel | null> {
    try {
      const result = await db.query<Channel>(
        'SELECT * FROM channels WHERE id = $1',
        [channelId]
      );
      return result.rows[0] || null;
    } catch (error) {
      logger.error('Failed to get channel', { channelId, error });
      throw error;
    }
  }

  async getUserChannels(userId: number): Promise<Channel[]> {
    try {
      const result = await db.query<Channel>(
        `SELECT c.* FROM channels c
         INNER JOIN channel_members cm ON c.id = cm.channel_id
         WHERE cm.user_id = $1
         ORDER BY c.created_at DESC`,
        [userId]
      );
      return result.rows;
    } catch (error) {
      logger.error('Failed to get user channels', { userId, error });
      throw error;
    }
  }

  async getAllChannels(): Promise<Channel[]> {
    try {
      const result = await db.query<Channel>(
        'SELECT * FROM channels ORDER BY created_at DESC'
      );
      return result.rows;
    } catch (error) {
      logger.error('Failed to get all channels', { error });
      throw error;
    }
  }

  async joinChannel(userId: number, channelId: number): Promise<void> {
    try {
      // Check if already a member
      const existingMember = await db.query<ChannelMember>(
        'SELECT * FROM channel_members WHERE user_id = $1 AND channel_id = $2',
        [userId, channelId]
      );

      if (existingMember.rows.length > 0) {
        throw new Error('Already a member of this channel');
      }

      // Add as member
      await db.query(
        'INSERT INTO channel_members (user_id, channel_id, role) VALUES ($1, $2, $3)',
        [userId, channelId, 'member']
      );

      logger.info('User joined channel', { userId, channelId });
    } catch (error) {
      logger.error('Failed to join channel', { userId, channelId, error });
      throw error;
    }
  }

  async leaveChannel(userId: number, channelId: number): Promise<void> {
    try {
      // Check if user is owner
      const member = await db.query<ChannelMember>(
        'SELECT * FROM channel_members WHERE user_id = $1 AND channel_id = $2',
        [userId, channelId]
      );

      if (member.rows.length === 0) {
        throw new Error('Not a member of this channel');
      }

      if (member.rows[0].role === 'owner') {
        throw new Error('Channel owner cannot leave. Transfer ownership or delete the channel.');
      }

      // Remove from channel
      await db.query(
        'DELETE FROM channel_members WHERE user_id = $1 AND channel_id = $2',
        [userId, channelId]
      );

      logger.info('User left channel', { userId, channelId });
    } catch (error) {
      logger.error('Failed to leave channel', { userId, channelId, error });
      throw error;
    }
  }

  async isMember(userId: number, channelId: number): Promise<boolean> {
    try {
      const result = await db.query<ChannelMember>(
        'SELECT * FROM channel_members WHERE user_id = $1 AND channel_id = $2',
        [userId, channelId]
      );
      return result.rows.length > 0;
    } catch (error) {
      logger.error('Failed to check membership', { userId, channelId, error });
      return false;
    }
  }

  async getChannelMembers(channelId: number): Promise<number[]> {
    try {
      const result = await db.query<{ user_id: number }>(
        'SELECT user_id FROM channel_members WHERE channel_id = $1',
        [channelId]
      );
      return result.rows.map(row => row.user_id);
    } catch (error) {
      logger.error('Failed to get channel members', { channelId, error });
      throw error;
    }
  }
}

export const channelService = new ChannelService();
