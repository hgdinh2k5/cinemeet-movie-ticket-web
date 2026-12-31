import { Router } from 'express';
import * as uploadController from '../controllers/upload.controller.js';
import { requireRole } from '../middlewares/auth.middleware.js';
import { upload, uploadVideo } from '../middlewares/upload.middleware.js';

const router = Router();

router.post('/', requireRole('ADMIN'), upload.single('file'), uploadController.uploadImage);
router.post('/video', requireRole('ADMIN'), uploadVideo.single('file'), uploadController.uploadVideo);

export default router;