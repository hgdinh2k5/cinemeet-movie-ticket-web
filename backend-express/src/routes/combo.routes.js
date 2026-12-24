import { Router } from 'express';
import * as comboController from '../controllers/combo.controller.js';
import { requireRole } from '../middlewares/auth.middleware.js';

const router = Router();

router.get('/active', comboController.getActiveCombos);

router.get('/', requireRole('ADMIN'), comboController.getAllCombos);
router.get('/:id', requireRole('ADMIN'), comboController.getComboById);
router.post('/', requireRole('ADMIN'), comboController.createCombo);
router.put('/:id', requireRole('ADMIN'), comboController.updateCombo);
router.patch('/:id/status', requireRole('ADMIN'), comboController.changeStatus);
router.delete('/:id', requireRole('ADMIN'), comboController.deleteCombo);

export default router;