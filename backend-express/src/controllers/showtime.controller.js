import * as showtimeService from '../services/showtime.service.js';

export const getShowtimes = async (req, res, next) => {
  try {
    res.json(await showtimeService.getShowtimes(req.query));
  } catch (error) {
    next(error);
  }
};

export const getNextAvailableSlot = async (req, res, next) => {
  try {
    res.json(await showtimeService.getNextAvailableSlot(req.query));
  } catch (error) {
    next(error);
  }
};

export const getShowtimeById = async (req, res, next) => {
  try {
    res.json(await showtimeService.getShowtimeById(req.params.id));
  } catch (error) {
    next(error);
  }
};

export const createShowtime = async (req, res, next) => {
  try {
    res.status(201).json(await showtimeService.createShowtime(req.body));
  } catch (error) {
    next(error);
  }
};

export const updateShowtime = async (req, res, next) => {
  try {
    res.json(await showtimeService.updateShowtime(req.params.id, req.body));
  } catch (error) {
    next(error);
  }
};

export const deleteShowtime = async (req, res, next) => {
  try {
    await showtimeService.deleteShowtime(req.params.id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

export const previewBulkShowtimes = async (req, res, next) => {
  try {
    res.json(await showtimeService.previewBulkShowtimes(req.body));
  } catch (error) {
    next(error);
  }
};

export const createBulkShowtimes = async (req, res, next) => {
  try {
    res.status(201).json(await showtimeService.createBulkShowtimes(req.body));
  } catch (error) {
    next(error);
  }
};

export const cloneShowtimes = async (req, res, next) => {
  try {
    const result = await showtimeService.cloneShowtimes(req.body);
    res.status(req.body?.dryRun ? 200 : 201).json(result);
  } catch (error) {
    next(error);
  }
};