import { Router } from 'express';
import * as posController from '../controllers/pos.controller.js';

const router = Router();

router.get('/showtimes', posController.getBranchShowtimes);
router.post('/checkin', posController.checkin);
router.get('/fnb-orders', posController.getFnbOrders);
router.post('/deliver-fnb', posController.deliverFnb);
router.post('/walk-in-booking', posController.walkInBooking);

export default router;
