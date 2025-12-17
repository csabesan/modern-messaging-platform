"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.authService = exports.AuthService = void 0;
const bcrypt_1 = __importDefault(require("bcrypt"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const config_1 = require("../config");
const db_1 = require("../db");
const logger_1 = __importDefault(require("../utils/logger"));
const SALT_ROUNDS = 12;
class AuthService {
    async hashPassword(password) {
        return bcrypt_1.default.hash(password, SALT_ROUNDS);
    }
    async comparePassword(password, hash) {
        return bcrypt_1.default.compare(password, hash);
    }
    generateToken(payload) {
        return jsonwebtoken_1.default.sign(payload, config_1.config.jwtSecret, {
            expiresIn: config_1.config.jwtExpiresIn,
        });
    }
    verifyToken(token) {
        try {
            return jsonwebtoken_1.default.verify(token, config_1.config.jwtSecret);
        }
        catch (error) {
            logger_1.default.error('Token verification failed', error);
            throw new Error('Invalid token');
        }
    }
    async register(email, password, role = 'user') {
        try {
            // Check if user exists
            const existingUser = await db_1.db.query('SELECT * FROM users WHERE email = $1', [email]);
            if (existingUser.rows.length > 0) {
                throw new Error('User already exists');
            }
            // Hash password
            const passwordHash = await this.hashPassword(password);
            // Create user
            const result = await db_1.db.query('INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3) RETURNING id, email, role, created_at', [email, passwordHash, role]);
            const user = result.rows[0];
            // Generate token
            const token = this.generateToken({
                userId: user.id,
                email: user.email,
                role: user.role,
            });
            logger_1.default.info('User registered successfully', { userId: user.id, email: user.email });
            return { user, token };
        }
        catch (error) {
            logger_1.default.error('Registration failed', { email, error });
            throw error;
        }
    }
    async login(email, password) {
        try {
            // Find user
            const result = await db_1.db.query('SELECT * FROM users WHERE email = $1', [email]);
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
            const user = {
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
            logger_1.default.info('User logged in successfully', { userId: user.id, email: user.email });
            return { user, token };
        }
        catch (error) {
            logger_1.default.error('Login failed', { email, error });
            throw error;
        }
    }
    async getUserById(userId) {
        try {
            const result = await db_1.db.query('SELECT id, email, role, created_at FROM users WHERE id = $1', [userId]);
            return result.rows[0] || null;
        }
        catch (error) {
            logger_1.default.error('Failed to get user by id', { userId, error });
            throw error;
        }
    }
}
exports.AuthService = AuthService;
exports.authService = new AuthService();
//# sourceMappingURL=auth.service.js.map