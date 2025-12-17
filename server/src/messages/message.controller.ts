import { Router, Response } from 'express';
import { param, query, body, validationResult } from 'express-validator';
import { messageService } from './message.service';
import { channelService } from '../channels/channel.service';
import { AuthRequest, authenticateToken } from '../auth/auth.middleware';
import logger from '../utils/logger';

const router = Router();

// All routes require authentication
router.use(authenticateToken);

// GET /channels/:id/messages - Get messages for a channel
router.get(
  '/:id/messages',
  [
    param('id').isInt().withMessage('Invalid channel ID'),
    query('cursor').optional().isString(),
    query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100'),
  ],
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({ errors: errors.array() });
        return;
      }

      const channelId = parseInt(req.params.id, 10);
      const cursor = req.query.cursor as string | undefined;
      const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 50;
      const userId = req.user!.userId;

      // Check if user is a member of the channel
      const isMember = await channelService.isMember(userId, channelId);
      if (!isMember) {
        res.status(403).json({ error: 'Not a member of this channel' });
        return;
      }

      const result = await messageService.getMessages(channelId, cursor, limit);

      res.status(200).json(result);
    } catch (error) {
      logger.error('Get messages error', error);
      res.status(500).json({ error: 'Failed to get messages' });
    }
  }
);

// POST /channels/:id/messages - Send a message to a channel
router.post(
  '/:id/messages',
  [
    param('id').isInt().withMessage('Invalid channel ID'),
    body('content').trim().notEmpty().withMessage('Content is required'),
  ],
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({ errors: errors.array() });
        return;
      }

      const channelId = parseInt(req.params.id, 10);
      const { content } = req.body;
      const userId = req.user!.userId;

      // Check if user is a member of the channel
      const isMember = await channelService.isMember(userId, channelId);
      if (!isMember) {
        res.status(403).json({ error: 'Not a member of this channel' });
        return;
      }

      const message = await messageService.createMessage(channelId, userId, content);

      res.status(201).json({ message });
    } catch (error) {
      logger.error('Send message error', error);
      const errorMessage = error instanceof Error ? error.message : 'Failed to send message';
      res.status(400).json({ error: errorMessage });
    }
  }
);

// PUT /messages/:id - Edit a message
router.put(
  '/messages/:id',
  [
    param('id').isInt().withMessage('Invalid message ID'),
    body('content').trim().notEmpty().withMessage('Content is required'),
  ],
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({ errors: errors.array() });
        return;
      }

      const messageId = parseInt(req.params.id, 10);
      const { content } = req.body;
      const userId = req.user!.userId;

      const message = await messageService.editMessage(messageId, userId, content);

      res.status(200).json({ message });
    } catch (error) {
      logger.error('Edit message error', error);
      const errorMessage = error instanceof Error ? error.message : 'Failed to edit message';
      res.status(400).json({ error: errorMessage });
    }
  }
);

// DELETE /messages/:id - Delete a message (soft delete)
router.delete(
  '/messages/:id',
  [param('id').isInt().withMessage('Invalid message ID')],
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({ errors: errors.array() });
        return;
      }

      const messageId = parseInt(req.params.id, 10);
      const userId = req.user!.userId;

      const message = await messageService.deleteMessage(messageId, userId);

      res.status(200).json({ message, deleted: true });
    } catch (error) {
      logger.error('Delete message error', error);
      const errorMessage = error instanceof Error ? error.message : 'Failed to delete message';
      res.status(400).json({ error: errorMessage });
    }
  }
);

export default router;
