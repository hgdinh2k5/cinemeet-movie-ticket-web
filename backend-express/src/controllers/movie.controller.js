import * as movieService from '../services/movie.service.js';

export const searchMovies = async (req, res, next) => {
  try {
    const result = await movieService.searchMovies(req.query, req.user);
    res.json(result);
  } catch (error) {
    next(error);
  }
};

export const getHomeMovies = async (req, res, next) => {
  try {
    const result = await movieService.getHomeMovies();
    res.json(result);
  } catch (error) {
    next(error);
  }
};

export const getMovies = async (req, res, next) => {
  try {
    if (req.query.page === undefined) {
      const result = await movieService.getMoviesByStatus(req.query.status);
      return res.json(result);
    }
    const result = await movieService.getMovies(req.query);
    res.json(result);
  } catch (error) {
    next(error);
  }
};

export const getMovieById = async (req, res, next) => {
  try {
    const result = await movieService.getMovieById(req.params.id);
    res.json(result);
  } catch (error) {
    next(error);
  }
};

export const createMovie = async (req, res, next) => {
  try {
    const creator = req.user?.email || 'System';
    const result = await movieService.createMovie(req.body, creator);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
};

export const updateMovie = async (req, res, next) => {
  try {
    const result = await movieService.updateMovie(req.params.id, req.body);
    res.json(result);
  } catch (error) {
    next(error);
  }
};

export const updateMovieStatus = async (req, res, next) => {
  try {
    const result = await movieService.updateMovieStatus(req.params.id, req.body.status);
    res.json(result);
  } catch (error) {
    next(error);
  }
};

export const deleteMovie = async (req, res, next) => {
  try {
    const result = await movieService.deleteMovie(req.params.id);
    res.json(result);
  } catch (error) {
    next(error);
  }
};