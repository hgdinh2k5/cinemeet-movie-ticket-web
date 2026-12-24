import { Router } from 'express';
import * as managerCustomerController from '../controllers/managerCustomer.controller.js';

const router = Router();

router.get('/', managerCustomerController.getAllCustomersForAdmin);
router.put('/:customerId/block', managerCustomerController.lockCustomerAccount);
router.put('/:customerId/unblock', managerCustomerController.unblockCustomerAccount);
router.get('/:customerId', managerCustomerController.getCustomerDetail);

export default router;