import { useState, useRef, useEffect, useCallback } from 'react';
import { Message } from '../websocket/client';
import { useChannelStore } from '../store';
import { MessageReactions } from './ReactionPicker';
import { apiClient } from '../api/client';

interface Attachment {
  id: number;
  filename: string;
  original_name: string;
  mime_type: string;
  size: number;
  url: string;
}

interface MessageReaction {
  emoji: string;
  count: number;
  users: string[];
  hasReacted: boolean;
}

interface MessageListProps {
  messages: Message[];
  currentUserId: number;
  channelId?: number;
  isDM?: boolean;
  dmRecipientId?: number;
}

export const MessageList = ({ 
  messages, 
  currentUserId, 
  channelId,
  isDM = false,
  dmRecipientId
}: MessageListProps): JSX.Element => {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editContent, setEditContent] = useState('');
  const [hoveredId, setHoveredId] = useState<number | null>(null);
  const [reactions, setReactions] = useState<Record<number, Record<string, MessageReaction>>>({});
  const editInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const { 
    editMessage, 
    removeMessage, 
    addReaction, 
    removeReaction,
    editDM,
    removeDM,
    addDMReaction,
    removeDMReaction
  } = useChannelStore();

  // Fetch reactions for visible messages
  const fetchReactions = useCallback(async () => {
    if (messages.length === 0) return;
    
    const messageIds = messages.map(m => m.id);
    try {
      // Use different endpoint for DMs vs channels
      const response = isDM 
        ? await apiClient.getDMReactionsBatch(messageIds)
        : await apiClient.getReactionsBatch(messageIds);
      
      // Transform response into our reactions state format
      const reactionsMap: Record<number, Record<string, MessageReaction>> = {};
      
      for (const [messageId, reactionList] of Object.entries(response)) {
        const msgReactions: Record<string, MessageReaction> = {};
        for (const r of reactionList as any[]) {
          msgReactions[r.emoji] = {
            emoji: r.emoji,
            count: r.count,
            users: r.users.map((u: any) => u.email || `User ${u.id}`),
            hasReacted: r.hasReacted,
          };
        }
        reactionsMap[parseInt(messageId)] = msgReactions;
      }
      
      setReactions(reactionsMap);
    } catch (error) {
      console.error('Failed to fetch reactions:', error);
    }
  }, [messages, currentUserId, isDM]);

  useEffect(() => {
    fetchReactions();
  }, [fetchReactions]);

  // Listen for DM reaction changes from WebSocket
  useEffect(() => {
    if (!isDM) return;
    
    const handleReactionChange = () => {
      fetchReactions();
    };
    
    window.addEventListener('dm-reaction-changed', handleReactionChange);
    return () => {
      window.removeEventListener('dm-reaction-changed', handleReactionChange);
    };
  }, [isDM, fetchReactions]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    if (editingId && editInputRef.current) {
      editInputRef.current.focus();
    }
  }, [editingId]);

  const handleStartEdit = (message: Message): void => {
    setEditingId(message.id);
    setEditContent(message.content);
  };

  const handleCancelEdit = (): void => {
    setEditingId(null);
    setEditContent('');
  };

  const handleSaveEdit = (messageId: number): void => {
    if (editContent.trim()) {
      if (isDM && dmRecipientId) {
        editDM(messageId, dmRecipientId, editContent.trim());
      } else if (channelId) {
        editMessage(messageId, channelId, editContent.trim());
      }
    }
    setEditingId(null);
    setEditContent('');
  };

  const handleDelete = (messageId: number): void => {
    if (isDM && dmRecipientId) {
      removeDM(messageId, dmRecipientId);
    } else if (channelId) {
      removeMessage(messageId, channelId);
    }
  };

  const handleAddReaction = async (messageId: number, emoji: string): Promise<void> => {
    if (isDM && dmRecipientId) {
      // Use WebSocket for DM reactions
      addDMReaction(messageId, dmRecipientId, emoji);
      // Optimistically update UI
      setReactions(prev => {
        const msgReactions = prev[messageId] || {};
        const existing = msgReactions[emoji] || { emoji, count: 0, users: [], hasReacted: false };
        if (existing.hasReacted) return prev; // Already reacted
        return {
          ...prev,
          [messageId]: {
            ...msgReactions,
            [emoji]: {
              ...existing,
              count: existing.count + 1,
              hasReacted: true,
            }
          }
        };
      });
    } else if (channelId) {
      addReaction(messageId, channelId, emoji);
      // Optimistically update UI
      setReactions(prev => {
        const msgReactions = prev[messageId] || {};
        const existing = msgReactions[emoji] || { emoji, count: 0, users: [], hasReacted: false };
        if (existing.hasReacted) return prev; // Already reacted
        return {
          ...prev,
          [messageId]: {
            ...msgReactions,
            [emoji]: {
              ...existing,
              count: existing.count + 1,
              hasReacted: true,
            }
          }
        };
      });
    }
  };

  const handleRemoveReaction = async (messageId: number, emoji: string): Promise<void> => {
    if (isDM && dmRecipientId) {
      // Use WebSocket for DM reactions
      removeDMReaction(messageId, dmRecipientId, emoji);
      // Optimistically update UI
      setReactions(prev => {
        const msgReactions = prev[messageId] || {};
        const existing = msgReactions[emoji];
        if (!existing || !existing.hasReacted) return prev;
        return {
          ...prev,
          [messageId]: {
            ...msgReactions,
            [emoji]: {
              ...existing,
              count: Math.max(0, existing.count - 1),
              hasReacted: false,
            }
          }
        };
      });
    } else if (channelId) {
      removeReaction(messageId, channelId, emoji);
      // Optimistically update UI
      setReactions(prev => {
        const msgReactions = prev[messageId] || {};
        const existing = msgReactions[emoji];
        if (!existing || !existing.hasReacted) return prev;
        return {
          ...prev,
          [messageId]: {
            ...msgReactions,
            [emoji]: {
              ...existing,
              count: Math.max(0, existing.count - 1),
              hasReacted: false,
            }
          }
        };
      });
    }
  };

  return (
    <div className="flex-1 overflow-y-auto px-6 py-4">
      <div className="max-w-3xl mx-auto space-y-3">
        {messages.length === 0 ? (
          <div className="text-center text-muted-foreground text-sm mt-8">
            No messages yet
          </div>
        ) : (
          messages.map((message) => {
          const isOwnMessage = message.user_id === currentUserId;
          const isDeleted = !!message.deleted_at;
          const isEdited = !!message.edited_at && !isDeleted;
          const isEditing = editingId === message.id;

          return (
            <div
              key={message.id}
              className={`flex ${isOwnMessage ? 'justify-end' : 'justify-start'}`}
              onMouseEnter={() => setHoveredId(message.id)}
              onMouseLeave={() => setHoveredId(null)}
            >
              <div className="relative group" style={{ maxWidth: '70%' }}>
                <div
                  className={`message-bubble ${
                    isOwnMessage
                      ? isDeleted 
                        ? 'bg-muted/50 text-muted-foreground italic'
                        : 'message-own'
                      : isDeleted
                        ? 'bg-muted/50 text-muted-foreground italic'
                        : 'message-other'
                  }`}
                >
                  {!isOwnMessage && !isDM && (
                    <div className="text-xs font-medium mb-1.5 opacity-60">
                      {message.userEmail?.split('@')[0] || `User ${message.user_id}`}
                    </div>
                  )}
                  
                  {/* Display attachments */}
                  {(message as any).attachments && (message as any).attachments.length > 0 && (
                    <div className="mb-2 space-y-1">
                      {(message as any).attachments.map((att: Attachment) => (
                        <div key={att.id}>
                          {att.mime_type.startsWith('image/') ? (
                            <a href={att.url} target="_blank" rel="noopener noreferrer">
                              <img 
                                src={att.url} 
                                alt={att.original_name}
                                className="max-w-full max-h-64 rounded cursor-pointer hover:opacity-90"
                                loading="lazy"
                              />
                            </a>
                          ) : (
                            <a 
                              href={att.url} 
                              download={att.original_name}
                              className="flex items-center gap-2 text-sm hover:underline"
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                              </svg>
                              {att.original_name}
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                  
                  {isEditing ? (
                    <div className="flex items-center gap-2">
                      <input
                        ref={editInputRef}
                        type="text"
                        value={editContent}
                        onChange={(e) => setEditContent(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleSaveEdit(message.id);
                          if (e.key === 'Escape') handleCancelEdit();
                        }}
                        className="flex-1 px-2 py-1 rounded-md bg-input text-foreground text-sm border-0 focus:outline-none focus:ring-1 focus:ring-accent"
                      />
                      <button
                        onClick={() => handleSaveEdit(message.id)}
                        className="text-xs hover:opacity-70"
                      >
                        ✓
                      </button>
                      <button
                        onClick={handleCancelEdit}
                        className="text-xs hover:opacity-70"
                      >
                        ✕
                      </button>
                    </div>
                  ) : (
                    <div className="break-words leading-relaxed">{message.content}</div>
                  )}

                  <div className={`text-xs mt-1.5 flex items-center gap-1.5 ${
                    isOwnMessage ? 'opacity-60' : 'text-muted-foreground'
                  }`}>
                    {new Date(message.created_at).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                    {isEdited && <span className="opacity-60">edited</span>}
                  </div>

                  {/* Reactions Display */}
                  {!isDeleted && (
                    <MessageReactions
                      reactions={reactions[message.id] || {}}
                      onAddReaction={(emoji) => handleAddReaction(message.id, emoji)}
                      onRemoveReaction={(emoji) => handleRemoveReaction(message.id, emoji)}
                    />
                  )}
                </div>

                {/* Edit/Delete buttons */}
                {isOwnMessage && !isDeleted && hoveredId === message.id && !isEditing && (
                  <div className={`absolute -top-1 ${isOwnMessage ? 'left-0 -translate-x-full pr-2' : 'right-0 translate-x-full pl-2'} flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity`}>
                    <button
                      onClick={() => handleStartEdit(message)}
                      className="p-1.5 rounded-md bg-background border border-border hover:bg-muted text-xs transition-colors"
                      title="Edit"
                    >
                      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                      </svg>
                    </button>
                    <button
                      onClick={() => handleDelete(message.id)}
                      className="p-1.5 rounded-md bg-background border border-border hover:bg-muted hover:text-red-600 text-xs transition-colors"
                      title="Delete"
                    >
                      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })
      )}
        <div ref={messagesEndRef} />
      </div>
    </div>
  );
};
