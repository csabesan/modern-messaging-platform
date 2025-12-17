import multer from 'multer';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import fs from 'fs';
import { db } from '../db';
import logger from '../utils/logger';

// Create uploads directory if it doesn't exist
const UPLOAD_DIR = path.join(process.cwd(), 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

// Allowed file types
const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'application/pdf',
  'text/plain',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

interface MulterFile {
  fieldname: string;
  originalname: string;
  encoding: string;
  mimetype: string;
  size: number;
  destination: string;
  filename: string;
  path: string;
  buffer: Buffer;
}

// Configure multer storage
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (_req, file, cb) => {
    const uniqueId = uuidv4();
    const ext = path.extname(file.originalname);
    cb(null, `${uniqueId}${ext}`);
  },
});

// File filter
const fileFilter = (_req: any, file: any, cb: any) => {
  if (ALLOWED_MIME_TYPES.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error(`File type ${file.mimetype} not allowed. Allowed: ${ALLOWED_MIME_TYPES.join(', ')}`));
  }
};

// Multer upload configuration
export const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_FILE_SIZE,
  },
});

export interface FileAttachment {
  id: number;
  message_id: number | null;
  dm_id: number | null;
  user_id: number;
  filename: string;
  original_name: string;
  mime_type: string;
  size: number;
  url: string;
  created_at: Date;
}

class UploadService {
  // Save file metadata to database for channel message
  async saveMessageAttachment(
    messageId: number,
    userId: number,
    file: MulterFile
  ): Promise<FileAttachment> {
    try {
      const url = `/uploads/${file.filename}`;

      const result = await db.query<FileAttachment>(
        `INSERT INTO file_attachments (message_id, user_id, filename, original_name, mime_type, size, url)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [messageId, userId, file.filename, file.originalname, file.mimetype, file.size, url]
      );

      logger.info('File attachment saved', { messageId, userId, filename: file.filename });
      return result.rows[0];
    } catch (error) {
      // Delete uploaded file on error
      this.deleteFile(file.filename);
      logger.error('Failed to save attachment', { messageId, userId, error });
      throw error;
    }
  }

  // Save file metadata for DM
  async saveDMAttachment(
    dmId: number,
    userId: number,
    file: MulterFile
  ): Promise<FileAttachment> {
    try {
      const url = `/uploads/${file.filename}`;

      const result = await db.query<FileAttachment>(
        `INSERT INTO file_attachments (dm_id, user_id, filename, original_name, mime_type, size, url)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [dmId, userId, file.filename, file.originalname, file.mimetype, file.size, url]
      );

      logger.info('DM attachment saved', { dmId, userId, filename: file.filename });
      return result.rows[0];
    } catch (error) {
      this.deleteFile(file.filename);
      logger.error('Failed to save DM attachment', { dmId, userId, error });
      throw error;
    }
  }

  // Get attachments for a message
  async getMessageAttachments(messageId: number): Promise<FileAttachment[]> {
    try {
      const result = await db.query<FileAttachment>(
        `SELECT * FROM file_attachments WHERE message_id = $1 ORDER BY created_at`,
        [messageId]
      );
      return result.rows;
    } catch (error) {
      logger.error('Failed to get message attachments', { messageId, error });
      throw error;
    }
  }

  // Get attachments for multiple messages (batch)
  async getMessageAttachmentsBatch(messageIds: number[]): Promise<Map<number, FileAttachment[]>> {
    try {
      if (messageIds.length === 0) return new Map();

      const result = await db.query<FileAttachment>(
        `SELECT * FROM file_attachments WHERE message_id = ANY($1) ORDER BY message_id, created_at`,
        [messageIds]
      );

      const attachmentMap = new Map<number, FileAttachment[]>();
      for (const messageId of messageIds) {
        attachmentMap.set(messageId, []);
      }
      for (const attachment of result.rows) {
        if (attachment.message_id) {
          attachmentMap.get(attachment.message_id)!.push(attachment);
        }
      }

      return attachmentMap;
    } catch (error) {
      logger.error('Failed to get message attachments batch', { messageIds, error });
      throw error;
    }
  }

  // Get attachments for a DM
  async getDMAttachments(dmId: number): Promise<FileAttachment[]> {
    try {
      const result = await db.query<FileAttachment>(
        `SELECT * FROM file_attachments WHERE dm_id = $1 ORDER BY created_at`,
        [dmId]
      );
      return result.rows;
    } catch (error) {
      logger.error('Failed to get DM attachments', { dmId, error });
      throw error;
    }
  }

  // Delete file from disk
  deleteFile(filename: string): void {
    try {
      const filePath = path.join(UPLOAD_DIR, filename);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
        logger.info('File deleted', { filename });
      }
    } catch (error) {
      logger.error('Failed to delete file', { filename, error });
    }
  }

  // Delete attachment record and file
  async deleteAttachment(attachmentId: number, userId: number): Promise<void> {
    try {
      const result = await db.query<FileAttachment>(
        `DELETE FROM file_attachments WHERE id = $1 AND user_id = $2 RETURNING *`,
        [attachmentId, userId]
      );

      if (result.rows.length > 0) {
        this.deleteFile(result.rows[0].filename);
      }
    } catch (error) {
      logger.error('Failed to delete attachment', { attachmentId, userId, error });
      throw error;
    }
  }
}

export const uploadService = new UploadService();
