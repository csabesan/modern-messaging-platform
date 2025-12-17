import { create } from 'zustand';
import { apiClient } from '../api/client';
import { wsClient, Message } from '../websocket/client';

interface User {
  id: number;
  email: string;
  role: 'user' | 'admin';
  created_at: string;
}

interface Channel {
  id: number;
  name: string;
  owner_id: number;
  created_at: string;
}

interface DMConversation {
  user_id: number;
  user_email: string;
  last_message: string;
  last_message_at: string;
  unread_count: number;
}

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

interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

interface ChannelState {
  channels: Channel[];
  allChannels: Channel[];
  myChannelIds: Set<number>;
  currentChannelId: number | null;
  messages: Record<number, Message[]>;
  typingUsers: Record<number, number[]>;
  onlineUsers: number[];
  isLoading: boolean;
  error: string | null;
  // DM state
  dmConversations: DMConversation[];
  currentDMUserId: number | null;
  dmMessages: Record<number, DMMessage[]>;
  unreadDMCount: number;
  // Edit state
  editingMessageId: number | null;
  // Actions
  fetchChannels: () => Promise<void>;
  fetchAllChannels: () => Promise<void>;
  createChannel: (name: string) => Promise<void>;
  joinChannel: (channelId: number) => Promise<void>;
  leaveChannel: (channelId: number) => Promise<void>;
  setCurrentChannel: (channelId: number | null) => void;
  fetchMessages: (channelId: number) => Promise<void>;
  sendMessage: (channelId: number, content: string) => void;
  addMessage: (message: Message) => void;
  updateMessage: (message: Message) => void;
  deleteMessage: (messageId: number, channelId: number) => void;
  setEditingMessage: (messageId: number | null) => void;
  editMessage: (messageId: number, channelId: number, content: string) => void;
  removeMessage: (messageId: number, channelId: number) => void;
  // Reaction actions
  addReaction: (messageId: number, channelId: number, emoji: string) => void;
  removeReaction: (messageId: number, channelId: number, emoji: string) => void;
  setTypingUsers: (channelId: number, userIds: number[]) => void;
  addTypingUser: (channelId: number, userId: number) => void;
  removeTypingUser: (channelId: number, userId: number) => void;
  setUserPresence: (userId: number, isOnline: boolean) => void;
  // DM actions
  fetchDMConversations: () => Promise<void>;
  setCurrentDMUser: (userId: number | null) => void;
  fetchDMMessages: (userId: number) => Promise<void>;
  sendDM: (userId: number, content: string) => void;
  addDMMessage: (message: DMMessage) => void;
  updateDMMessage: (message: DMMessage) => void;
  fetchUnreadDMCount: () => Promise<void>;
  editDM: (messageId: number, recipientId: number, content: string) => void;
  removeDM: (messageId: number, recipientId: number) => void;
  deleteDM: (messageId: number, userId: number) => void;
  addDMReaction: (messageId: number, recipientId: number, emoji: string) => void;
  removeDMReaction: (messageId: number, recipientId: number, emoji: string) => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  token: null,
  isAuthenticated: false,

  login: async (email: string, password: string) => {
    try {
      const data = await apiClient.login(email, password);
      const { user, token } = data;

      apiClient.setToken(token);
      wsClient.connect(token);

      set({ user, token, isAuthenticated: true });
    } catch (error) {
      console.error('Login failed:', error);
      throw error;
    }
  },

  register: async (email: string, password: string) => {
    try {
      const data = await apiClient.register(email, password);
      const { user, token } = data;

      apiClient.setToken(token);
      wsClient.connect(token);

      set({ user, token, isAuthenticated: true });
    } catch (error) {
      console.error('Registration failed:', error);
      throw error;
    }
  },

  logout: () => {
    apiClient.setToken(null);
    wsClient.disconnect();
    set({ user: null, token: null, isAuthenticated: false });
  },
}));

