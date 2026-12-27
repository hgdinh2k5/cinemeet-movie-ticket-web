import { Router } from 'express';
import { requireAuth } from '../../../middlewares/auth.middleware.js';
import { chatbotRateLimiter } from './rateLimiter.js';
import * as chatbotController from './chatbot.controller.js';

const router = Router();

router.get('/suggestions', requireAuth, chatbotController.getSuggestions);
router.post('/messages', requireAuth, chatbotRateLimiter, chatbotController.postMessage);

export default router;
