import { Router } from 'express';
import * as uploadController from '../controllers/upload.controller.js';
import { requireRole } from '../middlewares/auth.middleware.js';
import { upload } from '../middlewares/upload.middleware.js';

const router = Router();

router.post('/', requireRole('ADMIN'), upload.single('file'), uploadController.uploadImage);

export default router;