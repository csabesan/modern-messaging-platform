import { db } from './index';
import fs from 'fs';
import path from 'path';
import logger from '../utils/logger';

export async function runMigrations(): Promise<void> {
  try {
    logger.info('Running database migrations...');
    
    const schemaPath = path.join(__dirname, 'schema.sql');
    const schema = fs.readFileSync(schemaPath, 'utf-8');
    
    await db.query(schema);
    
    logger.info('Database migrations completed successfully');
  } catch (error) {
    logger.error('Failed to run migrations', error);
    throw error;
  }
}
