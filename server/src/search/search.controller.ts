import { Router, Response } from 'express';
import { query, validationResult } from 'express-validator';
import { searchService } from './search.service';
import { AuthRequest, authenticateToken } from '../auth/auth.middleware';
import logger from '../utils/logger';

const router = Router();

// All routes require authentication
router.use(authenticateToken);

// GET /search - Global search
router.get(
  '/',
  [
    query('q').trim().notEmpty().withMessage('Search query is required'),
    query('limit').optional().isInt({ min: 1, max: 50 }),
  ],
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({ errors: errors.array() });
        return;
      }

      const userId = req.user!.userId;
      const searchQuery = req.query.q as string;
      const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 10;

      const results = await searchService.searchAll(userId, searchQuery, limit);
      res.status(200).json(results);
    } catch (error) {
      logger.error('Global search error', error);
      res.status(500).json({ error: 'Search failed' });
    }
  }
);

// GET /search/messages - Search messages only
router.get(
  '/messages',
  [
    query('q').trim().notEmpty().withMessage('Search query is required'),
    query('limit').optional().isInt({ min: 1, max: 50 }),
  ],
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({ errors: errors.array() });
        return;
      }

      const userId = req.user!.userId;
      const searchQuery = req.query.q as string;
      const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 20;

      const messages = await searchService.searchMessages(userId, searchQuery, limit);
      res.status(200).json({ messages });
    } catch (error) {
      logger.error('Search messages error', error);
      res.status(500).json({ error: 'Search failed' });
    }
  }
);

// GET /search/dms - Search DMs only
router.get(
  '/dms',
  [
    query('q').trim().notEmpty().withMessage('Search query is required'),
    query('limit').optional().isInt({ min: 1, max: 50 }),
  ],
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({ errors: errors.array() });
        return;
      }

      const userId = req.user!.userId;
      const searchQuery = req.query.q as string;
      const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 20;

      const dms = await searchService.searchDMs(userId, searchQuery, limit);
      res.status(200).json({ dms });
    } catch (error) {
      logger.error('Search DMs error', error);
      res.status(500).json({ error: 'Search failed' });
    }
  }
);

// GET /search/channels - Search channels only
router.get(
  '/channels',
  [
    query('q').trim().notEmpty().withMessage('Search query is required'),
    query('limit').optional().isInt({ min: 1, max: 50 }),
  ],
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({ errors: errors.array() });
        return;
      }

      const searchQuery = req.query.q as string;
      const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 10;

      const channels = await searchService.searchChannels(searchQuery, limit);
      res.status(200).json({ channels });
    } catch (error) {
      logger.error('Search channels error', error);
      res.status(500).json({ error: 'Search failed' });
    }
  }
);

// GET /search/users - Search users only
router.get(
  '/users',
  [
    query('q').trim().notEmpty().withMessage('Search query is required'),
    query('limit').optional().isInt({ min: 1, max: 50 }),
  ],
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({ errors: errors.array() });
        return;
      }

      const userId = req.user!.userId;
      const searchQuery = req.query.q as string;
      const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 10;

      const users = await searchService.searchUsers(searchQuery, userId, limit);
      res.status(200).json({ users });
    } catch (error) {
      logger.error('Search users error', error);
      res.status(500).json({ error: 'Search failed' });
    }
  }
);

export default router;
