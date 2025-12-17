import express, { Application } from 'express';
import http from 'http';
import path from 'path';
import cors from 'cors';
import helmet from 'helmet';
import { config } from './config';
import { db } from './db';
import { runMigrations } from './db/migrations';
import { redisService } from './redis';
import { WebSocketServer } from './websocket';
import { rateLimiter } from './middleware/rateLimiter';
import { errorHandler } from './middleware/errorHandler';
import authController from './auth/auth.controller';
import channelController from './channels/channel.controller';
import messageController from './messages/message.controller';
import dmController from './dm/dm.controller';
import reactionController from './reactions/reaction.controller';
import searchController from './search/search.controller';
import uploadController from './uploads/upload.controller';
import logger from './utils/logger';

class Server {
  private app: Application;
  private httpServer: http.Server;
  private wsServer: WebSocketServer | null = null;

  constructor() {
    this.app = express();
    this.httpServer = http.createServer(this.app);
    this.setupMiddleware();
    this.setupRoutes();
    this.setupErrorHandling();
  }

  private setupMiddleware(): void {
    // Security
    this.app.use(helmet());
    this.app.use(cors({
      origin: config.corsOrigin,
      credentials: true,
    }));

    // Body parsing
    this.app.use(express.json());
    this.app.use(express.urlencoded({ extended: true }));

    // Rate limiting
    this.app.use(rateLimiter.middleware());

    // Request logging
    this.app.use((req, _res, next) => {
      logger.info('Incoming request', {
        method: req.method,
        path: req.path,
        ip: req.ip,
      });
      next();
    });
  }

  private setupRoutes(): void {
    // Health check
    this.app.get('/health', async (_req, res) => {
      const dbHealth = await db.healthCheck();
      const redisHealth = await redisService.healthCheck();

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

    // Serve uploaded files (must come before upload controller routes)
    this.app.use('/uploads', express.static(path.join(process.cwd(), 'uploads')));

    // API routes
    this.app.use('/auth', authController);
    this.app.use('/channels', channelController);
    this.app.use('/channels', messageController);
    this.app.use('/dm', dmController);
    this.app.use('/reactions', reactionController);
    this.app.use('/search', searchController);
    this.app.use('/uploads', uploadController);

    // 404 handler
    this.app.use((_req, res) => {
      res.status(404).json({ error: 'Not found' });
    });
  }

  private setupErrorHandling(): void {
    this.app.use(errorHandler);
  }

  async start(): Promise<void> {
    try {
      // Connect to databases
      logger.info('Connecting to databases...');
      await redisService.connect();
      
      // Run migrations
      logger.info('Running database migrations...');
      await runMigrations();

      // Initialize WebSocket server
      logger.info('Initializing WebSocket server...');
      this.wsServer = new WebSocketServer(this.httpServer);

      // Start HTTP server
      await new Promise<void>((resolve) => {
        this.httpServer.listen(config.port, () => {
          logger.info(`Server running on port ${config.port}`, {
            environment: config.nodeEnv,
            port: config.port,
          });
          resolve();
        });
      });
    } catch (error) {
      logger.error('Failed to start server', error);
      process.exit(1);
    }
  }

  async stop(): Promise<void> {
    logger.info('Shutting down server...');

    // Close WebSocket server
    if (this.wsServer) {
      await this.wsServer.close();
    }

    // Close HTTP server
    await new Promise<void>((resolve) => {
      this.httpServer.close(() => {
        logger.info('HTTP server closed');
        resolve();
      });
    });

    // Close database connections
    await db.close();
    await redisService.disconnect();

    logger.info('Server stopped');
  }
}

// Create and start server
const server = new Server();

// Graceful shutdown
const shutdown = async (signal: string): Promise<void> => {
  logger.info(`Received ${signal}, shutting down gracefully...`);
  await server.stop();
  process.exit(0);
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

// Start server
server.start();

export default server;
