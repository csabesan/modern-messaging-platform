import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore, useChannelStore } from '../store';
import { useWebSocket } from '../hooks/useWebSocket';
import { CreateChannelModal } from '../components/CreateChannelModal';
import { MessageList } from '../components/MessageList';
import { MessageInput } from '../components/MessageInput';
import { TypingIndicator } from '../components/TypingIndicator';
import { DMList } from '../components/DMList';
import { NewDMModal } from '../components/NewDMModal';
import { apiClient } from '../api/client';

export const ChatPage = (): JSX.Element => {
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showNewDMModal, setShowNewDMModal] = useState(false);
  const navigate = useNavigate();

  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);

  const {
    channels,
    allChannels,
    myChannelIds,
    currentChannelId,
    messages,
    typingUsers,
    dmConversations,
    currentDMUserId,
    dmMessages,
    unreadDMCount,
    fetchChannels,
    fetchAllChannels,
    fetchDMConversations,
    fetchUnreadDMCount,
    createChannel,
    joinChannel,
    setCurrentChannel,
    setCurrentDMUser,
    sendMessage,
    sendDM,
  } = useChannelStore();

  useWebSocket();

  useEffect(() => {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    fetchChannels();
    fetchAllChannels();
    fetchDMConversations();
    fetchUnreadDMCount();
  }, [isAuthenticated, navigate, fetchChannels, fetchAllChannels, fetchDMConversations, fetchUnreadDMCount]);

  const handleLogout = (): void => {
    logout();
    navigate('/login');
  };

  const handleCreateChannel = async (name: string): Promise<void> => {
    await createChannel(name);
    await fetchChannels();
    await fetchAllChannels();
  };

  const handleJoinChannel = async (channelId: number): Promise<void> => {
    await joinChannel(channelId);
    setCurrentChannel(channelId);
  };

  const handleSelectDMUser = (userId: number): void => {
    setCurrentDMUser(userId);
  };

  const currentMessages = currentChannelId ? messages[currentChannelId] || [] : [];
  const currentTypingUsers = currentChannelId ? typingUsers[currentChannelId] || [] : [];
  const currentDMMessages = currentDMUserId ? dmMessages[currentDMUserId] || [] : [];

  // Separate channels into joined and available to join
  const availableChannels = allChannels.filter(c => !myChannelIds.has(c.id));
  
  // Get current DM user info
  const currentDMConversation = dmConversations.find(c => c.user_id === currentDMUserId);

  return (
    <div className="flex h-screen bg-background">
      {/* Sidebar */}
      <div className="w-64 bg-background border-r border-border flex flex-col">
        <div className="px-4 py-4 border-b border-border">
          <h1 className="text-base font-semibold text-foreground tracking-tight">Messages</h1>
          <p className="text-xs text-muted-foreground mt-0.5 truncate">{user?.email}</p>
        </div>

        <div className="flex-1 overflow-y-auto">
          <div className="px-3 py-3">
            <button
              onClick={() => setShowCreateModal(true)}
              className="w-full px-3 py-2 bg-primary text-accent-foreground text-sm font-medium rounded-md hover:bg-primary-hover transition-colors"
            >
              New Channel
            </button>
          </div>

          <div className="px-3 pb-3">
            <h2 className="text-xs font-medium text-muted-foreground px-2 mb-2">
              Channels
            </h2>
            {channels.length === 0 ? (
              <p className="text-xs text-muted-foreground px-2">No channels yet</p>
            ) : (
              <div className="space-y-0.5">
                {channels.map((channel) => (
                  <button
                    key={channel.id}
                    onClick={() => setCurrentChannel(channel.id)}
                    className={`w-full text-left px-3 py-2 rounded-md text-sm transition-colors ${
                      currentChannelId === channel.id
                        ? 'bg-muted font-medium text-foreground'
                        : 'text-foreground/80 hover:bg-muted/50'
                    }`}
                  >
                    {channel.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          {availableChannels.length > 0 && (
            <div className="px-3 pb-3 border-t border-border pt-3">
              <h2 className="text-xs font-medium text-muted-foreground px-2 mb-2">
                Discover
              </h2>
              <div className="space-y-0.5">
                {availableChannels.map((channel) => (
                  <button
                    key={channel.id}
                    onClick={() => handleJoinChannel(channel.id)}
                    className="w-full text-left px-3 py-2 rounded-md transition-colors text-muted-foreground hover:bg-muted/50 text-sm flex items-center justify-between group"
                  >
                    <span>{channel.name}</span>
                    <span className="text-xs opacity-0 group-hover:opacity-100 transition-opacity">Join</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Direct Messages Section */}
          <div className="px-3 pb-3 border-t border-border pt-3">
            <div className="flex items-center justify-between px-2 mb-2">
              <h2 className="text-xs font-medium text-muted-foreground flex items-center gap-2">
                Direct
                {unreadDMCount > 0 && (
                  <span className="bg-foreground text-background text-xs px-1.5 py-0.5 rounded-sm font-medium">
                    {unreadDMCount}
                  </span>
                )}
              </h2>
              <button
                onClick={() => setShowNewDMModal(true)}
                className="text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                New
              </button>
            </div>
            <DMList
              conversations={dmConversations}
              currentUserId={currentDMUserId}
              onSelect={handleSelectDMUser}
            />
          </div>
        </div>

        <div className="px-4 py-3 border-t border-border">
          <button
            onClick={handleLogout}
            className="w-full px-3 py-2 text-muted-foreground text-sm hover:text-foreground hover:bg-muted/50 rounded-md transition-colors"
          >
            Sign out
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col">
        {currentChannelId ? (
          <>
            <div className="bg-background border-b border-border px-6 py-4">
              <h2 className="text-base font-semibold text-foreground tracking-tight">
                {channels.find((c) => c.id === currentChannelId)?.name}
              </h2>
            </div>

            <MessageList 
              messages={currentMessages} 
              currentUserId={user?.id || 0}
              channelId={currentChannelId}
            />

            <TypingIndicator typingUserIds={currentTypingUsers} currentUserId={user?.id || 0} />

            <MessageInput
              channelId={currentChannelId}
              onSend={async (content, file) => {
                if (file) {
                  // Use REST API to send message and upload file
                  const { message } = await apiClient.sendMessage(currentChannelId, content);
                  await apiClient.uploadMessageAttachment(message.id, file);
                } else {
                  // Use WebSocket for text-only messages
                  sendMessage(currentChannelId, content);
                }
              }}
            />
          </>
        ) : currentDMUserId ? (
          <>
            <div className="bg-background border-b border-border px-6 py-4">
              <h2 className="text-base font-semibold text-foreground tracking-tight">
                {currentDMConversation?.user_email.split('@')[0] || currentDMMessages.find(m => m.sender_id === currentDMUserId)?.sender_email?.split('@')[0] || `User ${currentDMUserId}`}
              </h2>
            </div>

            <MessageList 
              messages={currentDMMessages.map(dm => ({
                id: dm.id,
                channel_id: 0,
                user_id: dm.sender_id,
                content: dm.content,
                created_at: dm.created_at,
                edited_at: dm.edited_at,
                deleted_at: dm.deleted_at,
                userEmail: dm.sender_email,
                attachments: dm.attachments,
              }))} 
              currentUserId={user?.id || 0}
              isDM={true}
              dmRecipientId={currentDMUserId}
            />

            <MessageInput
              channelId={currentDMUserId}
              onSend={async (content, file) => {
                if (file) {
                  // Use REST API to send DM and upload file
                  const { message } = await apiClient.sendDM(currentDMUserId, content);
                  await apiClient.uploadDMAttachment(message.id, file);
                  // WebSocket will broadcast the updated message with attachment
                } else {
                  // Use WebSocket for text-only messages
                  sendDM(currentDMUserId, content);
                }
              }}
              placeholder="Send a direct message..."
            />
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center max-w-sm">
              <h2 className="text-lg font-semibold text-foreground mb-2">No conversation selected</h2>
              <p className="text-sm text-muted-foreground">Choose a channel or direct message to start</p>
            </div>
          </div>
        )}
      </div>

      {showCreateModal && (
        <CreateChannelModal
          onClose={() => setShowCreateModal(false)}
          onCreate={handleCreateChannel}
        />
      )}

      {showNewDMModal && (
        <NewDMModal
          onClose={() => setShowNewDMModal(false)}
          onSelect={(userId) => {
            handleSelectDMUser(userId);
            setShowNewDMModal(false);
          }}
        />
      )}
    </div>
  );
};
