import * as dashboardService from '../services/dashboard.service.js';

export const getOverview = async (req, res, next) => {
  try {
    res.json(await dashboardService.getOverview(req.query));
  } catch (error) {
    next(error);
  }
};

export const getCharts = async (req, res, next) => {
  try {
    res.json(await dashboardService.getCharts(req.query));
  } catch (error) {
    next(error);
  }
};