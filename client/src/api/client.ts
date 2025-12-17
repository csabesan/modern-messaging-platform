import axios, { AxiosInstance, InternalAxiosRequestConfig } from 'axios';

const API_BASE_URL = '/api';

class ApiClient {
  private client: AxiosInstance;
  private token: string | null = null;

  constructor() {
    this.client = axios.create({
      baseURL: API_BASE_URL,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    this.setupInterceptors();
  }

  private setupInterceptors(): void {
    // Request interceptor to add auth token
    this.client.interceptors.request.use(
      (config: InternalAxiosRequestConfig) => {
        if (this.token && config.headers) {
          config.headers.Authorization = `Bearer ${this.token}`;
        }
        return config;
      },
      (error) => Promise.reject(error)
    );

    // Response interceptor for error handling
    this.client.interceptors.response.use(
      (response) => response,
      (error) => {
        if (error.response?.status === 401) {
          // Token expired or invalid
          this.setToken(null);
          window.location.href = '/login';
        }
        return Promise.reject(error);
      }
    );
  }

  setToken(token: string | null): void {
    this.token = token;
  }

  getToken(): string | null {
    return this.token;
  }

  // Auth
  async register(email: string, password: string) {
    const response = await this.client.post('/auth/register', { email, password });
    return response.data;
  }

  async login(email: string, password: string) {
    const response = await this.client.post('/auth/login', { email, password });
    return response.data;
  }

  // Channels
  async getChannels() {
    const response = await this.client.get('/channels');
    return response.data;
  }

  async getAllChannels() {
    const response = await this.client.get('/channels/all');
    return response.data;
  }

  async createChannel(name: string) {
    const response = await this.client.post('/channels', { name });
    return response.data;
  }

  async joinChannel(channelId: number) {
    const response = await this.client.post(`/channels/${channelId}/join`);
    return response.data;
  }

  async leaveChannel(channelId: number) {
    const response = await this.client.post(`/channels/${channelId}/leave`);
    return response.data;
  }

  // Messages
  async getMessages(channelId: number, cursor?: string, limit: number = 50) {
    const params = new URLSearchParams();
    if (cursor) params.append('cursor', cursor);
    params.append('limit', limit.toString());

    const response = await this.client.get(
      `/channels/${channelId}/messages?${params.toString()}`
    );
    return response.data;
  }

  async sendMessage(channelId: number, content: string) {
    const response = await this.client.post(`/channels/${channelId}/messages`, { content });
    return response.data;
  }

  async editMessage(messageId: number, content: string) {
    const response = await this.client.put(`/channels/messages/${messageId}`, { content });
    return response.data;
  }

  async deleteMessage(messageId: number) {
    const response = await this.client.delete(`/channels/messages/${messageId}`);
    return response.data;
  }

  // Direct Messages
  async getDMConversations() {
    const response = await this.client.get('/dm/conversations');
    return response.data;
  }

  async getDMMessages(userId: number, cursor?: string, limit: number = 50) {
    const params = new URLSearchParams();
    if (cursor) params.append('cursor', cursor);
    params.append('limit', limit.toString());

    const response = await this.client.get(`/dm/${userId}?${params.toString()}`);
    return response.data;
  }

  async sendDM(userId: number, content: string) {
    const response = await this.client.post(`/dm/${userId}`, { content });
    return response.data;
  }

  async editDM(messageId: number, content: string) {
    const response = await this.client.put(`/dm/message/${messageId}`, { content });
    return response.data;
  }

  async deleteDM(messageId: number) {
    const response = await this.client.delete(`/dm/message/${messageId}`);
    return response.data;
  }

  async getUnreadDMCount() {
    const response = await this.client.get('/dm/unread');
    return response.data;
  }

  // Users (for DM recipient selection)
  async searchUsers(query: string) {
    const response = await this.client.get(`/auth/users?search=${encodeURIComponent(query)}`);
    return response.data;
  }

  // Reactions
  async addReaction(messageId: number, emoji: string) {
    const response = await this.client.post(`/reactions/messages/${messageId}`, { emoji });
    return response.data;
  }

  async removeReaction(messageId: number, emoji: string) {
    const response = await this.client.delete(`/reactions/messages/${messageId}`, {
      data: { emoji },
    });
    return response.data;
  }

  async getReactions(messageId: number) {
    const response = await this.client.get(`/reactions/messages/${messageId}`);
    return response.data;
  }

  async getReactionsBatch(messageIds: number[]) {
    const response = await this.client.get(`/reactions/messages/batch?messageIds=${messageIds.join(',')}`);
    return response.data;
  }

  async getAllowedEmojis() {
    const response = await this.client.get('/reactions/emojis');
    return response.data;
  }

  // DM Reactions
  async addDMReaction(messageId: number, emoji: string) {
    const response = await this.client.post(`/reactions/dm/${messageId}`, { emoji });
    return response.data;
  }

  async removeDMReaction(messageId: number, emoji: string) {
    const response = await this.client.delete(`/reactions/dm/${messageId}`, {
      data: { emoji },
    });
    return response.data;
  }

  async getDMReactionsBatch(messageIds: number[]) {
    const response = await this.client.get('/reactions/dms/batch', {
      params: { messageIds: messageIds.join(',') },
    });
    return response.data;
  }

  // Search
  async search(query: string, type?: 'messages' | 'channels' | 'users' | 'dms') {
    const params = new URLSearchParams();
    params.append('q', query);
    if (type) params.append('type', type);
    
    const response = await this.client.get(`/search?${params.toString()}`);
    return response.data;
  }

  async searchMessages(query: string, channelId?: number) {
    const params = new URLSearchParams();
    params.append('q', query);
    if (channelId) params.append('channelId', channelId.toString());
    
    const response = await this.client.get(`/search/messages?${params.toString()}`);
    return response.data;
  }

  // File Uploads
  async uploadMessageAttachment(messageId: number, file: File) {
    const formData = new FormData();
    formData.append('file', file);
    
    const response = await this.client.post(`/uploads/message/${messageId}`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  }

  async uploadDMAttachment(dmId: number, file: File) {
    const formData = new FormData();
    formData.append('file', file);
    
    const response = await this.client.post(`/uploads/dm/${dmId}`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  }

  async getMessageAttachments(messageId: number) {
    const response = await this.client.get(`/uploads/message/${messageId}`);
    return response.data;
  }

  async deleteAttachment(attachmentId: number) {
    const response = await this.client.delete(`/uploads/${attachmentId}`);
    return response.data;
  }
}

export const apiClient = new ApiClient();
