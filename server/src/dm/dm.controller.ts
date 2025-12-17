import { Router, Response } from 'express';
import { param, query, body, validationResult } from 'express-validator';
import { dmService } from './dm.service';
import { AuthRequest, authenticateToken } from '../auth/auth.middleware';
import { getSocketServer } from '../websocket';
import logger from '../utils/logger';

const router = Router();

// All routes require authentication
router.use(authenticateToken);

// GET /dm/conversations - Get list of conversations
router.get('/conversations', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!.userId;
    const conversations = await dmService.getConversationList(userId);
    res.status(200).json({ conversations });
  } catch (error) {
    logger.error('Get conversations error', error);
    res.status(500).json({ error: 'Failed to get conversations' });
  }
});

// GET /dm/unread - Get unread message count
router.get('/unread', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!.userId;
    const count = await dmService.getUnreadCount(userId);
    res.status(200).json({ unreadCount: count });
  } catch (error) {
    logger.error('Get unread count error', error);
    res.status(500).json({ error: 'Failed to get unread count' });
  }
});

// GET /dm/:userId - Get conversation with a specific user
router.get(
  '/:userId',
  [
    param('userId').isInt().withMessage('Invalid user ID'),
    query('cursor').optional().isString(),
    query('limit').optional().isInt({ min: 1, max: 100 }),
  ],
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({ errors: errors.array() });
        return;
      }

      const currentUserId = req.user!.userId;
      const otherUserId = parseInt(req.params.userId, 10);
      const cursor = req.query.cursor as string | undefined;
      const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 50;

      const result = await dmService.getConversation(currentUserId, otherUserId, cursor, limit);
      res.status(200).json(result);
    } catch (error) {
      logger.error('Get conversation error', error);
      res.status(500).json({ error: 'Failed to get conversation' });
    }
  }
);

// POST /dm/:userId - Send a DM to a user
router.post(
  '/:userId',
  [
    param('userId').isInt().withMessage('Invalid user ID'),
    body('content').trim().notEmpty().withMessage('Content is required'),
  ],
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({ errors: errors.array() });
        return;
      }

      const senderId = req.user!.userId;
      const recipientId = parseInt(req.params.userId, 10);
      const { content } = req.body;

      const message = await dmService.sendMessage(senderId, recipientId, content);
      
      // Emit WebSocket event to recipient
      const io = getSocketServer();
      if (io) {
        io.to(`user:${recipientId}`).emit('new_dm', message);
        // Also notify sender for multiple device support
        io.to(`user:${senderId}`).emit('dm_sent', message);
      }
      
      res.status(201).json({ message });
    } catch (error) {
      logger.error('Send DM error', error);
      const errorMessage = error instanceof Error ? error.message : 'Failed to send message';
      res.status(400).json({ error: errorMessage });
    }
  }
);

// PUT /dm/message/:id - Edit a DM
router.put(
  '/message/:id',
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
      const userId = req.user!.userId;
      const { content } = req.body;

      const message = await dmService.editMessage(messageId, userId, content);
      res.status(200).json({ message });
    } catch (error) {
      logger.error('Edit DM error', error);
      const errorMessage = error instanceof Error ? error.message : 'Failed to edit message';
      res.status(400).json({ error: errorMessage });
    }
  }
);

// DELETE /dm/message/:id - Delete a DM
router.delete(
  '/message/:id',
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

      const message = await dmService.deleteMessage(messageId, userId);
      res.status(200).json({ message, deleted: true });
    } catch (error) {
      logger.error('Delete DM error', error);
      const errorMessage = error instanceof Error ? error.message : 'Failed to delete message';
      res.status(400).json({ error: errorMessage });
    }
  }
);

export default router;
