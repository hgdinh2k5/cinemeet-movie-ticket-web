import { Router } from 'express';
import * as showtimeController from '../controllers/showtime.controller.js';

const router = Router();

router.get('/', showtimeController.getShowtimes);
router.get('/next-slot', showtimeController.getNextAvailableSlot);
router.post('/bulk/preview', showtimeController.previewBulkShowtimes);
router.post('/bulk/clone', showtimeController.cloneShowtimes);
router.post('/bulk', showtimeController.createBulkShowtimes);
router.get('/:id', showtimeController.getShowtimeById);
router.post('/', showtimeController.createShowtime);
router.put('/:id', showtimeController.updateShowtime);
router.delete('/:id', showtimeController.deleteShowtime);

export default router;