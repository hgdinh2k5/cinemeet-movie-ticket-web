import { Router } from 'express';
import * as dashboardController from '../controllers/dashboard.controller.js';

const router = Router();

router.get('/overview', dashboardController.getOverview);
router.get('/charts', dashboardController.getCharts);

export default router;