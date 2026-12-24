import { Router } from 'express';
import * as favoriteController from '../controllers/favoriteMovie.controller.js';

const router = Router();

router.get('/', favoriteController.getFavorites);
router.post('/:movieId', favoriteController.addFavorite);
router.delete('/:movieId', favoriteController.removeFavorite);
router.get('/check/:movieId', favoriteController.checkFavorite);

export default router;