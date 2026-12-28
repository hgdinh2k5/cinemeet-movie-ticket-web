import { Router } from 'express';
import { requireRole } from '../middlewares/auth.middleware.js';
import { getRecommendations } from '../services/recommendation.service.js';
const router = Router();
router.get('/popular', async (req, res) => res.json(await getRecommendations()));
router.get('/me', requireRole('CUSTOMER'), async (req, res) => res.json(await getRecommendations(req.user.email)));
export default router;

