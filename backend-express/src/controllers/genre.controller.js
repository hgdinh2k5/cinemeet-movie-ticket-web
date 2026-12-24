import * as genreService from '../services/genre.service.js';

export const getAllGenres = async (req, res, next) => {
  try {
    const result = await genreService.getAllGenres();
    res.json(result);
  } catch (error) {
    next(error);
  }
};