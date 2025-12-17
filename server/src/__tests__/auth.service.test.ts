import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { AuthService, JWTPayload } from '../auth/auth.service';

// Mock dependencies
jest.mock('../db', () => ({
  db: {
    query: jest.fn(),
  },
}));

jest.mock('../config', () => ({
  config: {
    jwtSecret: 'test-secret-key',
    jwtExpiresIn: '1h',
  },
}));

import { db } from '../db';

describe('AuthService', () => {
  let authService: AuthService;

  beforeEach(() => {
    authService = new AuthService();
    jest.clearAllMocks();
  });

  describe('hashPassword', () => {
    it('should hash a password', async () => {
      const password = 'testPassword123!';
      const hash = await authService.hashPassword(password);

      expect(hash).toBeDefined();
      expect(hash).not.toBe(password);
      expect(hash.length).toBeGreaterThan(0);
    });

    it('should generate different hashes for the same password', async () => {
      const password = 'testPassword123!';
      const hash1 = await authService.hashPassword(password);
      const hash2 = await authService.hashPassword(password);

      expect(hash1).not.toBe(hash2);
    });
  });

  describe('comparePassword', () => {
    it('should return true for matching password', async () => {
      const password = 'testPassword123!';
      const hash = await bcrypt.hash(password, 12);
      
      const result = await authService.comparePassword(password, hash);
      
      expect(result).toBe(true);
    });

    it('should return false for non-matching password', async () => {
      const password = 'testPassword123!';
      const wrongPassword = 'wrongPassword!';
      const hash = await bcrypt.hash(password, 12);
      
      const result = await authService.comparePassword(wrongPassword, hash);
      
      expect(result).toBe(false);
    });
  });

  describe('generateToken', () => {
    it('should generate a valid JWT token', () => {
      const payload: JWTPayload = {
        userId: 1,
        email: 'test@example.com',
        role: 'user',
      };

      const token = authService.generateToken(payload);

      expect(token).toBeDefined();
      expect(typeof token).toBe('string');
      expect(token.split('.').length).toBe(3); // JWT has 3 parts
    });

    it('should include payload data in the token', () => {
      const payload: JWTPayload = {
        userId: 1,
        email: 'test@example.com',
        role: 'admin',
      };

      const token = authService.generateToken(payload);
      const decoded = jwt.verify(token, 'test-secret-key') as JWTPayload;

      expect(decoded.userId).toBe(payload.userId);
      expect(decoded.email).toBe(payload.email);
      expect(decoded.role).toBe(payload.role);
    });
  });

  describe('verifyToken', () => {
    it('should verify a valid token', () => {
      const payload: JWTPayload = {
        userId: 1,
        email: 'test@example.com',
        role: 'user',
      };
      const token = authService.generateToken(payload);

      const decoded = authService.verifyToken(token);

      expect(decoded.userId).toBe(payload.userId);
      expect(decoded.email).toBe(payload.email);
      expect(decoded.role).toBe(payload.role);
    });

    it('should throw error for invalid token', () => {
      const invalidToken = 'invalid.token.here';

      expect(() => authService.verifyToken(invalidToken)).toThrow('Invalid token');
    });

    it('should throw error for expired token', () => {
      const payload: JWTPayload = {
        userId: 1,
        email: 'test@example.com',
        role: 'user',
      };
      const expiredToken = jwt.sign(payload, 'test-secret-key', { expiresIn: '-1h' });

      expect(() => authService.verifyToken(expiredToken)).toThrow('Invalid token');
    });
  });

  describe('register', () => {
    it('should register a new user successfully', async () => {
      const mockUser = {
        id: 1,
        email: 'newuser@example.com',
        role: 'user' as const,
        created_at: new Date(),
      };

      // Mock: no existing user
      (db.query as jest.Mock)
        .mockResolvedValueOnce({ rows: [] }) // check existing
        .mockResolvedValueOnce({ rows: [mockUser] }); // insert user

      const result = await authService.register('newuser@example.com', 'password123');

      expect(result.user).toBeDefined();
      expect(result.user.email).toBe('newuser@example.com');
      expect(result.token).toBeDefined();
      expect(db.query).toHaveBeenCalledTimes(2);
    });

    it('should throw error if user already exists', async () => {
      const existingUser = {
        id: 1,
        email: 'existing@example.com',
        password_hash: 'hashedpassword',
        role: 'user',
        created_at: new Date(),
      };

      (db.query as jest.Mock).mockResolvedValueOnce({ rows: [existingUser] });

      await expect(authService.register('existing@example.com', 'password123'))
        .rejects.toThrow('User already exists');
    });
  });

  describe('login', () => {
    it('should login successfully with correct credentials', async () => {
      const password = 'password123';
      const passwordHash = await bcrypt.hash(password, 12);
      const mockUser = {
        id: 1,
        email: 'test@example.com',
        password_hash: passwordHash,
        role: 'user' as const,
        created_at: new Date(),
      };

      (db.query as jest.Mock).mockResolvedValueOnce({ rows: [mockUser] });

      const result = await authService.login('test@example.com', password);

      expect(result.user).toBeDefined();
      expect(result.user.email).toBe('test@example.com');
      expect(result.token).toBeDefined();
    });

    it('should throw error for non-existent user', async () => {
      (db.query as jest.Mock).mockResolvedValueOnce({ rows: [] });

      await expect(authService.login('nonexistent@example.com', 'password123'))
        .rejects.toThrow('Invalid credentials');
    });

    it('should throw error for wrong password', async () => {
      const passwordHash = await bcrypt.hash('correctpassword', 12);
      const mockUser = {
        id: 1,
        email: 'test@example.com',
        password_hash: passwordHash,
        role: 'user' as const,
        created_at: new Date(),
      };

      (db.query as jest.Mock).mockResolvedValueOnce({ rows: [mockUser] });

      await expect(authService.login('test@example.com', 'wrongpassword'))
        .rejects.toThrow('Invalid credentials');
    });
  });

  describe('getUserById', () => {
    it('should return user when found', async () => {
      const mockUser = {
        id: 1,
        email: 'test@example.com',
        role: 'user' as const,
        created_at: new Date(),
      };

      (db.query as jest.Mock).mockResolvedValueOnce({ rows: [mockUser] });

      const result = await authService.getUserById(1);

      expect(result).toBeDefined();
      expect(result?.email).toBe('test@example.com');
    });

    it('should return null when user not found', async () => {
      (db.query as jest.Mock).mockResolvedValueOnce({ rows: [] });

      const result = await authService.getUserById(999);

      expect(result).toBeNull();
    });
  });
});