export const useChannelStore = create<ChannelState>((set, get) => ({
  channels: [],
  allChannels: [],
  myChannelIds: new Set<number>(),
  currentChannelId: null,
  messages: {},
  typingUsers: {},
  onlineUsers: [],
  isLoading: false,
  error: null,
  // DM state
  dmConversations: [],
  currentDMUserId: null,
  dmMessages: {},
  unreadDMCount: 0,
  // Edit state
  editingMessageId: null,

  fetchChannels: async () => {
    set({ isLoading: true, error: null });
    try {
      const data = await apiClient.getChannels();
      const myChannelIds = new Set<number>(data.channels.map((c: Channel) => c.id));
      set({ channels: data.channels, myChannelIds, isLoading: false });
    } catch (error) {
      console.error('Failed to fetch channels:', error);
      set({ error: 'Failed to fetch channels', isLoading: false });
    }
  },

  fetchAllChannels: async () => {
    try {
      const data = await apiClient.getAllChannels();
      set({ allChannels: data.channels });
    } catch (error) {
      console.error('Failed to fetch all channels:', error);
    }
  },

  createChannel: async (name: string) => {
    try {
      const data = await apiClient.createChannel(name);
      const newChannel = data.channel;
      set((state) => ({
        channels: [...state.channels, newChannel],
      }));
    } catch (error) {
      console.error('Failed to create channel:', error);
      throw error;
    }
  },

  joinChannel: async (channelId: number) => {
    try {
      await apiClient.joinChannel(channelId);
      wsClient.joinChannel(channelId);
      // Refresh channels to update membership
      await get().fetchChannels();
    } catch (error) {
      console.error('Failed to join channel:', error);
      throw error;
    }
  },

  leaveChannel: async (channelId: number) => {
    try {
      await apiClient.leaveChannel(channelId);
      wsClient.leaveChannel(channelId);
      
      set((state) => ({
        channels: state.channels.filter((c) => c.id !== channelId),
        currentChannelId: state.currentChannelId === channelId ? null : state.currentChannelId,
      }));
    } catch (error) {
      console.error('Failed to leave channel:', error);
      throw error;
    }
  },

  setCurrentChannel: (channelId: number | null) => {
    const currentChannelId = get().currentChannelId;
    
    // Leave previous channel
    if (currentChannelId !== null && currentChannelId !== channelId) {
      wsClient.leaveChannel(currentChannelId);
    }

    // Join new channel
    if (channelId !== null) {
      wsClient.joinChannel(channelId);
      get().fetchMessages(channelId);
    }

    set({ currentChannelId: channelId });
  },

  fetchMessages: async (channelId: number) => {
    try {
      const data = await apiClient.getMessages(channelId);
      set((state) => ({
        messages: {
          ...state.messages,
          [channelId]: data.messages,
        },
      }));
    } catch (error) {
      console.error('Failed to fetch messages:', error);
    }
  },

  sendMessage: (channelId: number, content: string) => {
    wsClient.sendMessage(channelId, content);
  },

  addMessage: (message: Message) => {
    set((state) => {
      const channelMessages = state.messages[message.channel_id] || [];
      return {
        messages: {
          ...state.messages,
          [message.channel_id]: [...channelMessages, message],
        },
      };
    });
  },

  updateMessage: (message: Message) => {
    set((state) => {
      const channelMessages = state.messages[message.channel_id] || [];
      return {
        messages: {
          ...state.messages,
          [message.channel_id]: channelMessages.map((m) =>
            m.id === message.id ? { ...m, ...message } : m
          ),
        },
      };
    });
  },

  deleteMessage: (messageId: number, channelId: number) => {
    set((state) => {
      const channelMessages = state.messages[channelId] || [];
      return {
        messages: {
          ...state.messages,
          [channelId]: channelMessages.map((m) =>
            m.id === messageId ? { ...m, content: '[Message deleted]', deleted_at: new Date().toISOString() } : m
          ),
        },
      };
    });
  },

  setEditingMessage: (messageId: number | null) => {
    set({ editingMessageId: messageId });
  },

  editMessage: (messageId: number, channelId: number, content: string) => {
    wsClient.editMessage(messageId, channelId, content);
  },

  removeMessage: (messageId: number, channelId: number) => {
    wsClient.deleteMessage(messageId, channelId);
  },

  addReaction: (messageId: number, channelId: number, emoji: string) => {
    wsClient.addReaction(messageId, channelId, emoji);
  },

  removeReaction: (messageId: number, channelId: number, emoji: string) => {
    wsClient.removeReaction(messageId, channelId, emoji);
  },

  setTypingUsers: (channelId: number, userIds: number[]) => {
    set((state) => ({
      typingUsers: {
        ...state.typingUsers,
        [channelId]: userIds,
      },
    }));
  },

  addTypingUser: (channelId: number, userId: number) => {
    set((state) => {
      const currentTyping = state.typingUsers[channelId] || [];
      if (currentTyping.includes(userId)) return state;

      return {
        typingUsers: {
          ...state.typingUsers,
          [channelId]: [...currentTyping, userId],
        },
      };
    });
  },

  removeTypingUser: (channelId: number, userId: number) => {
    set((state) => {
      const currentTyping = state.typingUsers[channelId] || [];
      return {
        typingUsers: {
          ...state.typingUsers,
          [channelId]: currentTyping.filter((id) => id !== userId),
        },
      };
    });
  },

  setUserPresence: (userId: number, isOnline: boolean) => {
    set((state) => {
      if (isOnline) {
        return {
          onlineUsers: [...new Set([...state.onlineUsers, userId])],
        };
      } else {
        return {
          onlineUsers: state.onlineUsers.filter((id) => id !== userId),
        };
      }
    });
  },

  // DM actions
  fetchDMConversations: async () => {
    try {
      const data = await apiClient.getDMConversations();
      set({ dmConversations: data.conversations });
    } catch (error) {
      console.error('Failed to fetch DM conversations:', error);
    }
  },

  setCurrentDMUser: (userId: number | null) => {
    set({ currentDMUserId: userId, currentChannelId: null });
    if (userId !== null) {
      get().fetchDMMessages(userId);
    }
  },

  fetchDMMessages: async (userId: number) => {
    try {
      const data = await apiClient.getDMMessages(userId);
      set((state) => ({
        dmMessages: {
          ...state.dmMessages,
          [userId]: data.messages,
        },
      }));
    } catch (error) {
      console.error('Failed to fetch DM messages:', error);
    }
  },

  sendDM: (userId: number, content: string) => {
    wsClient.sendDM(userId, content);
  },

  addDMMessage: (message: DMMessage) => {
    set((state) => {
      const otherUserId = message.sender_id === useAuthStore.getState().user?.id
        ? message.recipient_id
        : message.sender_id;
      const userMessages = state.dmMessages[otherUserId] || [];
      return {
        dmMessages: {
          ...state.dmMessages,
          [otherUserId]: [...userMessages, message],
        },
      };
    });
  },

  updateDMMessage: (message: DMMessage) => {
    set((state) => {
      const otherUserId = message.sender_id === useAuthStore.getState().user?.id
        ? message.recipient_id
        : message.sender_id;
      const userMessages = state.dmMessages[otherUserId] || [];
      return {
        dmMessages: {
          ...state.dmMessages,
          [otherUserId]: userMessages.map((m) =>
            m.id === message.id ? { ...m, ...message } : m
          ),
        },
      };
    });
  },

  fetchUnreadDMCount: async () => {
    try {
      const data = await apiClient.getUnreadDMCount();
      set({ unreadDMCount: data.unreadCount });
    } catch (error) {
      console.error('Failed to fetch unread DM count:', error);
    }
  },

  editDM: (messageId: number, recipientId: number, content: string) => {
    wsClient.editDM(messageId, recipientId, content);
  },

  removeDM: (messageId: number, recipientId: number) => {
    wsClient.deleteDM(messageId, recipientId);
  },

  deleteDM: (messageId: number, userId: number) => {
    set((state) => {
      const userMessages = state.dmMessages[userId] || [];
      return {
        dmMessages: {
          ...state.dmMessages,
          [userId]: userMessages.map((m) =>
            m.id === messageId ? { ...m, content: '[Message deleted]', deleted_at: new Date().toISOString() } : m
          ),
        },
      };
    });
  },

  addDMReaction: (messageId: number, recipientId: number, emoji: string) => {
    wsClient.addDMReaction(messageId, recipientId, emoji);
  },

  removeDMReaction: (messageId: number, recipientId: number, emoji: string) => {
    wsClient.removeDMReaction(messageId, recipientId, emoji);
  },
}));
