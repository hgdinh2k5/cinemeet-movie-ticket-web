import * as bookingAdminService from '../services/bookingAdmin.service.js';

export const getBookingOverview = async (req, res, next) => {
  try {
    res.json(await bookingAdminService.getBookingOverview(req.query));
  } catch (error) {
    next(error);
  }
};

export const getBookingsByMovie = async (req, res, next) => {
  try {
    res.json(await bookingAdminService.getBookingsByMovie(req.query));
  } catch (error) {
    next(error);
  }
};

export const getBookingTrend = async (req, res, next) => {
  try {
    res.json(await bookingAdminService.getBookingTrend(req.query));
  } catch (error) {
    next(error);
  }
};

export const getAllBookings = async (req, res, next) => {
  try {
    res.json(await bookingAdminService.getAllBookings(req.query));
  } catch (error) {
    next(error);
  }
};
