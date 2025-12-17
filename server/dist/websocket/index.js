"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.WebSocketServer = void 0;
const socket_io_1 = require("socket.io");
const auth_service_1 = require("../auth/auth.service");
const channel_service_1 = require("../channels/channel.service");
const message_service_1 = require("../messages/message.service");
const cache_1 = require("../redis/cache");
const pubsub_1 = require("../redis/pubsub");
const config_1 = require("../config");
const logger_1 = __importDefault(require("../utils/logger"));
class WebSocketServer {
    constructor(httpServer) {
        this.heartbeatInterval = null;
        this.io = new socket_io_1.Server(httpServer, {
            cors: {
                origin: config_1.config.corsOrigin,
                methods: ['GET', 'POST'],
                credentials: true,
            },
            pingTimeout: 60000,
            pingInterval: 25000,
        });
        this.setupMiddleware();
        this.setupEventHandlers();
        this.setupPubSub();
        this.startHeartbeat();
    }
    setupMiddleware() {
        // Authentication middleware
        this.io.use(async (socket, next) => {
            try {
                const token = socket.handshake.auth.token || socket.handshake.headers.authorization?.split(' ')[1];
                if (!token) {
                    return next(new Error('Authentication token required'));
                }
                const payload = auth_service_1.authService.verifyToken(token);
                socket.userId = payload.userId;
                socket.userEmail = payload.email;
                socket.userRole = payload.role;
                logger_1.default.info('WebSocket authenticated', { userId: payload.userId, socketId: socket.id });
                next();
            }
            catch (error) {
                logger_1.default.error('WebSocket authentication failed', error);
                next(new Error('Invalid token'));
            }
        });
    }
    setupEventHandlers() {
        this.io.on('connection', (socket) => {
            logger_1.default.info('Client connected', { userId: socket.userId, socketId: socket.id });
            // Set user online
            if (socket.userId) {
                cache_1.cacheService.setUserOnline(socket.userId);
                this.broadcastPresence(socket.userId, true);
            }
            // Join channel
            socket.on('join_channel', async (data) => {
                await this.handleJoinChannel(socket, data);
            });
            // Leave channel
            socket.on('leave_channel', async (data) => {
                await this.handleLeaveChannel(socket, data);
            });
            // Send message
            socket.on('send_message', async (data) => {
                await this.handleSendMessage(socket, data);
            });
            // Typing indicators
            socket.on('typing_start', async (data) => {
                await this.handleTypingStart(socket, data);
            });
            socket.on('typing_stop', async (data) => {
                await this.handleTypingStop(socket, data);
            });
            // Disconnect
            socket.on('disconnect', async () => {
                await this.handleDisconnect(socket);
            });
        });
    }
    async handleJoinChannel(socket, data) {
        try {
            const { channelId } = data;
            if (!socket.userId) {
                socket.emit('error', { message: 'Not authenticated' });
                return;
            }
            // Verify user is a member
            const isMember = await channel_service_1.channelService.isMember(socket.userId, channelId);
            if (!isMember) {
                socket.emit('error', { message: 'Not a member of this channel' });
                return;
            }
            // Join Socket.IO room
            const roomName = `channel:${channelId}`;
            await socket.join(roomName);
            logger_1.default.info('User joined channel', {
                userId: socket.userId,
                channelId,
                socketId: socket.id,
            });
            socket.emit('joined_channel', { channelId });
            // Notify other members
            socket.to(roomName).emit('user_joined', {
                userId: socket.userId,
                channelId,
            });
        }
        catch (error) {
            logger_1.default.error('Join channel error', { data, error });
            socket.emit('error', { message: 'Failed to join channel' });
        }
    }
    async handleLeaveChannel(socket, data) {
        try {
            const { channelId } = data;
            const roomName = `channel:${channelId}`;
            await socket.leave(roomName);
            logger_1.default.info('User left channel', {
                userId: socket.userId,
                channelId,
                socketId: socket.id,
            });
            socket.emit('left_channel', { channelId });
            // Notify other members
            socket.to(roomName).emit('user_left', {
                userId: socket.userId,
                channelId,
            });
        }
        catch (error) {
            logger_1.default.error('Leave channel error', { data, error });
            socket.emit('error', { message: 'Failed to leave channel' });
        }
    }
    async handleSendMessage(socket, data) {
        try {
            const { channelId, content } = data;
            if (!socket.userId) {
                socket.emit('error', { message: 'Not authenticated' });
                return;
            }
            // Validate input
            if (!content || content.trim().length === 0) {
                socket.emit('error', { message: 'Message content is required' });
                return;
            }
            if (content.length > 5000) {
                socket.emit('error', { message: 'Message too long (max 5000 characters)' });
                return;
            }
            // Verify user is a member
            const isMember = await channel_service_1.channelService.isMember(socket.userId, channelId);
            if (!isMember) {
                socket.emit('error', { message: 'Not a member of this channel' });
                return;
            }
            // Save message to database
            const message = await message_service_1.messageService.createMessage(channelId, socket.userId, content.trim());
            // Publish to Redis for fan-out to all server instances
            await pubsub_1.pubSubService.publishMessage(channelId, socket.userId, {
                ...message,
                userEmail: socket.userEmail,
            });
            logger_1.default.info('Message sent', {
                messageId: message.id,
                channelId,
                userId: socket.userId,
            });
        }
        catch (error) {
            logger_1.default.error('Send message error', { data, error });
            socket.emit('error', { message: 'Failed to send message' });
        }
    }
    async handleTypingStart(socket, data) {
        try {
            const { channelId } = data;
            if (!socket.userId)
                return;
            await cache_1.cacheService.setUserTyping(channelId, socket.userId);
            const roomName = `channel:${channelId}`;
            socket.to(roomName).emit('typing_start', {
                userId: socket.userId,
                channelId,
            });
        }
        catch (error) {
            logger_1.default.error('Typing start error', { data, error });
        }
    }
    async handleTypingStop(socket, data) {
        try {
            const { channelId } = data;
            if (!socket.userId)
                return;
            await cache_1.cacheService.removeUserTyping(channelId, socket.userId);
            const roomName = `channel:${channelId}`;
            socket.to(roomName).emit('typing_stop', {
                userId: socket.userId,
                channelId,
            });
        }
        catch (error) {
            logger_1.default.error('Typing stop error', { data, error });
        }
    }
    async handleDisconnect(socket) {
        logger_1.default.info('Client disconnected', { userId: socket.userId, socketId: socket.id });
        if (socket.userId) {
            await cache_1.cacheService.setUserOffline(socket.userId);
            this.broadcastPresence(socket.userId, false);
        }
    }
    broadcastPresence(userId, isOnline) {
        this.io.emit('user_presence', { userId, isOnline });
    }
    setupPubSub() {
        // Subscribe to message channel for distributed message delivery
        pubsub_1.pubSubService.subscribe('chat:messages', (message) => {
            if (message.type === 'message' && message.channelId) {
                const roomName = `channel:${message.channelId}`;
                this.io.to(roomName).emit('new_message', message.data);
            }
        });
        logger_1.default.info('WebSocket subscribed to Redis pub/sub');
    }
    startHeartbeat() {
        // Send heartbeat ping every 30 seconds
        this.heartbeatInterval = setInterval(() => {
            this.io.emit('ping', { timestamp: Date.now() });
        }, 30000);
        logger_1.default.info('WebSocket heartbeat started');
    }
    async close() {
        if (this.heartbeatInterval) {
            clearInterval(this.heartbeatInterval);
        }
        await new Promise((resolve) => {
            this.io.close(() => {
                logger_1.default.info('WebSocket server closed');
                resolve();
            });
        });
    }
}
exports.WebSocketServer = WebSocketServer;
//# sourceMappingURL=index.js.map