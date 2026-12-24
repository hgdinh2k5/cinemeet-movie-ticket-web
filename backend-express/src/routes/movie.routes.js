import { Router } from 'express';
import * as movieController from '../controllers/movie.controller.js';
import { requireRole } from '../middlewares/auth.middleware.js';

const router = Router();

router.get('/search', movieController.searchMovies);
router.get('/home', movieController.getHomeMovies);
router.get('/', movieController.getMovies);
router.get('/:id', movieController.getMovieById);

router.post('/', requireRole('ADMIN'), movieController.createMovie);
router.put('/:id', requireRole('ADMIN'), movieController.updateMovie);
router.patch('/:id/status', requireRole('ADMIN'), movieController.updateMovieStatus);
router.delete('/:id', requireRole('ADMIN'), movieController.deleteMovie);

export default router;