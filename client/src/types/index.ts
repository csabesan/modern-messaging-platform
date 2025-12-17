export interface User {
  id: number;
  email: string;
  role: 'user' | 'admin';
  created_at: string;
}

export interface Channel {
  id: number;
  name: string;
  owner_id: number;
  created_at: string;
}

export interface Message {
  id: number;
  channel_id: number;
  user_id: number;
  content: string;
  created_at: string;
  userEmail?: string;
}

export interface AuthResponse {
  user: User;
  token: string;
}

export interface PaginatedMessages {
  messages: Message[];
  nextCursor: string | null;
  hasMore: boolean;
}
