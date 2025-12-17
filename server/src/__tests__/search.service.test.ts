import { SearchService } from '../search/search.service';

// Mock dependencies
jest.mock('../db', () => ({
  db: {
    query: jest.fn(),
  },
}));

import { db } from '../db';

describe('SearchService', () => {
  let searchService: SearchService;

  beforeEach(() => {
    searchService = new SearchService();
    jest.clearAllMocks();
  });

  describe('searchMessages', () => {
    it('should search messages with full-text search', async () => {
      const mockMessages = [
        {
          id: 1,
          channel_id: 1,
          user_id: 1,
          content: 'Hello world',
          created_at: new Date(),
          channel_name: 'general',
          user_email: 'user@test.com',
        },
      ];

      (db.query as jest.Mock).mockResolvedValueOnce({ rows: mockMessages });

      const result = await searchService.searchMessages(1, 'hello');

      expect(result).toEqual(mockMessages);
      expect(db.query).toHaveBeenCalledWith(
        expect.stringContaining('ts_rank'),
        expect.arrayContaining([1, 'hello'])
      );
    });

    it('should search messages across all channels user has access to', async () => {
      const mockMessages = [
        { id: 1, content: 'Match 1', channel_name: 'channel1' },
        { id: 2, content: 'Match 2', channel_name: 'channel2' },
      ];

      (db.query as jest.Mock).mockResolvedValueOnce({ rows: mockMessages });

      const result = await searchService.searchMessages(1, 'match');

      expect(result).toHaveLength(2);
    });

    it('should return empty array for no matches', async () => {
      (db.query as jest.Mock).mockResolvedValueOnce({ rows: [] });

      const result = await searchService.searchMessages(1, 'nonexistent');

      expect(result).toEqual([]);
    });
  });

  describe('searchDMs', () => {
    it('should search direct messages', async () => {
      const mockDMs = [
        {
          id: 1,
          sender_id: 1,
          recipient_id: 2,
          content: 'Private message',
          created_at: new Date(),
          user_email: 'sender@test.com',
        },
      ];

      (db.query as jest.Mock).mockResolvedValueOnce({ rows: mockDMs });

      const result = await searchService.searchDMs(1, 'private');

      expect(result).toEqual(mockDMs);
      expect(db.query).toHaveBeenCalledWith(
        expect.stringContaining('direct_messages'),
        expect.arrayContaining([1])
      );
    });

    it('should only return DMs where user is sender or recipient', async () => {
      (db.query as jest.Mock).mockResolvedValueOnce({ rows: [] });

      await searchService.searchDMs(1, 'secret');

      expect(db.query).toHaveBeenCalledWith(
        expect.stringMatching(/sender_id.*recipient_id/s),
        expect.arrayContaining([1])
      );
    });
  });

  describe('searchChannels', () => {
    it('should search channels by name', async () => {
      const mockChannels = [
        { id: 1, name: 'general', owner_id: 1, created_at: new Date() },
        { id: 2, name: 'general-chat', owner_id: 2, created_at: new Date() },
      ];

      (db.query as jest.Mock).mockResolvedValueOnce({ rows: mockChannels });

      const result = await searchService.searchChannels('general');

      expect(result).toHaveLength(2);
      expect(db.query).toHaveBeenCalledWith(
        expect.stringContaining('channels'),
        expect.arrayContaining(['general'])
      );
    });

    it('should return empty array for no matching channels', async () => {
      (db.query as jest.Mock).mockResolvedValueOnce({ rows: [] });

      const result = await searchService.searchChannels('nonexistent');

      expect(result).toEqual([]);
    });
  });

  describe('searchUsers', () => {
    it('should search users by email', async () => {
      const mockUsers = [
        { id: 1, email: 'john@test.com' },
        { id: 2, email: 'johnny@test.com' },
      ];

      (db.query as jest.Mock).mockResolvedValueOnce({ rows: mockUsers });

      const result = await searchService.searchUsers('john');

      expect(result).toHaveLength(2);
      expect(db.query).toHaveBeenCalledWith(
        expect.stringContaining('users'),
        expect.arrayContaining(['john'])
      );
    });

    it('should not return password hash in results', async () => {
      const mockUsers = [
        { id: 1, email: 'user@test.com' },
      ];

      (db.query as jest.Mock).mockResolvedValueOnce({ rows: mockUsers });

      const result = await searchService.searchUsers('user');

      expect(result[0]).not.toHaveProperty('password_hash');
    });
  });

  describe('searchAll', () => {
    it('should search across all entities', async () => {
      const mockMessages = [{ id: 1, content: 'test message' }];
      const mockDMs = [{ id: 1, content: 'test dm' }];
      const mockChannels = [{ id: 1, name: 'test-channel' }];
      const mockUsers = [{ id: 1, email: 'test@test.com' }];

      (db.query as jest.Mock)
        .mockResolvedValueOnce({ rows: mockMessages })
        .mockResolvedValueOnce({ rows: mockDMs })
        .mockResolvedValueOnce({ rows: mockChannels })
        .mockResolvedValueOnce({ rows: mockUsers });

      const result = await searchService.searchAll(1, 'test');

      expect(result.messages).toHaveLength(1);
      expect(result.dms).toHaveLength(1);
      expect(result.channels).toHaveLength(1);
      expect(result.users).toHaveLength(1);
    });

    it('should return empty arrays when no matches', async () => {
      (db.query as jest.Mock)
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] });

      const result = await searchService.searchAll(1, 'nonexistent');

      expect(result.messages).toEqual([]);
      expect(result.dms).toEqual([]);
      expect(result.channels).toEqual([]);
      expect(result.users).toEqual([]);
    });
  });

  describe('input sanitization', () => {
    it('should handle special characters in search query', async () => {
      (db.query as jest.Mock).mockResolvedValueOnce({ rows: [] });

      await searchService.searchMessages(1, "test'; DROP TABLE messages;--");

      // Query should be parameterized, not directly interpolated
      expect(db.query).toHaveBeenCalledWith(
        expect.any(String),
        expect.arrayContaining(["test'; DROP TABLE messages;--"])
      );
    });

    it('should handle empty search query', async () => {
      (db.query as jest.Mock).mockResolvedValueOnce({ rows: [] });

      const result = await searchService.searchMessages(1, '');

      expect(result).toEqual([]);
    });

    it('should handle very long search queries', async () => {
      const longQuery = 'a'.repeat(1000);
      (db.query as jest.Mock).mockResolvedValueOnce({ rows: [] });

      await searchService.searchMessages(1, longQuery);

      expect(db.query).toHaveBeenCalled();
    });
  });
});
