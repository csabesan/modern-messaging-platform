import { Router, Request, Response } from 'express';
import { body, query, validationResult } from 'express-validator';
import { authService } from './auth.service';
import { authenticateToken, AuthRequest } from './auth.middleware';
import logger from '../utils/logger';

const router = Router();

// Validation middleware
const validateEmail = body('email')
  .isEmail()
  .normalizeEmail()
  .withMessage('Valid email is required');

const validatePassword = body('password')
  .isLength({ min: 8 })
  .withMessage('Password must be at least 8 characters long')
  .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
  .withMessage('Password must contain uppercase, lowercase, and number');

// POST /auth/register
router.post(
  '/register',
  [validateEmail, validatePassword],
  async (req: Request, res: Response): Promise<void> => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({ errors: errors.array() });
        return;
      }

      const { email, password, role } = req.body;

      const result = await authService.register(email, password, role);

      res.status(201).json({
        user: result.user,
        token: result.token,
      });
    } catch (error) {
      logger.error('Registration error', error);
      const errorMessage = error instanceof Error ? error.message : 'Registration failed';
      res.status(400).json({ error: errorMessage });
    }
  }
);

// POST /auth/login
router.post(
  '/login',
  [validateEmail, body('password').notEmpty().withMessage('Password is required')],
  async (req: Request, res: Response): Promise<void> => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({ errors: errors.array() });
        return;
      }

      const { email, password } = req.body;

      const result = await authService.login(email, password);

      res.status(200).json({
        user: result.user,
        token: result.token,
      });
    } catch (error) {
      logger.error('Login error', error);
      res.status(401).json({ error: 'Invalid credentials' });
    }
  }
);

// GET /auth/users - Search users (for DM)
router.get(
  '/users',
  authenticateToken,
  [query('search').optional().isString()],
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const search = req.query.search as string | undefined;
      const currentUserId = req.user!.userId;

      const users = await authService.searchUsers(search, currentUserId);
      res.status(200).json({ users });
    } catch (error) {
      logger.error('Search users error', error);
      res.status(500).json({ error: 'Failed to search users' });
    }
  }
);

export default router;
