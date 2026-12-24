import { Router } from 'express';
import * as staffComboOrderController from '../controllers/staffComboOrder.controller.js';

const router = Router();

router.get('/search', staffComboOrderController.searchComboOrders);
router.patch('/:id/receive', staffComboOrderController.confirmComboReceived);

export default router;