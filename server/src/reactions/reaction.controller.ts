import { Router, Response } from 'express';
import { param, body, validationResult } from 'express-validator';
import { reactionService, ALLOWED_EMOJIS } from './reaction.service';
import { AuthRequest, authenticateToken } from '../auth/auth.middleware';
import { dmService } from '../dm/dm.service';
import { getSocketServer } from '../websocket';
import logger from '../utils/logger';

const router = Router();

// All routes require authentication
router.use(authenticateToken);

// POST /reactions/messages/:messageId - Add reaction to message
router.post(
  '/messages/:messageId',
  [
    param('messageId').isInt().withMessage('Invalid message ID'),
    body('emoji').isIn(ALLOWED_EMOJIS).withMessage(`Invalid emoji. Allowed: ${ALLOWED_EMOJIS.join(', ')}`),
  ],
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({ errors: errors.array() });
        return;
      }

      const messageId = parseInt(req.params.messageId, 10);
      const userId = req.user!.userId;
      const { emoji } = req.body;

      const reaction = await reactionService.addReaction(messageId, userId, emoji);
      res.status(201).json({ reaction });
    } catch (error) {
      logger.error('Add reaction error', error);
      res.status(500).json({ error: 'Failed to add reaction' });
    }
  }
);

// DELETE /reactions/messages/:messageId - Remove reaction from message
router.delete(
  '/messages/:messageId',
  [
    param('messageId').isInt().withMessage('Invalid message ID'),
    body('emoji').isIn(ALLOWED_EMOJIS).withMessage(`Invalid emoji. Allowed: ${ALLOWED_EMOJIS.join(', ')}`),
  ],
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({ errors: errors.array() });
        return;
      }

      const messageId = parseInt(req.params.messageId, 10);
      const userId = req.user!.userId;
      const { emoji } = req.body;

      await reactionService.removeReaction(messageId, userId, emoji);
      res.status(200).json({ success: true });
    } catch (error) {
      logger.error('Remove reaction error', error);
      res.status(500).json({ error: 'Failed to remove reaction' });
    }
  }
);

// GET /reactions/messages/batch - Get reactions for multiple messages (must be before :messageId route)
router.get(
  '/messages/batch',
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const messageIdsParam = req.query.messageIds as string;
      if (!messageIdsParam) {
        res.status(400).json({ error: 'messageIds query parameter is required' });
        return;
      }

      const messageIds = messageIdsParam.split(',').map(id => parseInt(id, 10)).filter(id => !isNaN(id));
      if (messageIds.length === 0) {
        res.status(200).json({});
        return;
      }

      const userId = req.user!.userId;
      const reactionsMap = await reactionService.getReactionsBatch(messageIds, userId);
      
      // Convert Map to plain object for JSON response
      const result: Record<number, any[]> = {};
      reactionsMap.forEach((reactions, messageId) => {
        result[messageId] = reactions;
      });
      
      res.status(200).json(result);
    } catch (error) {
      logger.error('Get reactions batch error', error);
      res.status(500).json({ error: 'Failed to get reactions batch' });
    }
  }
);

// GET /reactions/dms/batch - Get reactions for multiple DMs
router.get(
  '/dms/batch',
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const messageIdsParam = req.query.messageIds as string;
      if (!messageIdsParam) {
        res.status(400).json({ error: 'messageIds query parameter is required' });
        return;
      }

      const messageIds = messageIdsParam.split(',').map(id => parseInt(id, 10)).filter(id => !isNaN(id));
      if (messageIds.length === 0) {
        res.status(200).json({});
        return;
      }

      const userId = req.user!.userId;
      const reactionsMap = await reactionService.getDMReactionsBatch(messageIds, userId);
      
      // Convert Map to plain object for JSON response
      const result: Record<number, any[]> = {};
      reactionsMap.forEach((reactions, messageId) => {
        result[messageId] = reactions;
      });
      
      res.status(200).json(result);
    } catch (error) {
      logger.error('Get DM reactions batch error', error);
      res.status(500).json({ error: 'Failed to get DM reactions batch' });
    }
  }
);

// GET /reactions/messages/:messageId - Get reactions for a message
router.get(
  '/messages/:messageId',
  [param('messageId').isInt().withMessage('Invalid message ID')],
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({ errors: errors.array() });
        return;
      }

      const messageId = parseInt(req.params.messageId, 10);
      const userId = req.user!.userId;

      const reactions = await reactionService.getReactions(messageId, userId);
      res.status(200).json({ reactions });
    } catch (error) {
      logger.error('Get reactions error', error);
      res.status(500).json({ error: 'Failed to get reactions' });
    }
  }
);

// POST /reactions/dm/:messageId - Add reaction to DM
router.post(
  '/dm/:messageId',
  [
    param('messageId').isInt().withMessage('Invalid message ID'),
    body('emoji').isIn(ALLOWED_EMOJIS).withMessage(`Invalid emoji. Allowed: ${ALLOWED_EMOJIS.join(', ')}`),
  ],
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({ errors: errors.array() });
        return;
      }

      const messageId = parseInt(req.params.messageId, 10);
      const userId = req.user!.userId;
      const userEmail = req.user!.email;
      const { emoji } = req.body;

      const reaction = await reactionService.addDMReaction(messageId, userId, emoji);
      
      // Get DM details to notify both parties
      const dm = await dmService.getDirectMessageById(messageId);
      if (dm) {
        const io = getSocketServer();
        if (io) {
          // Emit to both sender and recipient
          io.to(`user:${dm.sender_id}`).emit('dm_reaction_added', {
            dmId: messageId,
            userId,
            userEmail,
            emoji,
          });
          io.to(`user:${dm.recipient_id}`).emit('dm_reaction_added', {
            dmId: messageId,
            userId,
            userEmail,
            emoji,
          });
        }
      }
      
      res.status(201).json({ reaction });
    } catch (error) {
      logger.error('Add DM reaction error', error);
      const errorMessage = error instanceof Error ? error.message : 'Failed to add reaction';
      res.status(400).json({ error: errorMessage });
    }
  }
);

// DELETE /reactions/dm/:messageId - Remove reaction from DM
router.delete(
  '/dm/:messageId',
  [
    param('messageId').isInt().withMessage('Invalid message ID'),
    body('emoji').isIn(ALLOWED_EMOJIS).withMessage(`Invalid emoji. Allowed: ${ALLOWED_EMOJIS.join(', ')}`),
  ],
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({ errors: errors.array() });
        return;
      }

      const messageId = parseInt(req.params.messageId, 10);
      const userId = req.user!.userId;
      const { emoji } = req.body;

      await reactionService.removeDMReaction(messageId, userId, emoji);
      
      // Get DM details to notify both parties
      const dm = await dmService.getDirectMessageById(messageId);
      if (dm) {
        const io = getSocketServer();
        if (io) {
          // Emit to both sender and recipient
          io.to(`user:${dm.sender_id}`).emit('dm_reaction_removed', {
            dmId: messageId,
            userId,
            emoji,
          });
          io.to(`user:${dm.recipient_id}`).emit('dm_reaction_removed', {
            dmId: messageId,
            userId,
            emoji,
          });
        }
      }
      
      res.status(200).json({ success: true });
    } catch (error) {
      logger.error('Remove DM reaction error', error);
      res.status(500).json({ error: 'Failed to remove reaction' });
    }
  }
);

// GET /reactions/emojis - Get allowed emojis
router.get('/emojis', (_req: AuthRequest, res: Response): void => {
  res.status(200).json({ emojis: ALLOWED_EMOJIS });
});

export default router;
