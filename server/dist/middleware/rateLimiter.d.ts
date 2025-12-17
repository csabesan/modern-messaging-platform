import { Request, Response, NextFunction } from 'express';
/**
 * Token Bucket Rate Limiter using Redis
 * Implements a distributed rate limiting strategy suitable for horizontal scaling
 */
export declare class RateLimiter {
    private windowMs;
    private maxRequests;
    constructor(windowMs?: number, maxRequests?: number);
    /**
     * Get a unique identifier for the request (IP or user ID)
     */
    private getIdentifier;
    /**
     * Rate limiting middleware
     */
    middleware(): (req: Request, res: Response, next: NextFunction) => Promise<void>;
}
export declare const rateLimiter: RateLimiter;
//# sourceMappingURL=rateLimiter.d.ts.map