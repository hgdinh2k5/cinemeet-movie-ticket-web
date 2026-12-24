import { Router } from 'express';
import * as bookingUserController from '../controllers/bookingUser.controller.js';

const router = Router();

router.get('/my', bookingUserController.getMyBookings);
router.get('/:id', bookingUserController.getBookingDetail);

export default router;