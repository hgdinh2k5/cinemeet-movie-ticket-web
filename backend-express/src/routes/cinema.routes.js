import { Router } from 'express';
import * as cinemaController from '../controllers/cinema.controller.js';

const router = Router();

router.get('/', cinemaController.getAllCinemas);
router.get('/:id', cinemaController.getCinemaById);
router.post('/', cinemaController.createCinema);
router.put('/:id', cinemaController.updateCinema);
router.delete('/:id', cinemaController.deleteCinema);

export default router;