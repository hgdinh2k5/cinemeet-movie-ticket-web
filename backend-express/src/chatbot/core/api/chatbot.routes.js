import { Router } from 'express';
import { chatbotRateLimiter } from './rateLimiter.js';
import * as chatbotController from './chatbot.controller.js';

const router = Router();

router.get('/suggestions', chatbotController.getSuggestions);
router.post('/messages', chatbotRateLimiter, chatbotController.postMessage);

export default router;
