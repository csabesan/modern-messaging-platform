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
export declare class AuthService {
    hashPassword(password: string): Promise<string>;
    comparePassword(password: string, hash: string): Promise<boolean>;
    generateToken(payload: JWTPayload): string;
    verifyToken(token: string): JWTPayload;
    register(email: string, password: string, role?: 'user' | 'admin'): Promise<{
        user: User;
        token: string;
    }>;
    login(email: string, password: string): Promise<{
        user: User;
        token: string;
    }>;
    getUserById(userId: number): Promise<User | null>;
}
export declare const authService: AuthService;
//# sourceMappingURL=auth.service.d.ts.map