"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const express_validator_1 = require("express-validator");
const auth_service_1 = require("./auth.service");
const logger_1 = __importDefault(require("../utils/logger"));
const router = (0, express_1.Router)();
// Validation middleware
const validateEmail = (0, express_validator_1.body)('email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Valid email is required');
const validatePassword = (0, express_validator_1.body)('password')
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters long')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
    .withMessage('Password must contain uppercase, lowercase, and number');
// POST /auth/register
router.post('/register', [validateEmail, validatePassword], async (req, res) => {
    try {
        const errors = (0, express_validator_1.validationResult)(req);
        if (!errors.isEmpty()) {
            res.status(400).json({ errors: errors.array() });
            return;
        }
        const { email, password, role } = req.body;
        const result = await auth_service_1.authService.register(email, password, role);
        res.status(201).json({
            user: result.user,
            token: result.token,
        });
    }
    catch (error) {
        logger_1.default.error('Registration error', error);
        const errorMessage = error instanceof Error ? error.message : 'Registration failed';
        res.status(400).json({ error: errorMessage });
    }
});
// POST /auth/login
router.post('/login', [validateEmail, (0, express_validator_1.body)('password').notEmpty().withMessage('Password is required')], async (req, res) => {
    try {
        const errors = (0, express_validator_1.validationResult)(req);
        if (!errors.isEmpty()) {
            res.status(400).json({ errors: errors.array() });
            return;
        }
        const { email, password } = req.body;
        const result = await auth_service_1.authService.login(email, password);
        res.status(200).json({
            user: result.user,
            token: result.token,
        });
    }
    catch (error) {
        logger_1.default.error('Login error', error);
        res.status(401).json({ error: 'Invalid credentials' });
    }
});
exports.default = router;
//# sourceMappingURL=auth.controller.js.map