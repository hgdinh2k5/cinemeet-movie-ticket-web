import * as cinemaService from '../services/cinema.service.js';

export const getAllCinemas = async (req, res, next) => {
  try {
    res.json(await cinemaService.getAllCinemas());
  } catch (error) {
    next(error);
  }
};

export const getCinemaById = async (req, res, next) => {
  try {
    res.json(await cinemaService.getCinemaById(req.params.id));
  } catch (error) {
    next(error);
  }
};

export const createCinema = async (req, res, next) => {
  try {
    res.status(201).json(await cinemaService.createCinema(req.body));
  } catch (error) {
    next(error);
  }
};

export const updateCinema = async (req, res, next) => {
  try {
    res.json(await cinemaService.updateCinema(req.params.id, req.body));
  } catch (error) {
    next(error);
  }
};

export const deleteCinema = async (req, res, next) => {
  try {
    await cinemaService.deleteCinema(req.params.id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};