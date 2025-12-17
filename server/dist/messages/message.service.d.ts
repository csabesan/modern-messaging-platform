export interface Message {
    id: number;
    channel_id: number;
    user_id: number;
    content: string;
    created_at: Date;
    user_email?: string;
}
export interface PaginatedMessages {
    messages: Message[];
    nextCursor: string | null;
    hasMore: boolean;
}
export declare class MessageService {
    createMessage(channelId: number, userId: number, content: string): Promise<Message>;
    getMessages(channelId: number, cursor?: string, limit?: number): Promise<PaginatedMessages>;
    getMessageById(messageId: number): Promise<Message | null>;
}
export declare const messageService: MessageService;
//# sourceMappingURL=message.service.d.ts.map