"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.rateLimiter = exports.RateLimiter = void 0;
const redis_1 = require("../redis");
const config_1 = require("../config");
const logger_1 = __importDefault(require("../utils/logger"));
/**
 * Token Bucket Rate Limiter using Redis
 * Implements a distributed rate limiting strategy suitable for horizontal scaling
 */
class RateLimiter {
    constructor(windowMs = config_1.config.rateLimitWindowMs, maxRequests = config_1.config.rateLimitMaxRequests) {
        this.windowMs = windowMs;
        this.maxRequests = maxRequests;
    }
    /**
     * Get a unique identifier for the request (IP or user ID)
     */
    getIdentifier(req) {
        // Use user ID if authenticated, otherwise use IP
        const user = req.user;
        if (user?.userId) {
            return `user:${user.userId}`;
        }
        return `ip:${req.ip || req.socket.remoteAddress || 'unknown'}`;
    }
    /**
     * Rate limiting middleware
     */
    middleware() {
        return async (req, res, next) => {
            try {
                const identifier = this.getIdentifier(req);
                const key = `ratelimit:${identifier}`;
                const client = redis_1.redisService.getClient();
                const now = Date.now();
                const windowStart = now - this.windowMs;
                // Remove old entries outside the window
                await client.zRemRangeByScore(key, 0, windowStart);
                // Get current count
                const count = await client.zCard(key);
                if (count >= this.maxRequests) {
                    const oldestEntry = await client.zRange(key, 0, 0);
                    const resetTime = oldestEntry.length > 0
                        ? parseInt(oldestEntry[0], 10) + this.windowMs
                        : now + this.windowMs;
                    res.status(429).json({
                        error: 'Too many requests',
                        retryAfter: Math.ceil((resetTime - now) / 1000),
                    });
                    return;
                }
                // Add current request
                await client.zAdd(key, { score: now, value: `${now}` });
                await client.expire(key, Math.ceil(this.windowMs / 1000));
                // Set rate limit headers
                res.setHeader('X-RateLimit-Limit', this.maxRequests.toString());
                res.setHeader('X-RateLimit-Remaining', (this.maxRequests - count - 1).toString());
                res.setHeader('X-RateLimit-Reset', new Date(now + this.windowMs).toISOString());
                next();
            }
            catch (error) {
                logger_1.default.error('Rate limiting error', error);
                // Fail open - allow request if rate limiter fails
                next();
            }
        };
    }
}
exports.RateLimiter = RateLimiter;
exports.rateLimiter = new RateLimiter();
//# sourceMappingURL=rateLimiter.js.map