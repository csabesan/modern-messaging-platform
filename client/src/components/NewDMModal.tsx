import { useState, useEffect } from 'react';
import { apiClient } from '../api/client';

interface User {
  id: number;
  email: string;
}

interface NewDMModalProps {
  onClose: () => void;
  onSelect: (userId: number) => void;
}

export const NewDMModal = ({ onClose, onSelect }: NewDMModalProps): JSX.Element => {
  const [search, setSearch] = useState('');
  const [users, setUsers] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    const searchUsers = async (): Promise<void> => {
      setIsLoading(true);
      try {
        const data = await apiClient.searchUsers(search);
        setUsers(data.users);
      } catch (error) {
        console.error('Failed to search users:', error);
      } finally {
        setIsLoading(false);
      }
    };

    const timeoutId = setTimeout(searchUsers, 300);
    return () => clearTimeout(timeoutId);
  }, [search]);

  return (
    <div className="fixed inset-0 bg-foreground/20 backdrop-blur-sm flex items-center justify-center z-50" onClick={onClose}>
      <div className="bg-background rounded-lg shadow-lg border border-border w-96 max-h-[80vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="p-4 border-b border-border">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-base font-semibold">New Message</h2>
            <button
              onClick={onClose}
              className="text-muted-foreground hover:text-foreground transition-colors"
            >
              ✕
            </button>
          </div>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search users..."
            className="w-full px-3 py-2 bg-input text-sm rounded-md border-0 focus:outline-none focus:ring-1 focus:ring-accent"
            autoFocus
          />
        </div>

        <div className="flex-1 overflow-y-auto p-2">
          {isLoading ? (
            <div className="flex items-center justify-center py-8">
              <div className="animate-spin rounded-full h-5 w-5 border-2 border-muted-foreground border-t-transparent"></div>
            </div>
          ) : users.length === 0 ? (
            <p className="text-center text-muted-foreground text-sm py-8">
              {search ? 'No users found' : 'Type to search'}
            </p>
          ) : (
            <div className="space-y-0.5">
              {users.map((user) => (
                <button
                  key={user.id}
                  onClick={() => onSelect(user.id)}
                  className="w-full text-left px-3 py-2.5 rounded-md hover:bg-muted/50 transition-colors"
                >
                  <div className="font-medium text-sm">{user.email.split('@')[0]}</div>
                  <div className="text-xs text-muted-foreground">{user.email}</div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
