import * as comboService from '../services/combo.service.js';

export const getAllCombos = async (req, res, next) => {
  try {
    res.json(await comboService.getAllCombos());
  } catch (error) {
    next(error);
  }
};

export const getActiveCombos = async (req, res, next) => {
  try {
    res.json(await comboService.getActiveCombos());
  } catch (error) {
    next(error);
  }
};

export const getComboById = async (req, res, next) => {
  try {
    res.json(await comboService.getComboById(req.params.id));
  } catch (error) {
    next(error);
  }
};

export const createCombo = async (req, res, next) => {
  try {
    res.json(await comboService.createCombo(req.body));
  } catch (error) {
    next(error);
  }
};

export const updateCombo = async (req, res, next) => {
  try {
    res.json(await comboService.updateCombo(req.params.id, req.body));
  } catch (error) {
    next(error);
  }
};

export const changeStatus = async (req, res, next) => {
  try {
    res.json(await comboService.changeStatus(req.params.id, req.body.isActive));
  } catch (error) {
    next(error);
  }
};

export const deleteCombo = async (req, res, next) => {
  try {
    const result = await comboService.deleteCombo(req.params.id);
    res.json(result);
  } catch (error) {
    next(error);
  }
};