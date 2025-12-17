import { ChannelService } from '../channels/channel.service';

// Mock dependencies
jest.mock('../db', () => ({
  db: {
    query: jest.fn(),
    transaction: jest.fn(),
  },
}));

import { db } from '../db';

describe('ChannelService', () => {
  let channelService: ChannelService;

  beforeEach(() => {
    channelService = new ChannelService();
    jest.clearAllMocks();
  });

  describe('createChannel', () => {
    it('should create a channel and add owner as member', async () => {
      const mockChannel = {
        id: 1,
        name: 'test-channel',
        owner_id: 1,
        created_at: new Date(),
      };

      const mockClient = {
        query: jest.fn()
          .mockResolvedValueOnce({ rows: [mockChannel] }) // Create channel
          .mockResolvedValueOnce({ rows: [] }), // Add owner as member
      };

      (db.transaction as jest.Mock).mockImplementation(async (callback) => {
        return callback(mockClient);
      });

      const result = await channelService.createChannel('test-channel', 1);

      expect(result).toEqual(mockChannel);
      expect(mockClient.query).toHaveBeenCalledTimes(2);
      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO channels'),
        ['test-channel', 1]
      );
      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO channel_members'),
        [1, 1, 'owner']
      );
    });

    it('should throw error if channel creation fails', async () => {
      (db.transaction as jest.Mock).mockRejectedValue(new Error('Database error'));

      await expect(channelService.createChannel('test-channel', 1))
        .rejects.toThrow('Database error');
    });
  });

  describe('getChannelById', () => {
    it('should return channel when found', async () => {
      const mockChannel = {
        id: 1,
        name: 'test-channel',
        owner_id: 1,
        created_at: new Date(),
      };

      (db.query as jest.Mock).mockResolvedValueOnce({ rows: [mockChannel] });

      const result = await channelService.getChannelById(1);

      expect(result).toEqual(mockChannel);
      expect(db.query).toHaveBeenCalledWith(
        expect.stringContaining('SELECT'),
        [1]
      );
    });

    it('should return null when channel not found', async () => {
      (db.query as jest.Mock).mockResolvedValueOnce({ rows: [] });

      const result = await channelService.getChannelById(999);

      expect(result).toBeNull();
    });
  });

  describe('getUserChannels', () => {
    it('should return all channels user is a member of', async () => {
      const mockChannels = [
        { id: 1, name: 'channel-1', owner_id: 1, created_at: new Date() },
        { id: 2, name: 'channel-2', owner_id: 2, created_at: new Date() },
      ];

      (db.query as jest.Mock).mockResolvedValueOnce({ rows: mockChannels });

      const result = await channelService.getUserChannels(1);

      expect(result).toHaveLength(2);
      expect(db.query).toHaveBeenCalledWith(
        expect.stringContaining('channel_members'),
        [1]
      );
    });

    it('should return empty array when user has no channels', async () => {
      (db.query as jest.Mock).mockResolvedValueOnce({ rows: [] });

      const result = await channelService.getUserChannels(1);

      expect(result).toEqual([]);
    });
  });

  describe('getAllChannels', () => {
    it('should return all channels', async () => {
      const mockChannels = [
        { id: 1, name: 'channel-1' },
        { id: 2, name: 'channel-2' },
        { id: 3, name: 'channel-3' },
      ];

      (db.query as jest.Mock).mockResolvedValueOnce({ rows: mockChannels });

      const result = await channelService.getAllChannels();

      expect(result).toHaveLength(3);
    });
  });

  describe('joinChannel', () => {
    it('should add user as member', async () => {
      (db.query as jest.Mock).mockResolvedValueOnce({ rows: [] });

      await channelService.joinChannel(1, 1);

      expect(db.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO channel_members'),
        [1, 1, 'member']
      );
    });

    it('should handle already joined user gracefully', async () => {
      const duplicateError = new Error('duplicate key value');
      (duplicateError as any).code = '23505';
      (db.query as jest.Mock).mockRejectedValueOnce(duplicateError);

      // Should not throw
      await expect(channelService.joinChannel(1, 1)).resolves.not.toThrow();
    });
  });

  describe('leaveChannel', () => {
    it('should remove user from channel', async () => {
      (db.query as jest.Mock).mockResolvedValueOnce({ rows: [] });

      await channelService.leaveChannel(1, 1);

      expect(db.query).toHaveBeenCalledWith(
        expect.stringContaining('DELETE FROM channel_members'),
        [1, 1]
      );
    });
  });

  describe('isMember', () => {
    it('should return true when user is member', async () => {
      (db.query as jest.Mock).mockResolvedValueOnce({
        rows: [{ user_id: 1, channel_id: 1, role: 'member' }],
      });

      const result = await channelService.isMember(1, 1);

      expect(result).toBe(true);
    });

    it('should return false when user is not member', async () => {
      (db.query as jest.Mock).mockResolvedValueOnce({ rows: [] });

      const result = await channelService.isMember(1, 1);

      expect(result).toBe(false);
    });
  });

  describe('getChannelMembers', () => {
    it('should return all member IDs of a channel', async () => {
      const mockMembers = [
        { user_id: 1 },
        { user_id: 2 },
      ];

      (db.query as jest.Mock).mockResolvedValueOnce({ rows: mockMembers });

      const result = await channelService.getChannelMembers(1);

      expect(result).toHaveLength(2);
      expect(result).toEqual([1, 2]);
    });

    it('should return empty array for channel with no members', async () => {
      (db.query as jest.Mock).mockResolvedValueOnce({ rows: [] });

      const result = await channelService.getChannelMembers(999);

      expect(result).toEqual([]);
    });
  });
});
