interface DMConversation {
  user_id: number;
  user_email: string;
  last_message: string;
  last_message_at: string;
  unread_count: number;
}

interface DMListProps {
  conversations: DMConversation[];
  currentUserId: number | null;
  onSelect: (userId: number) => void;
}

export const DMList = ({ conversations, currentUserId, onSelect }: DMListProps): JSX.Element => {
  if (conversations.length === 0) {
    return <p className="text-sm text-gray-500 px-2">No conversations yet</p>;
  }

  const formatTime = (dateString: string): string => {
    const date = new Date(dateString);
    const now = new Date();
    const diffDays = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24));

    if (diffDays === 0) {
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } else if (diffDays === 1) {
      return 'Yesterday';
    } else if (diffDays < 7) {
      return date.toLocaleDateString([], { weekday: 'short' });
    }
    return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
  };

  return (
    <div className="space-y-0.5">
      {conversations.map((conv) => (
        <button
          key={conv.user_id}
          onClick={() => onSelect(conv.user_id)}
          className={`w-full text-left px-3 py-2.5 rounded-md transition-colors ${
            currentUserId === conv.user_id
              ? 'bg-muted'
              : 'hover:bg-muted/50'
          }`}
        >
          <div className="flex items-center justify-between mb-1">
            <span className={`font-medium text-sm truncate ${
              currentUserId === conv.user_id ? 'text-foreground' : 'text-foreground/90'
            }`}>
              {conv.user_email.split('@')[0]}
            </span>
            {conv.unread_count > 0 && (
              <span className="bg-foreground text-background text-xs px-1.5 py-0.5 rounded-sm font-medium">
                {conv.unread_count}
              </span>
            )}
          </div>
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground truncate max-w-[140px]">
              {conv.last_message}
            </span>
            <span className="text-xs text-muted-foreground/60">
              {formatTime(conv.last_message_at)}
            </span>
          </div>
        </button>
      ))}
    </div>
  );
};
