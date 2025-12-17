import { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';
import { authService } from '../auth/auth.service';
import { channelService } from '../channels/channel.service';
import { messageService } from '../messages/message.service';
import { dmService } from '../dm/dm.service';
import { reactionService, ALLOWED_EMOJIS } from '../reactions/reaction.service';
import { cacheService } from '../redis/cache';
import { pubSubService, PubSubMessage } from '../redis/pubsub';
import { config } from '../config';
import logger from '../utils/logger';

interface AuthenticatedSocket extends Socket {
  userId?: number;
  userEmail?: string;
  userRole?: 'user' | 'admin';
}

interface JoinChannelData {
  channelId: number;
}

interface SendMessageData {
  channelId: number;
  content: string;
}

interface TypingData {
  channelId: number;
}

interface SendDMData {
  recipientId: number;
  content: string;
}

interface EditMessageData {
  messageId: number;
  channelId: number;
  content: string;
}

interface DeleteMessageData {
  messageId: number;
  channelId: number;
}

interface EditDMData {
  messageId: number;
  recipientId: number;
  content: string;
}

interface DeleteDMData {
  messageId: number;
  recipientId: number;
}

interface ReactionData {
  messageId: number;
  channelId: number;
  emoji: string;
}

interface DMReactionData {
  messageId: number;
  recipientId: number;
  emoji: string;
}

let globalSocketServer: WebSocketServer | null = null;

export class WebSocketServer {
  private io: Server;
  private heartbeatInterval: NodeJS.Timeout | null = null;

  constructor(httpServer: HttpServer) {
    this.io = new Server(httpServer, {
      cors: {
        origin: config.corsOrigin,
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
    globalSocketServer = this;
  }

  getIO(): Server {
    return this.io;
  }

  private setupMiddleware(): void {
    // Authentication middleware
    this.io.use(async (socket: AuthenticatedSocket, next) => {
      try {
        const token = socket.handshake.auth.token || socket.handshake.headers.authorization?.split(' ')[1];

        if (!token) {
          return next(new Error('Authentication token required'));
        }

        const payload = authService.verifyToken(token);
        socket.userId = payload.userId;
        socket.userEmail = payload.email;
        socket.userRole = payload.role;

        logger.info('WebSocket authenticated', { userId: payload.userId, socketId: socket.id });
        next();
      } catch (error) {
        logger.error('WebSocket authentication failed', error);
        next(new Error('Invalid token'));
      }
    });
  }

  private setupEventHandlers(): void {
    this.io.on('connection', (socket: AuthenticatedSocket) => {
      logger.info('Client connected', { userId: socket.userId, socketId: socket.id });

      // Set user online and join personal room for DM notifications
      if (socket.userId) {
        cacheService.setUserOnline(socket.userId);
        socket.join(`user:${socket.userId}`);
        this.broadcastPresence(socket.userId, true);
      }

      // Join channel
      socket.on('join_channel', async (data: JoinChannelData) => {
        await this.handleJoinChannel(socket, data);
      });

      // Leave channel
      socket.on('leave_channel', async (data: JoinChannelData) => {
        await this.handleLeaveChannel(socket, data);
      });

      // Send message
      socket.on('send_message', async (data: SendMessageData) => {
        await this.handleSendMessage(socket, data);
      });

      // Typing indicators
      socket.on('typing_start', async (data: TypingData) => {
        await this.handleTypingStart(socket, data);
      });

      socket.on('typing_stop', async (data: TypingData) => {
        await this.handleTypingStop(socket, data);
      });

      // Edit message in channel
      socket.on('edit_message', async (data: EditMessageData) => {
        await this.handleEditMessage(socket, data);
      });

      // Delete message in channel
      socket.on('delete_message', async (data: DeleteMessageData) => {
        await this.handleDeleteMessage(socket, data);
      });

      // Direct messages
      socket.on('send_dm', async (data: SendDMData) => {
        await this.handleSendDM(socket, data);
      });

      socket.on('edit_dm', async (data: EditDMData) => {
        await this.handleEditDM(socket, data);
      });

      socket.on('delete_dm', async (data: DeleteDMData) => {
        await this.handleDeleteDM(socket, data);
      });

      // Reactions
      socket.on('add_reaction', async (data: ReactionData) => {
        await this.handleAddReaction(socket, data);
      });

      socket.on('remove_reaction', async (data: ReactionData) => {
        await this.handleRemoveReaction(socket, data);
      });

      // DM Reactions
      socket.on('add_dm_reaction', async (data: DMReactionData) => {
        await this.handleAddDMReaction(socket, data);
      });

      socket.on('remove_dm_reaction', async (data: DMReactionData) => {
        await this.handleRemoveDMReaction(socket, data);
      });

      // Disconnect
      socket.on('disconnect', async () => {
        await this.handleDisconnect(socket);
      });
    });
  }

  private async handleJoinChannel(
    socket: AuthenticatedSocket,
    data: JoinChannelData
  ): Promise<void> {
    try {
      const { channelId } = data;

      if (!socket.userId) {
        socket.emit('error', { message: 'Not authenticated' });
        return;
      }

      // Verify user is a member
      const isMember = await channelService.isMember(socket.userId, channelId);
      if (!isMember) {
        socket.emit('error', { message: 'Not a member of this channel' });
        return;
      }

      // Join Socket.IO room
      const roomName = `channel:${channelId}`;
      await socket.join(roomName);

      logger.info('User joined channel', {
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
    } catch (error) {
      logger.error('Join channel error', { data, error });
      socket.emit('error', { message: 'Failed to join channel' });
    }
  }

  private async handleLeaveChannel(
    socket: AuthenticatedSocket,
    data: JoinChannelData
  ): Promise<void> {
    try {
      const { channelId } = data;
      const roomName = `channel:${channelId}`;

      await socket.leave(roomName);

      logger.info('User left channel', {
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
    } catch (error) {
      logger.error('Leave channel error', { data, error });
      socket.emit('error', { message: 'Failed to leave channel' });
    }
  }

  private async handleSendMessage(
    socket: AuthenticatedSocket,
    data: SendMessageData
  ): Promise<void> {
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
      const isMember = await channelService.isMember(socket.userId, channelId);
      if (!isMember) {
        socket.emit('error', { message: 'Not a member of this channel' });
        return;
      }

      // Save message to database
      const message = await messageService.createMessage(
        channelId,
        socket.userId,
        content.trim()
      );

      // Publish to Redis for fan-out to all server instances
      await pubSubService.publishMessage(channelId, socket.userId, {
        ...message,
        userEmail: socket.userEmail,
      });

      logger.info('Message sent', {
        messageId: message.id,
        channelId,
        userId: socket.userId,
      });
    } catch (error) {
      logger.error('Send message error', { data, error });
      socket.emit('error', { message: 'Failed to send message' });
    }
  }

  private async handleTypingStart(
    socket: AuthenticatedSocket,
    data: TypingData
  ): Promise<void> {
    try {
      const { channelId } = data;

      if (!socket.userId) return;

      await cacheService.setUserTyping(channelId, socket.userId);

      const roomName = `channel:${channelId}`;
      socket.to(roomName).emit('typing_start', {
        userId: socket.userId,
        channelId,
      });
    } catch (error) {
      logger.error('Typing start error', { data, error });
    }
  }

  private async handleTypingStop(
    socket: AuthenticatedSocket,
    data: TypingData
  ): Promise<void> {
    try {
      const { channelId } = data;

      if (!socket.userId) return;

      await cacheService.removeUserTyping(channelId, socket.userId);

      const roomName = `channel:${channelId}`;
      socket.to(roomName).emit('typing_stop', {
        userId: socket.userId,
        channelId,
      });
    } catch (error) {
      logger.error('Typing stop error', { data, error });
    }
  }

  private async handleEditMessage(
    socket: AuthenticatedSocket,
    data: EditMessageData
  ): Promise<void> {
    try {
      const { messageId, channelId, content } = data;

      if (!socket.userId) {
        socket.emit('error', { message: 'Not authenticated' });
        return;
      }

      if (!content || content.trim().length === 0) {
        socket.emit('error', { message: 'Message content is required' });
        return;
      }

      // Verify user is a member
      const isMember = await channelService.isMember(socket.userId, channelId);
      if (!isMember) {
        socket.emit('error', { message: 'Not a member of this channel' });
        return;
      }

      const updatedMessage = await messageService.editMessage(messageId, socket.userId, content.trim());

      // Broadcast to channel
      const roomName = `channel:${channelId}`;
      this.io.to(roomName).emit('message_edited', {
        ...updatedMessage,
        channelId,
      });

      logger.info('Message edited', { messageId, channelId, userId: socket.userId });
    } catch (error) {
      logger.error('Edit message error', { data, error });
      const errorMessage = error instanceof Error ? error.message : 'Failed to edit message';
      socket.emit('error', { message: errorMessage });
    }
  }

  private async handleDeleteMessage(
    socket: AuthenticatedSocket,
    data: DeleteMessageData
  ): Promise<void> {
    try {
      const { messageId, channelId } = data;

      if (!socket.userId) {
        socket.emit('error', { message: 'Not authenticated' });
        return;
      }

      // Verify user is a member
      const isMember = await channelService.isMember(socket.userId, channelId);
      if (!isMember) {
        socket.emit('error', { message: 'Not a member of this channel' });
        return;
      }

      const deletedMessage = await messageService.deleteMessage(messageId, socket.userId);

      // Broadcast to channel
      const roomName = `channel:${channelId}`;
      this.io.to(roomName).emit('message_deleted', {
        ...deletedMessage,
        channelId,
      });

      logger.info('Message deleted', { messageId, channelId, userId: socket.userId });
    } catch (error) {
      logger.error('Delete message error', { data, error });
      const errorMessage = error instanceof Error ? error.message : 'Failed to delete message';
      socket.emit('error', { message: errorMessage });
    }
  }

  private async handleSendDM(
    socket: AuthenticatedSocket,
    data: SendDMData
  ): Promise<void> {
    try {
      const { recipientId, content } = data;

      if (!socket.userId) {
        socket.emit('error', { message: 'Not authenticated' });
        return;
      }

      if (!content || content.trim().length === 0) {
        socket.emit('error', { message: 'Message content is required' });
        return;
      }

      const message = await dmService.sendMessage(socket.userId, recipientId, content.trim());

      // Send to sender
      socket.emit('dm_sent', message);

      // Send to recipient if online
      const recipientSockets = await this.getSocketsByUserId(recipientId);
      recipientSockets.forEach(recipientSocket => {
        recipientSocket.emit('new_dm', message);
      });

      logger.info('DM sent', { messageId: message.id, senderId: socket.userId, recipientId });
    } catch (error) {
      logger.error('Send DM error', { data, error });
      const errorMessage = error instanceof Error ? error.message : 'Failed to send DM';
      socket.emit('error', { message: errorMessage });
    }
  }

  private async handleEditDM(
    socket: AuthenticatedSocket,
    data: EditDMData
  ): Promise<void> {
    try {
      const { messageId, recipientId, content } = data;

      if (!socket.userId) {
        socket.emit('error', { message: 'Not authenticated' });
        return;
      }

      const updatedMessage = await dmService.editMessage(messageId, socket.userId, content.trim());

      // Send to both parties
      socket.emit('dm_edited', updatedMessage);

      const recipientSockets = await this.getSocketsByUserId(recipientId);
      recipientSockets.forEach(recipientSocket => {
        recipientSocket.emit('dm_edited', updatedMessage);
      });

      logger.info('DM edited', { messageId, userId: socket.userId });
    } catch (error) {
      logger.error('Edit DM error', { data, error });
      const errorMessage = error instanceof Error ? error.message : 'Failed to edit DM';
      socket.emit('error', { message: errorMessage });
    }
  }

  private async handleDeleteDM(
    socket: AuthenticatedSocket,
    data: DeleteDMData
  ): Promise<void> {
    try {
      const { messageId, recipientId } = data;

      if (!socket.userId) {
        socket.emit('error', { message: 'Not authenticated' });
        return;
      }

      const deletedMessage = await dmService.deleteMessage(messageId, socket.userId);

      // Send to both parties
      socket.emit('dm_deleted', deletedMessage);

      const recipientSockets = await this.getSocketsByUserId(recipientId);
      recipientSockets.forEach(recipientSocket => {
        recipientSocket.emit('dm_deleted', deletedMessage);
      });

      logger.info('DM deleted', { messageId, userId: socket.userId });
    } catch (error) {
      logger.error('Delete DM error', { data, error });
      const errorMessage = error instanceof Error ? error.message : 'Failed to delete DM';
      socket.emit('error', { message: errorMessage });
    }
  }

  private async handleAddReaction(
    socket: AuthenticatedSocket,
    data: ReactionData
  ): Promise<void> {
    try {
      const { messageId, channelId, emoji } = data;

      if (!socket.userId) {
        socket.emit('error', { message: 'Not authenticated' });
        return;
      }

      if (!ALLOWED_EMOJIS.includes(emoji)) {
        socket.emit('error', { message: `Invalid emoji. Allowed: ${ALLOWED_EMOJIS.join(', ')}` });
        return;
      }

      // Verify user is a member of the channel
      const isMember = await channelService.isMember(socket.userId, channelId);
      if (!isMember) {
        socket.emit('error', { message: 'Not a member of this channel' });
        return;
      }

      const reaction = await reactionService.addReaction(messageId, socket.userId, emoji);

      // Broadcast to channel
      const roomName = `channel:${channelId}`;
      this.io.to(roomName).emit('reaction_added', {
        messageId,
        channelId,
        userId: socket.userId,
        userEmail: socket.userEmail,
        emoji,
        reaction,
      });

      logger.info('Reaction added via WebSocket', { messageId, userId: socket.userId, emoji });
    } catch (error) {
      logger.error('Add reaction error', { data, error });
      const errorMessage = error instanceof Error ? error.message : 'Failed to add reaction';
      socket.emit('error', { message: errorMessage });
    }
  }

  private async handleRemoveReaction(
    socket: AuthenticatedSocket,
    data: ReactionData
  ): Promise<void> {
    try {
      const { messageId, channelId, emoji } = data;

      if (!socket.userId) {
        socket.emit('error', { message: 'Not authenticated' });
        return;
      }

      // Verify user is a member of the channel
      const isMember = await channelService.isMember(socket.userId, channelId);
      if (!isMember) {
        socket.emit('error', { message: 'Not a member of this channel' });
        return;
      }

      await reactionService.removeReaction(messageId, socket.userId, emoji);

      // Broadcast to channel
      const roomName = `channel:${channelId}`;
      this.io.to(roomName).emit('reaction_removed', {
        messageId,
        channelId,
        userId: socket.userId,
        emoji,
      });

      logger.info('Reaction removed via WebSocket', { messageId, userId: socket.userId, emoji });
    } catch (error) {
      logger.error('Remove reaction error', { data, error });
      const errorMessage = error instanceof Error ? error.message : 'Failed to remove reaction';
      socket.emit('error', { message: errorMessage });
    }
  }

  private async handleAddDMReaction(
    socket: AuthenticatedSocket,
    data: DMReactionData
  ): Promise<void> {
    try {
      const { messageId, recipientId, emoji } = data;

      if (!socket.userId) {
        socket.emit('error', { message: 'Not authenticated' });
        return;
      }

      if (!ALLOWED_EMOJIS.includes(emoji)) {
        socket.emit('error', { message: `Invalid emoji. Allowed: ${ALLOWED_EMOJIS.join(', ')}` });
        return;
      }

      const reaction = await reactionService.addDMReaction(messageId, socket.userId, emoji);

      // Broadcast to both sender and recipient
      this.io.to(`user:${socket.userId}`).emit('dm_reaction_added', {
        dmId: messageId,
        userId: socket.userId,
        userEmail: socket.userEmail,
        emoji,
        reaction,
      });

      this.io.to(`user:${recipientId}`).emit('dm_reaction_added', {
        dmId: messageId,
        userId: socket.userId,
        userEmail: socket.userEmail,
        emoji,
        reaction,
      });

      logger.info('DM reaction added via WebSocket', { messageId, userId: socket.userId, emoji });
    } catch (error) {
      logger.error('Add DM reaction error', { data, error });
      const errorMessage = error instanceof Error ? error.message : 'Failed to add DM reaction';
      socket.emit('error', { message: errorMessage });
    }
  }

  private async handleRemoveDMReaction(
    socket: AuthenticatedSocket,
    data: DMReactionData
  ): Promise<void> {
    try {
      const { messageId, recipientId, emoji } = data;

      if (!socket.userId) {
        socket.emit('error', { message: 'Not authenticated' });
        return;
      }

      await reactionService.removeDMReaction(messageId, socket.userId, emoji);

      // Broadcast to both sender and recipient
      this.io.to(`user:${socket.userId}`).emit('dm_reaction_removed', {
        dmId: messageId,
        userId: socket.userId,
        emoji,
      });

      this.io.to(`user:${recipientId}`).emit('dm_reaction_removed', {
        dmId: messageId,
        userId: socket.userId,
        emoji,
      });

      logger.info('DM reaction removed via WebSocket', { messageId, userId: socket.userId, emoji });
    } catch (error) {
      logger.error('Remove DM reaction error', { data, error });
      const errorMessage = error instanceof Error ? error.message : 'Failed to remove DM reaction';
      socket.emit('error', { message: errorMessage });
    }
  }

  private async getSocketsByUserId(userId: number): Promise<AuthenticatedSocket[]> {
    const sockets: AuthenticatedSocket[] = [];
    const allSockets = await this.io.fetchSockets();
    
    for (const socket of allSockets) {
      const authSocket = socket as unknown as AuthenticatedSocket;
      if (authSocket.userId === userId) {
        sockets.push(authSocket);
      }
    }
    
    return sockets;
  }

  private async handleDisconnect(socket: AuthenticatedSocket): Promise<void> {
    logger.info('Client disconnected', { userId: socket.userId, socketId: socket.id });

    if (socket.userId) {
      await cacheService.setUserOffline(socket.userId);
      this.broadcastPresence(socket.userId, false);
    }
  }

  private broadcastPresence(userId: number, isOnline: boolean): void {
    this.io.emit('user_presence', { userId, isOnline });
  }

  private setupPubSub(): void {
    // Subscribe to message channel for distributed message delivery
    pubSubService.subscribe('chat:messages', (message: PubSubMessage) => {
      if (message.type === 'message' && message.channelId) {
        const roomName = `channel:${message.channelId}`;
        this.io.to(roomName).emit('new_message', message.data);
      }
    });

    logger.info('WebSocket subscribed to Redis pub/sub');
  }

  private startHeartbeat(): void {
    // Send heartbeat ping every 30 seconds
    this.heartbeatInterval = setInterval(() => {
      this.io.emit('ping', { timestamp: Date.now() });
    }, 30000);

    logger.info('WebSocket heartbeat started');
  }

  async close(): Promise<void> {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
    }

    await new Promise<void>((resolve) => {
      this.io.close(() => {
        logger.info('WebSocket server closed');
        resolve();
      });
    });
  }
}

export function getSocketServer(): Server | null {
  return globalSocketServer?.getIO() || null;
}
