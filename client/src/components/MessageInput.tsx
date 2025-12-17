import { useState, FormEvent, useRef, useEffect } from 'react';
import { wsClient } from '../websocket/client';
import { FileUploadButton, FilePreview } from './FileUpload';

interface MessageInputProps {
  channelId: number;
  onSend: (content: string, file?: File | null) => void;
  placeholder?: string;
}

export const MessageInput = ({ channelId, onSend, placeholder = 'Type a message...' }: MessageInputProps): JSX.Element => {
  const [message, setMessage] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const handleTyping = (value: string): void => {
    setMessage(value);

    if (value.trim() && !isTyping) {
      setIsTyping(true);
      wsClient.startTyping(channelId);
    }

    // Clear existing timeout
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    // Set new timeout to stop typing indicator
    typingTimeoutRef.current = setTimeout(() => {
      if (isTyping) {
        setIsTyping(false);
        wsClient.stopTyping(channelId);
      }
    }, 2000);
  };

  const handleSubmit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    if (!message.trim() && !selectedFile) return;

    // Send message with file
    if (message.trim() || selectedFile) {
      const messageContent = message.trim() || '';
      const fileToSend = selectedFile;
      
      // Clear input immediately for better UX
      setMessage('');
      
      // Wait for send to complete before clearing file
      try {
        await onSend(messageContent, fileToSend);
        // Only clear file after successful send
        setSelectedFile(null);
      } catch (error) {
        console.error('Failed to send message:', error);
        // Keep the file if send failed so user can retry
      }
    }

    // Stop typing indicator
    if (isTyping) {
      setIsTyping(false);
      wsClient.stopTyping(channelId);
    }

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }
  };

  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
      if (isTyping) {
        wsClient.stopTyping(channelId);
      }
    };
  }, [channelId, isTyping]);

  return (
    <form onSubmit={handleSubmit} className="border-t border-border bg-background px-4 py-3">
      {selectedFile && (
        <div className="mb-2">
          <FilePreview
            file={selectedFile}
            onRemove={() => setSelectedFile(null)}
          />
        </div>
      )}
      <div className="flex items-center gap-2">
        <FileUploadButton
          onFileSelect={setSelectedFile}
        />
        <input
          type="text"
          value={message}
          onChange={(e) => handleTyping(e.target.value)}
          placeholder={placeholder}
          className="flex-1 px-3 py-2 bg-input text-sm rounded-md border-0 focus:outline-none focus:ring-1 focus:ring-accent transition-shadow"
          maxLength={5000}
        />
        <button
          type="submit"
          disabled={!message.trim() && !selectedFile}
          className="px-4 py-2 bg-primary text-accent-foreground text-sm font-medium rounded-md hover:bg-primary-hover focus:outline-none focus:ring-1 focus:ring-accent disabled:opacity-40 disabled:cursor-not-allowed transition-all"
        >
          Send
        </button>
      </div>
    </form>
  );
};
