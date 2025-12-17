"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const express_validator_1 = require("express-validator");
const message_service_1 = require("./message.service");
const channel_service_1 = require("../channels/channel.service");
const auth_middleware_1 = require("../auth/auth.middleware");
const logger_1 = __importDefault(require("../utils/logger"));
const router = (0, express_1.Router)();
// All routes require authentication
router.use(auth_middleware_1.authenticateToken);
// GET /channels/:id/messages - Get messages for a channel
router.get('/:id/messages', [
    (0, express_validator_1.param)('id').isInt().withMessage('Invalid channel ID'),
    (0, express_validator_1.query)('cursor').optional().isString(),
    (0, express_validator_1.query)('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100'),
], async (req, res) => {
    try {
        const errors = (0, express_validator_1.validationResult)(req);
        if (!errors.isEmpty()) {
            res.status(400).json({ errors: errors.array() });
            return;
        }
        const channelId = parseInt(req.params.id, 10);
        const cursor = req.query.cursor;
        const limit = req.query.limit ? parseInt(req.query.limit, 10) : 50;
        const userId = req.user.userId;
        // Check if user is a member of the channel
        const isMember = await channel_service_1.channelService.isMember(userId, channelId);
        if (!isMember) {
            res.status(403).json({ error: 'Not a member of this channel' });
            return;
        }
        const result = await message_service_1.messageService.getMessages(channelId, cursor, limit);
        res.status(200).json(result);
    }
    catch (error) {
        logger_1.default.error('Get messages error', error);
        res.status(500).json({ error: 'Failed to get messages' });
    }
});
exports.default = router;
//# sourceMappingURL=message.controller.js.map