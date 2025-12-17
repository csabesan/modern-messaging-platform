import { io, Socket } from 'socket.io-client';

interface DMMessage {
  id: number;
  sender_id: number;
  recipient_id: number;
  content: string;
  created_at: string;
  edited_at: string | null;
  deleted_at: string | null;
  sender_email?: string;
  attachments?: Array<{
    id: number;
    filename: string;
    original_name: string;
    mime_type: string;
    size: number;
    url: string;
  }>;
}

interface WebSocketEvents {
  connect: () => void;
  disconnect: () => void;
  error: (error: { message: string }) => void;
  joined_channel: (data: { channelId: number }) => void;
  left_channel: (data: { channelId: number }) => void;
  new_message: (message: Message) => void;
  message_edited: (message: Message & { channelId: number }) => void;
  message_deleted: (message: Message & { channelId: number }) => void;
  typing_start: (data: { userId: number; channelId: number }) => void;
  typing_stop: (data: { userId: number; channelId: number }) => void;
  user_presence: (data: { userId: number; isOnline: boolean }) => void;
  user_joined: (data: { userId: number; channelId: number }) => void;
  user_left: (data: { userId: number; channelId: number }) => void;
  ping: (data: { timestamp: number }) => void;
  // DM events
  dm_sent: (message: DMMessage) => void;
  new_dm: (message: DMMessage) => void;
  dm_updated: (message: DMMessage) => void;
  dm_edited: (message: DMMessage) => void;
  dm_deleted: (message: DMMessage) => void;
  // Reaction events
  reaction_added: (data: { messageId: number; channelId: number; userId: number; userEmail: string; emoji: string }) => void;
  reaction_removed: (data: { messageId: number; channelId: number; userId: number; emoji: string }) => void;
  dm_reaction_added: (data: { dmId: number; userId: number; userEmail: string; emoji: string }) => void;
  dm_reaction_removed: (data: { dmId: number; userId: number; emoji: string }) => void;
}

export interface Message {
  id: number;
  channel_id: number;
  user_id: number;
  content: string;
  created_at: string;
  edited_at?: string | null;
  deleted_at?: string | null;
  userEmail?: string;
}

class WebSocketClient {
  private socket: Socket | null = null;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;

  connect(token: string): void {
    if (this.socket?.connected) {
      return;
    }

    this.socket = io('/', {
      auth: { token },
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      reconnectionAttempts: this.maxReconnectAttempts,
    });

    this.setupEventHandlers();
  }

  private setupEventHandlers(): void {
    if (!this.socket) return;

    this.socket.on('connect', () => {
      console.log('WebSocket connected');
      this.reconnectAttempts = 0;
    });

    this.socket.on('disconnect', (reason) => {
      console.log('WebSocket disconnected:', reason);
    });

    this.socket.on('connect_error', (error) => {
      console.error('WebSocket connection error:', error);
      this.reconnectAttempts++;

      if (this.reconnectAttempts >= this.maxReconnectAttempts) {
        this.disconnect();
      }
    });

    // Heartbeat
    this.socket.on('ping', (data: { timestamp: number }) => {
      this.socket?.emit('pong', { timestamp: Date.now(), serverTimestamp: data.timestamp });
    });
  }

  disconnect(): void {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }

  isConnected(): boolean {
    return this.socket?.connected || false;
  }

  // Channel operations
  joinChannel(channelId: number): void {
    this.socket?.emit('join_channel', { channelId });
  }

  leaveChannel(channelId: number): void {
    this.socket?.emit('leave_channel', { channelId });
  }

  sendMessage(channelId: number, content: string): void {
    this.socket?.emit('send_message', { channelId, content });
  }

  // Typing indicators
  startTyping(channelId: number): void {
    this.socket?.emit('typing_start', { channelId });
  }

  stopTyping(channelId: number): void {
    this.socket?.emit('typing_stop', { channelId });
  }

  // Edit and delete messages
  editMessage(messageId: number, channelId: number, content: string): void {
    this.socket?.emit('edit_message', { messageId, channelId, content });
  }

  deleteMessage(messageId: number, channelId: number): void {
    this.socket?.emit('delete_message', { messageId, channelId });
  }

  // Direct messages
  sendDM(recipientId: number, content: string): void {
    this.socket?.emit('send_dm', { recipientId, content });
  }

  editDM(messageId: number, recipientId: number, content: string): void {
    this.socket?.emit('edit_dm', { messageId, recipientId, content });
  }

  deleteDM(messageId: number, recipientId: number): void {
    this.socket?.emit('delete_dm', { messageId, recipientId });
  }

  // Reactions
  addReaction(messageId: number, channelId: number, emoji: string): void {
    this.socket?.emit('add_reaction', { messageId, channelId, emoji });
  }

  removeReaction(messageId: number, channelId: number, emoji: string): void {
    this.socket?.emit('remove_reaction', { messageId, channelId, emoji });
  }

  // DM Reactions
  addDMReaction(messageId: number, recipientId: number, emoji: string): void {
    this.socket?.emit('add_dm_reaction', { messageId, recipientId, emoji });
  }

  removeDMReaction(messageId: number, recipientId: number, emoji: string): void {
    this.socket?.emit('remove_dm_reaction', { messageId, recipientId, emoji });
  }

  // Event listeners
  on<K extends keyof WebSocketEvents>(event: K, callback: WebSocketEvents[K]): void {
    this.socket?.on(event, callback as never);
  }

  off<K extends keyof WebSocketEvents>(event: K, callback?: WebSocketEvents[K]): void {
    if (callback) {
      this.socket?.off(event, callback as never);
    } else {
      this.socket?.off(event);
    }
  }

  once<K extends keyof WebSocketEvents>(event: K, callback: WebSocketEvents[K]): void {
    this.socket?.once(event, callback as never);
  }
}

export const wsClient = new WebSocketClient();
