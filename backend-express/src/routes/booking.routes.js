import { Router } from 'express';
import * as bookingController from '../controllers/booking.controller.js';

const router = Router();

router.get('/cities', bookingController.getCitiesWithShowtimes);
router.get('/cinemas', bookingController.getCinemasAndShowtimes);
router.get('/showtimes/:showtimeId/seats', bookingController.getShowtimeSeats);
router.post('/checkout', bookingController.checkout);
router.get('/vnpay-return', bookingController.handleVNPayReturn);
router.get('/debug/seats-count', bookingController.debugSeats);

export default router;