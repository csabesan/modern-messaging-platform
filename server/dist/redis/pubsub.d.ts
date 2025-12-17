export interface PubSubMessage {
    type: 'message' | 'typing' | 'presence';
    channelId?: number;
    userId: number;
    data: unknown;
    timestamp: number;
}
export declare class PubSubService {
    private readonly MESSAGE_CHANNEL;
    publish(channel: string, message: PubSubMessage): Promise<void>;
    publishMessage(channelId: number, userId: number, data: unknown): Promise<void>;
    subscribe(channel: string, callback: (message: PubSubMessage) => void): Promise<void>;
    unsubscribe(channel: string): Promise<void>;
}
export declare const pubSubService: PubSubService;
//# sourceMappingURL=pubsub.d.ts.map