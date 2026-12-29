import { Router } from 'express';
import * as customerController from '../controllers/customer.controller.js';
import { upload } from '../middlewares/upload.middleware.js';

const router = Router();

router.get('/me', customerController.getMyProfile);
router.put('/me', customerController.updateMyProfile);
router.put('/me/avatar', upload.single('avatar'), customerController.updateAvatar);

export default router;
