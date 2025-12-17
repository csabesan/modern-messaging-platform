import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { config } from '../config';
import { db } from '../db';
import logger from '../utils/logger';

const SALT_ROUNDS = 12;

export interface User {
  id: number;
  email: string;
  role: 'user' | 'admin';
  created_at: Date;
}

export interface UserWithPassword extends User {
  password_hash: string;
}

export interface JWTPayload {
  userId: number;
  email: string;
  role: 'user' | 'admin';
}

export class AuthService {
  async hashPassword(password: string): Promise<string> {
    return bcrypt.hash(password, SALT_ROUNDS);
  }

  async comparePassword(password: string, hash: string): Promise<boolean> {
    return bcrypt.compare(password, hash);
  }

  generateToken(payload: JWTPayload): string {
    return jwt.sign(payload, config.jwtSecret, {
      expiresIn: config.jwtExpiresIn as jwt.SignOptions['expiresIn'],
    });
  }

  verifyToken(token: string): JWTPayload {
    try {
      return jwt.verify(token, config.jwtSecret) as JWTPayload;
    } catch (error) {
      logger.error('Token verification failed', error);
      throw new Error('Invalid token');
    }
  }

  async register(
    email: string,
    password: string,
    role: 'user' | 'admin' = 'user'
  ): Promise<{ user: User; token: string }> {
    try {
      // Check if user exists
      const existingUser = await db.query<UserWithPassword>(
        'SELECT * FROM users WHERE email = $1',
        [email]
      );

      if (existingUser.rows.length > 0) {
        throw new Error('User already exists');
      }

      // Hash password
      const passwordHash = await this.hashPassword(password);

      // Create user
      const result = await db.query<User>(
        'INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3) RETURNING id, email, role, created_at',
        [email, passwordHash, role]
      );

      const user = result.rows[0];

      // Generate token
      const token = this.generateToken({
        userId: user.id,
        email: user.email,
        role: user.role,
      });

      logger.info('User registered successfully', { userId: user.id, email: user.email });

      return { user, token };
    } catch (error) {
      logger.error('Registration failed', { email, error });
      throw error;
    }
  }

  async login(email: string, password: string): Promise<{ user: User; token: string }> {
    try {
      // Find user
      const result = await db.query<UserWithPassword>(
        'SELECT * FROM users WHERE email = $1',
        [email]
      );

      if (result.rows.length === 0) {
        throw new Error('Invalid credentials');
      }

      const userWithPassword = result.rows[0];

      // Verify password
      const isValid = await this.comparePassword(password, userWithPassword.password_hash);

      if (!isValid) {
        throw new Error('Invalid credentials');
      }

      // Generate token
      const user: User = {
        id: userWithPassword.id,
        email: userWithPassword.email,
        role: userWithPassword.role,
        created_at: userWithPassword.created_at,
      };

      const token = this.generateToken({
        userId: user.id,
        email: user.email,
        role: user.role,
      });

      logger.info('User logged in successfully', { userId: user.id, email: user.email });

      return { user, token };
    } catch (error) {
      logger.error('Login failed', { email, error });
      throw error;
    }
  }

  async getUserById(userId: number): Promise<User | null> {
    try {
      const result = await db.query<User>(
        'SELECT id, email, role, created_at FROM users WHERE id = $1',
        [userId]
      );

      return result.rows[0] || null;
    } catch (error) {
      logger.error('Failed to get user by id', { userId, error });
      throw error;
    }
  }

  async searchUsers(search?: string, excludeUserId?: number): Promise<User[]> {
    try {
      let query = 'SELECT id, email, role, created_at FROM users WHERE 1=1';
      const params: (string | number)[] = [];
      let paramIndex = 1;

      if (excludeUserId) {
        query += ` AND id != $${paramIndex}`;
        params.push(excludeUserId);
        paramIndex++;
      }

      if (search) {
        query += ` AND email ILIKE $${paramIndex}`;
        params.push(`%${search}%`);
        paramIndex++;
      }

      query += ' ORDER BY email LIMIT 50';

      const result = await db.query<User>(query, params);
      return result.rows;
    } catch (error) {
      logger.error('Failed to search users', { search, error });
      throw error;
    }
  }
}

export const authService = new AuthService();
