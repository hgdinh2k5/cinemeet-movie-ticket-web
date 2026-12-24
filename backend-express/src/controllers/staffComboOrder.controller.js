import * as staffComboService from '../services/staffCombo.service.js';

export const searchComboOrders = async (req, res, next) => {
  try {
    const staffEmail = req.user?.email || null;
    const result = await staffComboService.searchComboOrder(req.query.bookingCode, staffEmail);
    res.json(result);
  } catch (error) {
    next(error);
  }
};

export const confirmComboReceived = async (req, res, next) => {
  try {
    const staffEmail = req.user?.email || null;
    const result = await staffComboService.confirmComboReceived(req.params.id, staffEmail);
    res.json(result);
  } catch (error) {
    next(error);
  }
};