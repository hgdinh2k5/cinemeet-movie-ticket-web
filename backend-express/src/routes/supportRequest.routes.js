import { Router } from 'express';
import * as supportRequestController from '../controllers/supportRequest.controller.js';

const router = Router();

router.post('/', supportRequestController.createSupportRequest);
router.get('/my-requests', supportRequestController.getMyRequests);

export default router;