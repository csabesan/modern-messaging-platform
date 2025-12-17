import { Server as HttpServer } from 'http';
export declare class WebSocketServer {
    private io;
    private heartbeatInterval;
    constructor(httpServer: HttpServer);
    private setupMiddleware;
    private setupEventHandlers;
    private handleJoinChannel;
    private handleLeaveChannel;
    private handleSendMessage;
    private handleTypingStart;
    private handleTypingStop;
    private handleDisconnect;
    private broadcastPresence;
    private setupPubSub;
    private startHeartbeat;
    close(): Promise<void>;
}
//# sourceMappingURL=index.d.ts.map