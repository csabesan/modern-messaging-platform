"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.redisService = void 0;
const redis_1 = require("redis");
const config_1 = require("../config");
const logger_1 = __importDefault(require("../utils/logger"));
class RedisService {
    constructor() {
        this.client = null;
        this.pubClient = null;
        this.subClient = null;
    }
    async connect() {
        try {
            // Main client for caching
            this.client = (0, redis_1.createClient)({ url: config_1.config.redisUrl });
            this.client.on('error', (err) => {
                logger_1.default.error('Redis Client Error', err);
            });
            await this.client.connect();
            logger_1.default.info('Redis client connected');
            // Publisher client
            this.pubClient = (0, redis_1.createClient)({ url: config_1.config.redisUrl });
            await this.pubClient.connect();
            logger_1.default.info('Redis publisher connected');
            // Subscriber client
            this.subClient = (0, redis_1.createClient)({ url: config_1.config.redisUrl });
            await this.subClient.connect();
            logger_1.default.info('Redis subscriber connected');
        }
        catch (error) {
            logger_1.default.error('Failed to connect to Redis', error);
            throw error;
        }
    }
    getClient() {
        if (!this.client) {
            throw new Error('Redis client not initialized');
        }
        return this.client;
    }
    getPubClient() {
        if (!this.pubClient) {
            throw new Error('Redis pub client not initialized');
        }
        return this.pubClient;
    }
    getSubClient() {
        if (!this.subClient) {
            throw new Error('Redis sub client not initialized');
        }
        return this.subClient;
    }
    async disconnect() {
        await this.client?.quit();
        await this.pubClient?.quit();
        await this.subClient?.quit();
        logger_1.default.info('Redis disconnected');
    }
    async healthCheck() {
        try {
            await this.client?.ping();
            return true;
        }
        catch (error) {
            logger_1.default.error('Redis health check failed', error);
            return false;
        }
    }
}
exports.redisService = new RedisService();
//# sourceMappingURL=index.js.map