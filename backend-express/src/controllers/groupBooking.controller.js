import * as groupBookingService from '../services/groupBooking.service.js';

export const getGroupForMatch = async (req, res, next) => {
  try {
    res.json(await groupBookingService.getGroupForMatch(req.user.email, req.params.matchId));
  } catch (error) {
    next(error);
  }
};

export const getGroup = async (req, res, next) => {
  try {
    res.json(await groupBookingService.getGroup(req.user.email, req.params.groupId));
  } catch (error) {
    next(error);
  }
};

export const getGroupSeats = async (req, res, next) => {
  try {
    res.json(await groupBookingService.getGroupSeats(req.user.email, req.params.groupId));
  } catch (error) {
    next(error);
  }
};

export const selectSeat = async (req, res, next) => {
  try {
    res.json(
      await groupBookingService.selectSeat(req.user.email, req.params.groupId, req.params.seatId)
    );
  } catch (error) {
    next(error);
  }
};

export const createVNPayUrl = async (req, res, next) => {
  try {
    const url = await groupBookingService.createVNPayUrl(req.user.email, req.params.groupId, req);
    res.json({ url });
  } catch (error) {
    next(error);
  }
};

export const handleVNPayReturn = async (req, res) => {
  const frontendUrl =
    process.env.FRONTEND_CINEMEET_PAYMENT_URL || 'http://localhost:5173/cinemeet/payment/result';
  try {
    await groupBookingService.handleVNPayReturn(req.query);
    if (req.query.vnp_ResponseCode === '00') {
      return res.redirect(`${frontendUrl}?status=success`);
    }
    return res.redirect(`${frontendUrl}?status=failed`);
  } catch {
    return res.redirect(`${frontendUrl}?status=error`);
  }
};

export const updatePaymentStatus = async (req, res, next) => {
  try {
    res.json(
      await groupBookingService.updatePaymentStatus(
        req.user.email,
        req.params.groupId,
        req.query.status
      )
    );
  } catch (error) {
    next(error);
  }
};

export const cancelGroup = async (req, res, next) => {
  try {
    res.json(await groupBookingService.cancelGroup(req.user.email, req.params.groupId));
  } catch (error) {
    next(error);
  }
};