import { createClient } from 'redis';
export type RedisClient = ReturnType<typeof createClient>;
declare class RedisService {
    private client;
    private pubClient;
    private subClient;
    connect(): Promise<void>;
    getClient(): RedisClient;
    getPubClient(): RedisClient;
    getSubClient(): RedisClient;
    disconnect(): Promise<void>;
    healthCheck(): Promise<boolean>;
}
export declare const redisService: RedisService;
export {};
//# sourceMappingURL=index.d.ts.map