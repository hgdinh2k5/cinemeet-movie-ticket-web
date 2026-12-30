import * as bookingService from '../services/booking.service.js';
import { syncBookingPayment } from '../services/groupBooking.service.js';


export const getCitiesWithShowtimes = async (req, res, next) => {
  try {
    const { movieId, date, fromDate, toDate } = req.query;
    res.json(await bookingService.getCitiesWithShowtimes(movieId, date, fromDate, toDate));
  } catch (error) {
    next(error);
  }
};

export const getCinemasAndShowtimes = async (req, res, next) => {
  try {
    const { movieId, city, date, fromDate, toDate } = req.query;
    res.json(await bookingService.getCinemasAndShowtimes(movieId, city, date, fromDate, toDate));
  } catch (error) {
    next(error);
  }
};

export const getShowtimeSeats = async (req, res, next) => {
  try {
    res.json(await bookingService.getShowtimeSeats(req.params.showtimeId));
  } catch (error) {
    next(error);
  }
};

export const checkout = async (req, res, next) => {
  try {
    const result = await bookingService.checkout(req.body, req);
    res.json(result);
  } catch (error) {
    next(error);
  }
};

export const handleVNPayReturn = async (req, res) => {
  const frontendUrl = process.env.FRONTEND_PAYMENT_RESULT_URL || 'http://localhost:5173/payment/result';
  try {
    const bookingId = await bookingService.handleVNPayReturn(req.query);
    let groupId = null;
    try { groupId = await syncBookingPayment(bookingId); }
    catch { console.warn('Could not refresh CineMeet seating after booking payment', { bookingId }); }
    const responseCode = req.query.vnp_ResponseCode;
    const bookingParam = bookingId ? `&bookingId=${bookingId}${groupId ? '&source=cinemeet' : ''}` : '';

    if (responseCode === '00') {
      return res.redirect(`${frontendUrl}?status=success${bookingParam}`);
    }
    return res.redirect(`${frontendUrl}?status=failed${bookingParam}`);
  } catch (error) {
    const reason = error.statusCode === 400 ? 'invalid_signature' : error.statusCode === 404
      ? 'transaction_not_found' : 'callback_error';
    console.warn('VNPay booking return could not be verified', {
      txnRef: typeof req.query.vnp_TxnRef === 'string' ? req.query.vnp_TxnRef.slice(0, 100) : '', reason,
    });
    return res.redirect(`${frontendUrl}?status=error&reason=${reason}`);
  }
};

export const debugSeats = async (req, res, next) => {
  try {
    res.json(await bookingService.debugSeatCounts());
  } catch (error) {
    next(error);
  }
};
