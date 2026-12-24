import { Router } from 'express';
import * as voucherController from '../controllers/voucher.controller.js';

const router = Router();

router.get('/', voucherController.getAllVouchers);
router.get('/apply-test', voucherController.applyVoucherTest);
router.get('/:id', voucherController.getVoucherById);
router.post('/', voucherController.createVoucher);
router.put('/:id', voucherController.updateVoucher);
router.patch('/:id/activate', voucherController.activateVoucher);
router.patch('/:id/suspend', voucherController.suspendVoucher);
router.delete('/:id', voucherController.deleteVoucher);

export default router;