import { Request, Response, NextFunction } from 'express';
import { JWTPayload } from './auth.service';
export interface AuthRequest extends Request {
    user?: JWTPayload;
}
export declare function authenticateToken(req: AuthRequest, res: Response, next: NextFunction): void;
export declare function requireRole(...roles: Array<'user' | 'admin'>): (req: AuthRequest, res: Response, next: NextFunction) => void;
//# sourceMappingURL=auth.middleware.d.ts.map