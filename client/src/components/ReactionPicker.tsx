import React, { useState, useRef, useEffect } from 'react';

interface ReactionPickerProps {
  onSelect: (emoji: string) => void;
  onClose: () => void;
  position?: { top: number; left: number };
}

const ALLOWED_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🎉'];

export const ReactionPicker: React.FC<ReactionPickerProps> = ({
  onSelect,
  onClose,
  position,
}) => {
  const pickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(event.target as Node)) {
        onClose();
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [onClose]);

  return (
    <div
      ref={pickerRef}
      className="absolute z-50 bg-background rounded-md shadow-lg border border-border p-1.5"
      style={position ? { top: position.top, left: position.left } : undefined}
    >
      <div className="flex gap-0.5">
        {ALLOWED_EMOJIS.map((emoji) => (
          <button
            key={emoji}
            onClick={() => {
              onSelect(emoji);
              onClose();
            }}
            className="text-lg p-2 hover:bg-muted rounded-sm transition-colors"
            title={`React with ${emoji}`}
          >
            {emoji}
          </button>
        ))}
      </div>
    </div>
  );
};

interface MessageReactionsProps {
  reactions: Record<string, { count: number; users: string[]; hasReacted: boolean }>;
  onAddReaction: (emoji: string) => void;
  onRemoveReaction: (emoji: string) => void;
}

export const MessageReactions: React.FC<MessageReactionsProps> = ({
  reactions,
  onAddReaction,
  onRemoveReaction,
}) => {
  const [showPicker, setShowPicker] = useState(false);

  const reactionEntries = Object.entries(reactions).filter(([_, data]) => data.count > 0);

  return (
    <div className="flex flex-wrap gap-1 mt-2 items-center relative">
      {reactionEntries.map(([emoji, data]) => (
        <button
          key={emoji}
          onClick={() => data.hasReacted ? onRemoveReaction(emoji) : onAddReaction(emoji)}
          className={`
            flex items-center gap-1 px-2 py-0.5 rounded-sm text-sm transition-colors
            ${data.hasReacted
              ? 'bg-muted border border-accent'
              : 'bg-muted/50 border border-border hover:border-accent/50'
            }
          `}
          title={data.users.join(', ')}
        >
          <span>{emoji}</span>
          <span className="text-xs text-muted-foreground">{data.count}</span>
        </button>
      ))}
      
      <div className="relative">
        <button
          onClick={() => setShowPicker(!showPicker)}
          className="p-1 rounded-sm hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
          title="Add reaction"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.828 14.828a4 4 0 01-5.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </button>
        
        {showPicker && (
          <div className="absolute bottom-full left-0 mb-1">
            <ReactionPicker
              onSelect={onAddReaction}
              onClose={() => setShowPicker(false)}
            />
          </div>
        )}
      </div>
    </div>
  );
};
