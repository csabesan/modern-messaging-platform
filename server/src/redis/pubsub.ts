import { redisService } from './index';
import logger from '../utils/logger';

export interface PubSubMessage {
  type: 'message' | 'typing' | 'presence';
  channelId?: number;
  userId: number;
  data: unknown;
  timestamp: number;
}

export class PubSubService {
  private readonly MESSAGE_CHANNEL = 'chat:messages';

  async publish(channel: string, message: PubSubMessage): Promise<void> {
    try {
      const pubClient = redisService.getPubClient();
      await pubClient.publish(channel, JSON.stringify(message));
      logger.debug('Published message to channel', { channel, message });
    } catch (error) {
      logger.error('Failed to publish message', { channel, error });
      throw error;
    }
  }

  async publishMessage(channelId: number, userId: number, data: unknown): Promise<void> {
    const message: PubSubMessage = {
      type: 'message',
      channelId,
      userId,
      data,
      timestamp: Date.now(),
    };
    await this.publish(this.MESSAGE_CHANNEL, message);
  }

  async subscribe(
    channel: string,
    callback: (message: PubSubMessage) => void
  ): Promise<void> {
    try {
      const subClient = redisService.getSubClient();
      
      await subClient.subscribe(channel, (message) => {
        try {
          const parsed = JSON.parse(message) as PubSubMessage;
          callback(parsed);
        } catch (error) {
          logger.error('Failed to parse pubsub message', { message, error });
        }
      });

      logger.info('Subscribed to channel', { channel });
    } catch (error) {
      logger.error('Failed to subscribe to channel', { channel, error });
      throw error;
    }
  }

  async unsubscribe(channel: string): Promise<void> {
    try {
      const subClient = redisService.getSubClient();
      await subClient.unsubscribe(channel);
      logger.info('Unsubscribed from channel', { channel });
    } catch (error) {
      logger.error('Failed to unsubscribe from channel', { channel, error });
    }
  }
}

export const pubSubService = new PubSubService();
