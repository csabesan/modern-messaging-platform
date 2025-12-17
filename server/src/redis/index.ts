import { createClient } from 'redis';
import { config } from '../config';
import logger from '../utils/logger';

export type RedisClient = ReturnType<typeof createClient>;

class RedisService {
  private client: RedisClient | null = null;
  private pubClient: RedisClient | null = null;
  private subClient: RedisClient | null = null;

  async connect(): Promise<void> {
    try {
      // Main client for caching
      this.client = createClient({ url: config.redisUrl });
      
      this.client.on('error', (err) => {
        logger.error('Redis Client Error', err);
      });

      await this.client.connect();
      logger.info('Redis client connected');

      // Publisher client
      this.pubClient = createClient({ url: config.redisUrl });
      await this.pubClient.connect();
      logger.info('Redis publisher connected');

      // Subscriber client
      this.subClient = createClient({ url: config.redisUrl });
      await this.subClient.connect();
      logger.info('Redis subscriber connected');
    } catch (error) {
      logger.error('Failed to connect to Redis', error);
      throw error;
    }
  }

  getClient(): RedisClient {
    if (!this.client) {
      throw new Error('Redis client not initialized');
    }
    return this.client;
  }

  getPubClient(): RedisClient {
    if (!this.pubClient) {
      throw new Error('Redis pub client not initialized');
    }
    return this.pubClient;
  }

  getSubClient(): RedisClient {
    if (!this.subClient) {
      throw new Error('Redis sub client not initialized');
    }
    return this.subClient;
  }

  async disconnect(): Promise<void> {
    await this.client?.quit();
    await this.pubClient?.quit();
    await this.subClient?.quit();
    logger.info('Redis disconnected');
  }

  async healthCheck(): Promise<boolean> {
    try {
      await this.client?.ping();
      return true;
    } catch (error) {
      logger.error('Redis health check failed', error);
      return false;
    }
  }
}

export const redisService = new RedisService();
