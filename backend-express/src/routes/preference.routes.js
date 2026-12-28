import { Router } from 'express';
import { requireRole } from '../middlewares/auth.middleware.js';
import * as preferences from '../services/preference.service.js';
const router = Router();
router.use(requireRole('CUSTOMER'));
router.get('/me', async (req, res) => res.json(await preferences.getPreferences(req.user.email)));
router.post('/', async (req, res) => res.json(await preferences.savePreferences(req.user.email, req.body)));
router.put('/me', async (req, res) => res.json(await preferences.savePreferences(req.user.email, req.body)));
router.post('/skip', async (req, res) => res.json(await preferences.skipSurvey(req.user.email)));
const recordBehavior = async (req, res) => res.json(await preferences.recordInteraction(req.user.email, req.body?.movieIds ?? req.body?.movieId, req.body?.kind));
router.post('/interactions', recordBehavior);
export const behaviorRouter = Router();
behaviorRouter.post('/', requireRole('CUSTOMER'), recordBehavior);
export default router;

