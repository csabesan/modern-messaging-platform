"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const express_validator_1 = require("express-validator");
const channel_service_1 = require("./channel.service");
const auth_middleware_1 = require("../auth/auth.middleware");
const logger_1 = __importDefault(require("../utils/logger"));
const router = (0, express_1.Router)();
// All routes require authentication
router.use(auth_middleware_1.authenticateToken);
// POST /channels - Create a new channel
router.post('/', [(0, express_validator_1.body)('name').trim().notEmpty().withMessage('Channel name is required')], async (req, res) => {
    try {
        const errors = (0, express_validator_1.validationResult)(req);
        if (!errors.isEmpty()) {
            res.status(400).json({ errors: errors.array() });
            return;
        }
        const { name } = req.body;
        const userId = req.user.userId;
        const channel = await channel_service_1.channelService.createChannel(name, userId);
        res.status(201).json({ channel });
    }
    catch (error) {
        logger_1.default.error('Create channel error', error);
        res.status(500).json({ error: 'Failed to create channel' });
    }
});
// GET /channels - Get user's channels
router.get('/', async (req, res) => {
    try {
        const userId = req.user.userId;
        const channels = await channel_service_1.channelService.getUserChannels(userId);
        res.status(200).json({ channels });
    }
    catch (error) {
        logger_1.default.error('Get channels error', error);
        res.status(500).json({ error: 'Failed to get channels' });
    }
});
// POST /channels/:id/join - Join a channel
router.post('/:id/join', [(0, express_validator_1.param)('id').isInt().withMessage('Invalid channel ID')], async (req, res) => {
    try {
        const errors = (0, express_validator_1.validationResult)(req);
        if (!errors.isEmpty()) {
            res.status(400).json({ errors: errors.array() });
            return;
        }
        const channelId = parseInt(req.params.id, 10);
        const userId = req.user.userId;
        // Check if channel exists
        const channel = await channel_service_1.channelService.getChannelById(channelId);
        if (!channel) {
            res.status(404).json({ error: 'Channel not found' });
            return;
        }
        await channel_service_1.channelService.joinChannel(userId, channelId);
        res.status(200).json({ message: 'Joined channel successfully' });
    }
    catch (error) {
        logger_1.default.error('Join channel error', error);
        const errorMessage = error instanceof Error ? error.message : 'Failed to join channel';
        res.status(400).json({ error: errorMessage });
    }
});
// POST /channels/:id/leave - Leave a channel
router.post('/:id/leave', [(0, express_validator_1.param)('id').isInt().withMessage('Invalid channel ID')], async (req, res) => {
    try {
        const errors = (0, express_validator_1.validationResult)(req);
        if (!errors.isEmpty()) {
            res.status(400).json({ errors: errors.array() });
            return;
        }
        const channelId = parseInt(req.params.id, 10);
        const userId = req.user.userId;
        await channel_service_1.channelService.leaveChannel(userId, channelId);
        res.status(200).json({ message: 'Left channel successfully' });
    }
    catch (error) {
        logger_1.default.error('Leave channel error', error);
        const errorMessage = error instanceof Error ? error.message : 'Failed to leave channel';
        res.status(400).json({ error: errorMessage });
    }
});
exports.default = router;
//# sourceMappingURL=channel.controller.js.map