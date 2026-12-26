import { Router } from 'express';
import * as employeeController from '../controllers/employee.controller.js';

const router = Router();

router.get('/', employeeController.getEmployees);
router.get('/:id', employeeController.getEmployeeById);
router.post('/', employeeController.createEmployee);
router.put('/:id', employeeController.updateEmployee);
router.delete('/:id', employeeController.deleteEmployee);
router.patch('/:id/lock', employeeController.lockEmployee);
router.patch('/:id/unlock', employeeController.unlockEmployee);
router.patch('/:id/password', employeeController.changePassword);
router.patch('/:id/transfer-branch', employeeController.transferBranch);

export default router;