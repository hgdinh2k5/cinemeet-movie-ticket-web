import * as posService from '../services/pos.service.js';

export const getBranchShowtimes = async (req, res, next) => {
  try {
    res.json(await posService.getBranchShowtimes(req.user.email));
  } catch (error) {
    next(error);
  }
};

export const checkin = async (req, res, next) => {
  try {
    const bookingId = req.body?.bookingId || req.body?.code;
    res.json(await posService.checkinTicket(req.user.email, bookingId));
  } catch (error) {
    next(error);
  }
};

export const getFnbOrders = async (req, res, next) => {
  try {
    res.json(await posService.getBranchFnbOrders(req.user.email));
  } catch (error) {
    next(error);
  }
};

export const deliverFnb = async (req, res, next) => {
  try {
    res.json(await posService.deliverFnbOrder(req.user.email, req.body?.bookingId));
  } catch (error) {
    next(error);
  }
};

export const walkInBooking = async (req, res, next) => {
  try {
    res.status(201).json(await posService.createWalkInBooking(req.user.email, req.body, req));
  } catch (error) {
    next(error);
  }
};
