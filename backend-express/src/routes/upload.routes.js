import { Router } from 'express';
import multer from 'multer';
import * as uploadController from '../controllers/upload.controller.js';

const router = Router();
const upload = multer({ storage: multer.memoryStorage() });

router.post('/', upload.single('file'), uploadController.uploadImage);

export default router;