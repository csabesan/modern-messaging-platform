import { Request, Response, NextFunction } from 'express';
import { redisService } from '../redis';
import { config } from '../config';
import logger from '../utils/logger';

/**
 * Token Bucket Rate Limiter using Redis
 * Implements a distributed rate limiting strategy suitable for horizontal scaling
 */
export class RateLimiter {
  private windowMs: number;
  private maxRequests: number;

  constructor(windowMs: number = config.rateLimitWindowMs, maxRequests: number = config.rateLimitMaxRequests) {
    this.windowMs = windowMs;
    this.maxRequests = maxRequests;
  }

  /**
   * Get a unique identifier for the request (IP or user ID)
   */
  private getIdentifier(req: Request): string {
    // Use user ID if authenticated, otherwise use IP
    const user = (req as { user?: { userId: number } }).user;
    if (user?.userId) {
      return `user:${user.userId}`;
    }
    return `ip:${req.ip || req.socket.remoteAddress || 'unknown'}`;
  }

  /**
   * Rate limiting middleware
   */
  middleware() {
    return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const identifier = this.getIdentifier(req);
        const key = `ratelimit:${identifier}`;
        const client = redisService.getClient();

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
      } catch (error) {
        logger.error('Rate limiting error', error);
        // Fail open - allow request if rate limiter fails
        next();
      }
    };
  }
}

export const rateLimiter = new RateLimiter();
