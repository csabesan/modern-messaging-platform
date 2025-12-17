interface TypingIndicatorProps {
  typingUserIds: number[];
  currentUserId: number;
}

export const TypingIndicator = ({ typingUserIds, currentUserId }: TypingIndicatorProps): JSX.Element | null => {
  const otherUsersTyping = typingUserIds.filter(id => id !== currentUserId);

  if (otherUsersTyping.length === 0) {
    return null;
  }

  return (
    <div className="px-4 py-2 text-sm text-gray-500 italic">
      {otherUsersTyping.length === 1 && 'Someone is typing...'}
      {otherUsersTyping.length === 2 && '2 people are typing...'}
      {otherUsersTyping.length > 2 && `${otherUsersTyping.length} people are typing...`}
    </div>
  );
};
