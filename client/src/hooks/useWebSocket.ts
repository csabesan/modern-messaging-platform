import { useEffect } from 'react';
import { wsClient } from '../websocket/client';
import { useChannelStore } from '../store';

export const useWebSocket = (): void => {
  const addMessage = useChannelStore((state) => state.addMessage);
  const updateMessage = useChannelStore((state) => state.updateMessage);
  const deleteMessage = useChannelStore((state) => state.deleteMessage);
  const addTypingUser = useChannelStore((state) => state.addTypingUser);
  const removeTypingUser = useChannelStore((state) => state.removeTypingUser);
  const setUserPresence = useChannelStore((state) => state.setUserPresence);
  const addDMMessage = useChannelStore((state) => state.addDMMessage);
  const updateDMMessage = useChannelStore((state) => state.updateDMMessage);
  const fetchDMConversations = useChannelStore((state) => state.fetchDMConversations);
  const fetchUnreadDMCount = useChannelStore((state) => state.fetchUnreadDMCount);

  useEffect(() => {
    // Message events
    const handleNewMessage = (message: Parameters<typeof addMessage>[0]): void => {
      addMessage(message);
    };

    const handleMessageEdited = (message: Parameters<typeof updateMessage>[0] & { channelId: number }): void => {
      updateMessage({ ...message, channel_id: message.channelId });
    };

    const handleMessageDeleted = (message: Parameters<typeof updateMessage>[0] & { channelId: number }): void => {
      deleteMessage(message.id, message.channelId);
    };

    // Typing events
    const handleTypingStart = (data: { userId: number; channelId: number }): void => {
      addTypingUser(data.channelId, data.userId);
    };

    const handleTypingStop = (data: { userId: number; channelId: number }): void => {
      removeTypingUser(data.channelId, data.userId);
    };

    // Presence events
    const handleUserPresence = (data: { userId: number; isOnline: boolean }): void => {
      setUserPresence(data.userId, data.isOnline);
    };

    // DM events
    const handleDMSent = (message: Parameters<typeof addDMMessage>[0]): void => {
      addDMMessage(message);
      fetchDMConversations();
    };

    const handleNewDM = (message: Parameters<typeof addDMMessage>[0]): void => {
      addDMMessage(message);
      fetchDMConversations();
      fetchUnreadDMCount();
    };

    const handleDMUpdated = (message: Parameters<typeof updateDMMessage>[0]): void => {
      updateDMMessage(message);
    };

    const handleDMEdited = (message: Parameters<typeof updateDMMessage>[0]): void => {
      updateDMMessage(message);
    };

    const handleDMDeleted = (message: Parameters<typeof updateDMMessage>[0]): void => {
      updateDMMessage({ ...message, content: '[Message deleted]' });
    };

    // Reaction events
    const handleReactionAdded = (data: { messageId: number; channelId: number; userId: number; emoji: string }): void => {
      // Reactions are fetched separately, but we could trigger a refetch here
      console.log('Reaction added:', data);
    };

    const handleReactionRemoved = (data: { messageId: number; channelId: number; userId: number; emoji: string }): void => {
      // Reactions are fetched separately, but we could trigger a refetch here
      console.log('Reaction removed:', data);
    };

    const handleDMReactionAdded = (data: { dmId: number; userId: number; userEmail: string; emoji: string }): void => {
      // Trigger refetch of DM reactions by dispatching a custom event
      console.log('DM Reaction added:', data);
      window.dispatchEvent(new CustomEvent('dm-reaction-changed', { detail: data }));
    };

    const handleDMReactionRemoved = (data: { dmId: number; userId: number; emoji: string }): void => {
      // Trigger refetch of DM reactions by dispatching a custom event
      console.log('DM Reaction removed:', data);
      window.dispatchEvent(new CustomEvent('dm-reaction-changed', { detail: data }));
    };

    // Error events
    const handleError = (error: { message: string }): void => {
      console.error('WebSocket error:', error);
    };

    // Register event listeners
    wsClient.on('new_message', handleNewMessage);
    wsClient.on('message_edited', handleMessageEdited);
    wsClient.on('message_deleted', handleMessageDeleted);
    wsClient.on('typing_start', handleTypingStart);
    wsClient.on('typing_stop', handleTypingStop);
    wsClient.on('user_presence', handleUserPresence);
    wsClient.on('dm_sent', handleDMSent);
    wsClient.on('new_dm', handleNewDM);
    wsClient.on('dm_updated', handleDMUpdated);
    wsClient.on('dm_edited', handleDMEdited);
    wsClient.on('dm_deleted', handleDMDeleted);
    wsClient.on('reaction_added', handleReactionAdded);
    wsClient.on('reaction_removed', handleReactionRemoved);
    wsClient.on('dm_reaction_added', handleDMReactionAdded);
    wsClient.on('dm_reaction_removed', handleDMReactionRemoved);
    wsClient.on('error', handleError);

    // Cleanup
    return () => {
      wsClient.off('new_message', handleNewMessage);
      wsClient.off('message_edited', handleMessageEdited);
      wsClient.off('message_deleted', handleMessageDeleted);
      wsClient.off('typing_start', handleTypingStart);
      wsClient.off('typing_stop', handleTypingStop);
      wsClient.off('user_presence', handleUserPresence);
      wsClient.off('dm_sent', handleDMSent);
      wsClient.off('new_dm', handleNewDM);
      wsClient.off('dm_updated', handleDMUpdated);
      wsClient.off('dm_edited', handleDMEdited);
      wsClient.off('dm_deleted', handleDMDeleted);
      wsClient.off('reaction_added', handleReactionAdded);
      wsClient.off('reaction_removed', handleReactionRemoved);
      wsClient.off('dm_reaction_added', handleDMReactionAdded);
      wsClient.off('dm_reaction_removed', handleDMReactionRemoved);
      wsClient.off('error', handleError);
    };
  }, [addMessage, updateMessage, deleteMessage, addTypingUser, removeTypingUser, setUserPresence, addDMMessage, updateDMMessage, fetchDMConversations, fetchUnreadDMCount]);
};
