import { Router } from 'express';
import * as bookingAdminController from '../controllers/bookingAdmin.controller.js';

const router = Router();

router.get('/overview', bookingAdminController.getBookingOverview);
router.get('/by-movie', bookingAdminController.getBookingsByMovie);
router.get('/trend', bookingAdminController.getBookingTrend);
router.get('/', bookingAdminController.getAllBookings);

export default router;
