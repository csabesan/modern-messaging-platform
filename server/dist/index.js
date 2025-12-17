"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const http_1 = __importDefault(require("http"));
const cors_1 = __importDefault(require("cors"));
const helmet_1 = __importDefault(require("helmet"));
const config_1 = require("./config");
const db_1 = require("./db");
const migrations_1 = require("./db/migrations");
const redis_1 = require("./redis");
const websocket_1 = require("./websocket");
const rateLimiter_1 = require("./middleware/rateLimiter");
const errorHandler_1 = require("./middleware/errorHandler");
const auth_controller_1 = __importDefault(require("./auth/auth.controller"));
const channel_controller_1 = __importDefault(require("./channels/channel.controller"));
const message_controller_1 = __importDefault(require("./messages/message.controller"));
const logger_1 = __importDefault(require("./utils/logger"));
class Server {
    constructor() {
        this.wsServer = null;
        this.app = (0, express_1.default)();
        this.httpServer = http_1.default.createServer(this.app);
        this.setupMiddleware();
        this.setupRoutes();
        this.setupErrorHandling();
    }
    setupMiddleware() {
        // Security
        this.app.use((0, helmet_1.default)());
        this.app.use((0, cors_1.default)({
            origin: config_1.config.corsOrigin,
            credentials: true,
        }));
        // Body parsing
        this.app.use(express_1.default.json());
        this.app.use(express_1.default.urlencoded({ extended: true }));
        // Rate limiting
        this.app.use(rateLimiter_1.rateLimiter.middleware());
        // Request logging
        this.app.use((req, _res, next) => {
            logger_1.default.info('Incoming request', {
                method: req.method,
                path: req.path,
                ip: req.ip,
            });
            next();
        });
    }
    setupRoutes() {
        // Health check
        this.app.get('/health', async (_req, res) => {
            const dbHealth = await db_1.db.healthCheck();
            const redisHealth = await redis_1.redisService.healthCheck();
            const isHealthy = dbHealth && redisHealth;
            res.status(isHealthy ? 200 : 503).json({
                status: isHealthy ? 'healthy' : 'unhealthy',
                timestamp: new Date().toISOString(),
                services: {
                    database: dbHealth ? 'up' : 'down',
                    redis: redisHealth ? 'up' : 'down',
                },
            });
        });
        // API routes
        this.app.use('/auth', auth_controller_1.default);
        this.app.use('/channels', channel_controller_1.default);
        this.app.use('/channels', message_controller_1.default);
        // 404 handler
        this.app.use((_req, res) => {
            res.status(404).json({ error: 'Not found' });
        });
    }
    setupErrorHandling() {
        this.app.use(errorHandler_1.errorHandler);
    }
    async start() {
        try {
            // Connect to databases
            logger_1.default.info('Connecting to databases...');
            await redis_1.redisService.connect();
            // Run migrations
            logger_1.default.info('Running database migrations...');
            await (0, migrations_1.runMigrations)();
            // Initialize WebSocket server
            logger_1.default.info('Initializing WebSocket server...');
            this.wsServer = new websocket_1.WebSocketServer(this.httpServer);
            // Start HTTP server
            await new Promise((resolve) => {
                this.httpServer.listen(config_1.config.port, () => {
                    logger_1.default.info(`Server running on port ${config_1.config.port}`, {
                        environment: config_1.config.nodeEnv,
                        port: config_1.config.port,
                    });
                    resolve();
                });
            });
        }
        catch (error) {
            logger_1.default.error('Failed to start server', error);
            process.exit(1);
        }
    }
    async stop() {
        logger_1.default.info('Shutting down server...');
        // Close WebSocket server
        if (this.wsServer) {
            await this.wsServer.close();
        }
        // Close HTTP server
        await new Promise((resolve) => {
            this.httpServer.close(() => {
                logger_1.default.info('HTTP server closed');
                resolve();
            });
        });
        // Close database connections
        await db_1.db.close();
        await redis_1.redisService.disconnect();
        logger_1.default.info('Server stopped');
    }
}
// Create and start server
const server = new Server();
// Graceful shutdown
const shutdown = async (signal) => {
    logger_1.default.info(`Received ${signal}, shutting down gracefully...`);
    await server.stop();
    process.exit(0);
};
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
// Start server
server.start();
exports.default = server;
//# sourceMappingURL=index.js.map