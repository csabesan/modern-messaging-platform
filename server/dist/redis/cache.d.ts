export declare class CacheService {
    cacheRecentMessages(channelId: number, messages: unknown[]): Promise<void>;
    getRecentMessages(channelId: number): Promise<unknown[] | null>;
    invalidateChannelCache(channelId: number): Promise<void>;
    setUserOnline(userId: number): Promise<void>;
    setUserOffline(userId: number): Promise<void>;
    getOnlineUsers(): Promise<number[]>;
    isUserOnline(userId: number): Promise<boolean>;
    setUserTyping(channelId: number, userId: number): Promise<void>;
    removeUserTyping(channelId: number, userId: number): Promise<void>;
    getTypingUsers(channelId: number): Promise<number[]>;
}
export declare const cacheService: CacheService;
//# sourceMappingURL=cache.d.ts.map