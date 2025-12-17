import { Router, Response } from 'express';
import { body, param, validationResult } from 'express-validator';
import { channelService } from './channel.service';
import { AuthRequest, authenticateToken } from '../auth/auth.middleware';
import logger from '../utils/logger';

const router = Router();

// All routes require authentication
router.use(authenticateToken);

// POST /channels - Create a new channel
router.post(
  '/',
  [body('name').trim().notEmpty().withMessage('Channel name is required')],
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({ errors: errors.array() });
        return;
      }

      const { name } = req.body;
      const userId = req.user!.userId;

      const channel = await channelService.createChannel(name, userId);

      res.status(201).json({ channel });
    } catch (error) {
      logger.error('Create channel error', error);
      res.status(500).json({ error: 'Failed to create channel' });
    }
  }
);

// GET /channels - Get user's channels
router.get('/', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!.userId;
    const channels = await channelService.getUserChannels(userId);

    res.status(200).json({ channels });
  } catch (error) {
    logger.error('Get channels error', error);
    res.status(500).json({ error: 'Failed to get channels' });
  }
});

// GET /channels/all - Get all available channels
router.get('/all', async (_req: AuthRequest, res: Response): Promise<void> => {
  try {
    const channels = await channelService.getAllChannels();
    res.status(200).json({ channels });
  } catch (error) {
    logger.error('Get all channels error', error);
    res.status(500).json({ error: 'Failed to get channels' });
  }
});

// POST /channels/:id/join - Join a channel
router.post(
  '/:id/join',
  [param('id').isInt().withMessage('Invalid channel ID')],
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({ errors: errors.array() });
        return;
      }

      const channelId = parseInt(req.params.id, 10);
      const userId = req.user!.userId;

      // Check if channel exists
      const channel = await channelService.getChannelById(channelId);
      if (!channel) {
        res.status(404).json({ error: 'Channel not found' });
        return;
      }

      await channelService.joinChannel(userId, channelId);

      res.status(200).json({ message: 'Joined channel successfully' });
    } catch (error) {
      logger.error('Join channel error', error);
      const errorMessage = error instanceof Error ? error.message : 'Failed to join channel';
      res.status(400).json({ error: errorMessage });
    }
  }
);

// POST /channels/:id/leave - Leave a channel
router.post(
  '/:id/leave',
  [param('id').isInt().withMessage('Invalid channel ID')],
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({ errors: errors.array() });
        return;
      }

      const channelId = parseInt(req.params.id, 10);
      const userId = req.user!.userId;

      await channelService.leaveChannel(userId, channelId);

      res.status(200).json({ message: 'Left channel successfully' });
    } catch (error) {
      logger.error('Leave channel error', error);
      const errorMessage = error instanceof Error ? error.message : 'Failed to leave channel';
      res.status(400).json({ error: errorMessage });
    }
  }
);

export default router;
