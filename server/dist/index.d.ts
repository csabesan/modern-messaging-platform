declare class Server {
    private app;
    private httpServer;
    private wsServer;
    constructor();
    private setupMiddleware;
    private setupRoutes;
    private setupErrorHandling;
    start(): Promise<void>;
    stop(): Promise<void>;
}
declare const server: Server;
export default server;
//# sourceMappingURL=index.d.ts.map