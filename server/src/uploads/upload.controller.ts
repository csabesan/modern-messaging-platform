import { Router, Response } from 'express';
import { param, validationResult } from 'express-validator';
import { upload, uploadService } from './upload.service';
import { AuthRequest, authenticateToken } from '../auth/auth.middleware';
import { messageService } from '../messages/message.service';
import { dmService } from '../dm/dm.service';
import { pubSubService } from '../redis/pubsub';
import { getSocketServer } from '../websocket';
import logger from '../utils/logger';

// Extend Request type to include file - use any for now since Express.Multer types aren't available
interface MulterRequest extends AuthRequest {
  file?: any;
}

const router = Router();

// All routes require authentication
router.use(authenticateToken);

// POST /uploads/message/:messageId - Upload file for a channel message
router.post(
  '/message/:messageId',
  [param('messageId').isInt().withMessage('Invalid message ID')],
  upload.single('file'),
  async (req: MulterRequest, res: Response): Promise<void> => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({ errors: errors.array() });
        return;
      }

      if (!req.file) {
        res.status(400).json({ error: 'No file uploaded' });
        return;
      }

      const messageId = parseInt(req.params.messageId, 10);
      const userId = req.user!.userId;

      const attachment = await uploadService.saveMessageAttachment(messageId, userId, req.file as any);
      
      // Fetch updated message with attachment and broadcast
      const message = await messageService.getMessageById(messageId);
      if (message) {
        const updatedMessage = {
          ...message,
          attachments: await uploadService.getMessageAttachments(messageId),
        };
        await pubSubService.publishMessage(message.channel_id, userId, updatedMessage);
      }
      
      res.status(201).json({ attachment });
    } catch (error) {
      logger.error('Upload message file error', error);
      const errorMessage = error instanceof Error ? error.message : 'Upload failed';
      res.status(400).json({ error: errorMessage });
    }
  }
);

// POST /uploads/dm/:dmId - Upload file for a DM
router.post(
  '/dm/:dmId',
  [param('dmId').isInt().withMessage('Invalid DM ID')],
  upload.single('file'),
  async (req: MulterRequest, res: Response): Promise<void> => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({ errors: errors.array() });
        return;
      }

      if (!req.file) {
        res.status(400).json({ error: 'No file uploaded' });
        return;
      }

      const dmId = parseInt(req.params.dmId, 10);
      const userId = req.user!.userId;

      const attachment = await uploadService.saveDMAttachment(dmId, userId, req.file as any);
      
      // Fetch the updated DM with attachments and broadcast to both users
      const dm = await dmService.getDirectMessageById(dmId);
      if (dm) {
        const io = getSocketServer();
        if (io) {
          // Notify both sender and recipient about the attachment
          io.to(`user:${dm.sender_id}`).emit('dm_updated', dm);
          io.to(`user:${dm.recipient_id}`).emit('dm_updated', dm);
        }
      }
      
      res.status(201).json({ attachment });
    } catch (error) {
      logger.error('Upload DM file error', error);
      const errorMessage = error instanceof Error ? error.message : 'Upload failed';
      res.status(400).json({ error: errorMessage });
    }
  }
);

// GET /uploads/message/:messageId - Get attachments for a message
router.get(
  '/message/:messageId',
  [param('messageId').isInt().withMessage('Invalid message ID')],
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({ errors: errors.array() });
        return;
      }

      const messageId = parseInt(req.params.messageId, 10);
      const attachments = await uploadService.getMessageAttachments(messageId);
      res.status(200).json({ attachments });
    } catch (error) {
      logger.error('Get message attachments error', error);
      res.status(500).json({ error: 'Failed to get attachments' });
    }
  }
);

// GET /uploads/dm/:dmId - Get attachments for a DM
router.get(
  '/dm/:dmId',
  [param('dmId').isInt().withMessage('Invalid DM ID')],
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({ errors: errors.array() });
        return;
      }

      const dmId = parseInt(req.params.dmId, 10);
      const attachments = await uploadService.getDMAttachments(dmId);
      res.status(200).json({ attachments });
    } catch (error) {
      logger.error('Get DM attachments error', error);
      res.status(500).json({ error: 'Failed to get attachments' });
    }
  }
);

// DELETE /uploads/:attachmentId - Delete an attachment
router.delete(
  '/:attachmentId',
  [param('attachmentId').isInt().withMessage('Invalid attachment ID')],
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({ errors: errors.array() });
        return;
      }

      const attachmentId = parseInt(req.params.attachmentId, 10);
      const userId = req.user!.userId;

      await uploadService.deleteAttachment(attachmentId, userId);
      res.status(200).json({ success: true });
    } catch (error) {
      logger.error('Delete attachment error', error);
      res.status(500).json({ error: 'Failed to delete attachment' });
    }
  }
);

export default router;
