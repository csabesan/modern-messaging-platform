export interface User {
    id: number;
    email: string;
    role: 'user' | 'admin';
    created_at: Date;
}
export interface Channel {
    id: number;
    name: string;
    owner_id: number;
    created_at: Date;
}
export interface Message {
    id: number;
    channel_id: number;
    user_id: number;
    content: string;
    created_at: Date;
}
export interface ChannelMember {
    user_id: number;
    channel_id: number;
    role: 'owner' | 'member';
    joined_at: Date;
}
//# sourceMappingURL=index.d.ts.map