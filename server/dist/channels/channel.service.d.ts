export interface Channel {
    id: number;
    name: string;
    owner_id: number;
    created_at: Date;
}
export interface ChannelMember {
    user_id: number;
    channel_id: number;
    role: 'owner' | 'member';
    joined_at: Date;
}
export declare class ChannelService {
    createChannel(name: string, ownerId: number): Promise<Channel>;
    getChannelById(channelId: number): Promise<Channel | null>;
    getUserChannels(userId: number): Promise<Channel[]>;
    joinChannel(userId: number, channelId: number): Promise<void>;
    leaveChannel(userId: number, channelId: number): Promise<void>;
    isMember(userId: number, channelId: number): Promise<boolean>;
    getChannelMembers(channelId: number): Promise<number[]>;
}
export declare const channelService: ChannelService;
//# sourceMappingURL=channel.service.d.ts.map