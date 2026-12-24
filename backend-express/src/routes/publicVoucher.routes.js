import { Router } from 'express';
import * as voucherController from '../controllers/voucher.controller.js';

const router = Router();
router.get('/applicable', voucherController.getApplicableVouchers);
export default router;