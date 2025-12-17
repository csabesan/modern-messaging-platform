import { ReactionService, ALLOWED_EMOJIS } from '../reactions/reaction.service';

// Mock dependencies
jest.mock('../db', () => ({
  db: {
    query: jest.fn(),
  },
}));

import { db } from '../db';

describe('ReactionService', () => {
  let reactionService: ReactionService;

  beforeEach(() => {
    reactionService = new ReactionService();
    jest.clearAllMocks();
  });

  describe('ALLOWED_EMOJIS', () => {
    it('should contain the expected emojis', () => {
      expect(ALLOWED_EMOJIS).toContain('👍');
      expect(ALLOWED_EMOJIS).toContain('❤️');
      expect(ALLOWED_EMOJIS).toContain('😂');
      expect(ALLOWED_EMOJIS).toContain('😮');
      expect(ALLOWED_EMOJIS).toContain('😢');
      expect(ALLOWED_EMOJIS).toContain('🎉');
      expect(ALLOWED_EMOJIS.length).toBe(6);
    });
  });

  describe('addReaction', () => {
    it('should add a reaction successfully', async () => {
      const mockReaction = {
        id: 1,
        message_id: 1,
        user_id: 1,
        emoji: '👍',
        created_at: new Date(),
      };

      (db.query as jest.Mock).mockResolvedValueOnce({ rows: [mockReaction] });

      const result = await reactionService.addReaction(1, 1, '👍');

      expect(result).toEqual(mockReaction);
      expect(db.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO message_reactions'),
        [1, 1, '👍']
      );
    });

    it('should throw error for invalid emoji', async () => {
      await expect(reactionService.addReaction(1, 1, '🤡'))
        .rejects.toThrow('Invalid emoji');
    });

    it('should handle duplicate reaction gracefully', async () => {
      const mockReaction = {
        id: 1,
        message_id: 1,
        user_id: 1,
        emoji: '👍',
        created_at: new Date(),
      };

      // Mock: ON CONFLICT DO NOTHING returns existing reaction via SELECT
      (db.query as jest.Mock)
        .mockResolvedValueOnce({ rows: [mockReaction] }); // INSERT with ON CONFLICT

      const result = await reactionService.addReaction(1, 1, '👍');

      expect(result).toEqual(mockReaction);
    });
  });

  describe('removeReaction', () => {
    it('should remove a reaction successfully', async () => {
      (db.query as jest.Mock).mockResolvedValueOnce({ rowCount: 1 });

      await expect(reactionService.removeReaction(1, 1, '👍'))
        .resolves.not.toThrow();
      
      expect(db.query).toHaveBeenCalledWith(
        expect.stringContaining('DELETE FROM message_reactions'),
        [1, 1, '👍']
      );
    });

    it('should throw error for invalid emoji', async () => {
      await expect(reactionService.removeReaction(1, 1, '🤡'))
        .rejects.toThrow('Invalid emoji');
    });
  });

  describe('getReactions', () => {
    it('should get all reactions for a message', async () => {
      const mockReactions = [
        { emoji: '👍', user_id: 1, user_email: 'user1@test.com' },
        { emoji: '👍', user_id: 2, user_email: 'user2@test.com' },
        { emoji: '❤️', user_id: 3, user_email: 'user3@test.com' },
      ];

      (db.query as jest.Mock).mockResolvedValueOnce({ rows: mockReactions });

      const result = await reactionService.getReactions(1, 1);

      expect(result).toBeDefined();
      expect(db.query).toHaveBeenCalledWith(
        expect.stringContaining('SELECT'),
        [1]
      );
    });

    it('should return empty array when no reactions', async () => {
      (db.query as jest.Mock).mockResolvedValueOnce({ rows: [] });

      const result = await reactionService.getReactions(999, 1);

      expect(result).toEqual([]);
    });
  });

  describe('getReactionsBatch', () => {
    it('should get reactions for multiple messages', async () => {
      const mockReactions = [
        { message_id: 1, emoji: '👍', user_id: 1, user_email: 'user1@test.com' },
        { message_id: 2, emoji: '❤️', user_id: 1, user_email: 'user1@test.com' },
      ];

      (db.query as jest.Mock).mockResolvedValueOnce({ rows: mockReactions });

      const result = await reactionService.getReactionsBatch([1, 2], 1);

      expect(result).toBeDefined();
      expect(result.get(1)).toBeDefined();
      expect(result.get(2)).toBeDefined();
    });

    it('should return empty map for empty message IDs array', async () => {
      const result = await reactionService.getReactionsBatch([], 1);

      expect(result.size).toBe(0);
      expect(db.query).not.toHaveBeenCalled();
    });
  });

  describe('DM Reactions', () => {
    describe('addDMReaction', () => {
      it('should add a DM reaction successfully', async () => {
        const mockReaction = {
          id: 1,
          dm_id: 1,
          user_id: 1,
          emoji: '👍',
          created_at: new Date(),
        };

        (db.query as jest.Mock).mockResolvedValueOnce({ rows: [mockReaction] });

        const result = await reactionService.addDMReaction(1, 1, '👍');

        expect(result).toEqual(mockReaction);
        expect(db.query).toHaveBeenCalledWith(
          expect.stringContaining('INSERT INTO dm_reactions'),
          [1, 1, '👍']
        );
      });

      it('should throw error for invalid emoji in DM reaction', async () => {
        await expect(reactionService.addDMReaction(1, 1, '🤡'))
          .rejects.toThrow('Invalid emoji');
      });
    });

    describe('removeDMReaction', () => {
      it('should remove a DM reaction successfully', async () => {
        (db.query as jest.Mock).mockResolvedValueOnce({ rowCount: 1 });

        await expect(reactionService.removeDMReaction(1, 1, '👍'))
          .resolves.not.toThrow();

        expect(db.query).toHaveBeenCalledWith(
          expect.stringContaining('DELETE FROM dm_reactions'),
          [1, 1, '👍']
        );
      });
    });
  });

  describe('validation', () => {
    it('should validate all allowed emojis', async () => {
      for (const emoji of ALLOWED_EMOJIS) {
        const mockReaction = {
          id: 1,
          message_id: 1,
          user_id: 1,
          emoji: emoji,
          created_at: new Date(),
        };
        (db.query as jest.Mock).mockResolvedValueOnce({ rows: [mockReaction] });

        await expect(reactionService.addReaction(1, 1, emoji))
          .resolves.toBeDefined();
      }
    });

    it('should reject invalid emojis', async () => {
      const invalidEmojis = ['🤡', '💩', 'text', '', '123', '👍👍'];

      for (const emoji of invalidEmojis) {
        await expect(reactionService.addReaction(1, 1, emoji))
          .rejects.toThrow('Invalid emoji');
      }
    });
  });
});
