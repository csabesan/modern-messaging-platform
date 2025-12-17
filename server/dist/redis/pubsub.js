"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.pubSubService = exports.PubSubService = void 0;
const index_1 = require("./index");
const logger_1 = __importDefault(require("../utils/logger"));
class PubSubService {
    constructor() {
        this.MESSAGE_CHANNEL = 'chat:messages';
    }
    async publish(channel, message) {
        try {
            const pubClient = index_1.redisService.getPubClient();
            await pubClient.publish(channel, JSON.stringify(message));
            logger_1.default.debug('Published message to channel', { channel, message });
        }
        catch (error) {
            logger_1.default.error('Failed to publish message', { channel, error });
            throw error;
        }
    }
    async publishMessage(channelId, userId, data) {
        const message = {
            type: 'message',
            channelId,
            userId,
            data,
            timestamp: Date.now(),
        };
        await this.publish(this.MESSAGE_CHANNEL, message);
    }
    async subscribe(channel, callback) {
        try {
            const subClient = index_1.redisService.getSubClient();
            await subClient.subscribe(channel, (message) => {
                try {
                    const parsed = JSON.parse(message);
                    callback(parsed);
                }
                catch (error) {
                    logger_1.default.error('Failed to parse pubsub message', { message, error });
                }
            });
            logger_1.default.info('Subscribed to channel', { channel });
        }
        catch (error) {
            logger_1.default.error('Failed to subscribe to channel', { channel, error });
            throw error;
        }
    }
    async unsubscribe(channel) {
        try {
            const subClient = index_1.redisService.getSubClient();
            await subClient.unsubscribe(channel);
            logger_1.default.info('Unsubscribed from channel', { channel });
        }
        catch (error) {
            logger_1.default.error('Failed to unsubscribe from channel', { channel, error });
        }
    }
}
exports.PubSubService = PubSubService;
exports.pubSubService = new PubSubService();
//# sourceMappingURL=pubsub.js.map