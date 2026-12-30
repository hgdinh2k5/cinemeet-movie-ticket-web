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

export const resetSeats = async (req, res, next) => {
  try {
    res.json(await groupBookingService.resetSeats(req.user.email, req.params.groupId));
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
  const txnRef = typeof req.query.vnp_TxnRef === 'string' && /^CM[a-f0-9]{32}$/i.test(req.query.vnp_TxnRef)
    ? req.query.vnp_TxnRef : '';
  const resultUrl = (status, reason) => {
    const url = new URL(frontendUrl);
    url.searchParams.set('status', status);
    if (txnRef) url.searchParams.set('txnRef', txnRef);
    if (reason) url.searchParams.set('reason', reason);
    return url.toString();
  };
  try {
    const status = await groupBookingService.getVNPayReturnStatus(req.query);
    return res.redirect(resultUrl({ PAID: 'success', FAILED: 'failed', RECONCILE: 'reconcile' }[status] || 'pending'));
  } catch (error) {
    const reason = error.statusCode === 400 ? 'invalid_signature' : error.statusCode === 409
      ? 'callback_mismatch' : error.statusCode === 404 ? 'transaction_not_found' : 'callback_error';
    // Log only correlation data, never provider session tokens or signatures.
    console.warn('CineMeet VNPay return could not be verified', { txnRef, reason });
    return res.redirect(resultUrl('error', reason));
  }
};

export const getPaymentAttemptStatus = async (req, res, next) => {
  try {
    res.json(await groupBookingService.getPaymentAttemptStatus(req.user.email, req.params.txnRef));
  } catch (error) {
    next(error);
  }
};

export const handleVNPayIPN = async (req, res) => {
  try {
    await groupBookingService.handleVNPayIPN(req.query);
    res.json({ RspCode: '00', Message: 'Confirm Success' });
  } catch (error) {
    const code = error.statusCode === 404 ? '01' : error.statusCode === 409 ? '02' : '97';
    res.json({ RspCode: code, Message: 'Confirm Failed' });
  }
};

export const cancelGroup = async (req, res, next) => {
  try {
    res.json(await groupBookingService.cancelGroup(req.user.email, req.params.groupId));
  } catch (error) {
    next(error);
  }
};
