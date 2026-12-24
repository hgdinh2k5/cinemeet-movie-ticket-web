import * as reportService from '../services/cineMeetReport.service.js';

export const create = async (req, res, next) => {
  try {
    res.status(201).json(await reportService.create(req.user.email, req.body));
  } catch (error) {
    next(error);
  }
};

export const findMine = async (req, res, next) => {
  try {
    res.json(await reportService.findMine(req.user.email));
  } catch (error) {
    next(error);
  }
};

export const findAll = async (req, res, next) => {
  try {
    res.json(await reportService.findAll(req.query.status));
  } catch (error) {
    next(error);
  }
};

export const findById = async (req, res, next) => {
  try {
    res.json(await reportService.findById(req.params.id));
  } catch (error) {
    next(error);
  }
};

export const startReview = async (req, res, next) => {
  try {
    res.json(await reportService.startReview(req.user.email, req.params.id));
  } catch (error) {
    next(error);
  }
};

export const resolve = async (req, res, next) => {
  try {
    res.json(await reportService.resolve(req.user.email, req.params.id, req.body));
  } catch (error) {
    next(error);
  }
};