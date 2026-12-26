import { Router } from 'express';
import * as showtimeController from '../controllers/showtime.controller.js';

const router = Router();

router.get('/', showtimeController.getShowtimes);
router.get('/next-slot', showtimeController.getNextAvailableSlot);
router.get('/:id', showtimeController.getShowtimeById);
router.post('/', showtimeController.createShowtime);
router.put('/:id', showtimeController.updateShowtime);
router.delete('/:id', showtimeController.deleteShowtime);

export default router;