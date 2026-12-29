import { Router } from 'express';
import * as cineMeetController from '../controllers/cineMeet.controller.js';
import * as cineMeetGroupController from '../controllers/cineMeetGroup.controller.js';
import * as cineMeetReportController from '../controllers/cineMeetReport.controller.js';
import * as groupBookingController from '../controllers/groupBooking.controller.js';
import * as matchChatController from '../controllers/matchChat.controller.js';
import * as movieDateController from '../controllers/movieDate.controller.js';
import * as groupChatService from '../services/groupChat.service.js';
import { requireRole } from '../middlewares/auth.middleware.js';

const router = Router();

// --- CineMeet Discover, Location, Swipe & Matches ---
router.get('/cinemeet/discover', cineMeetController.discover);
router.post('/cinemeet/location', cineMeetController.updateLocation);
router.delete('/cinemeet/location', cineMeetController.revokeLocation);
router.post('/cinemeet/swipe/left', cineMeetController.swipeLeft);
router.post('/cinemeet/swipe/right', cineMeetController.swipeRight);
router.get('/cinemeet/matches', cineMeetController.getMatches);
router.get('/cinemeet/matches/:id', cineMeetController.getMatchById);
router.post('/cinemeet/matches/:id/block', cineMeetController.blockMatch);
router.post('/cinemeet/matches/:id/close', cineMeetController.closeMatch);
router.get('/cinemeet/likes', cineMeetController.getLikedProfiles);

// --- Match Chat 1-1 ---
router.get('/cinemeet/matches/:matchId/messages', matchChatController.getMessages);
router.post('/cinemeet/matches/:matchId/messages', matchChatController.sendMessage);

// --- Movie Dates & Invitations ---
router.get('/cinemeet/showtimes', cineMeetGroupController.getAvailableShowtimes);
router.get('/cinemeet/matches/:matchId/movie-dates', movieDateController.getMovieDates);
router.post('/cinemeet/matches/:matchId/movie-dates', movieDateController.proposeMovieDate);
router.put(
  '/cinemeet/matches/:matchId/movie-dates/:dateId/respond',
  movieDateController.respondToMovieDate
);
router.post('/cinemeet/matches/:matchId/movie-dates/:dateId/cancel', movieDateController.cancelMovieDate);

router.get('/cinemeet/matches/:matchId/invitations', cineMeetGroupController.getInvitations);
router.post('/cinemeet/matches/:matchId/invitations', cineMeetGroupController.createInvitation);
router.post(
  '/cinemeet/matches/:matchId/invitations/:invitationId/accept',
  cineMeetGroupController.acceptInvitation
);
router.post(
  '/cinemeet/matches/:matchId/invitations/:invitationId/reject',
  cineMeetGroupController.rejectInvitation
);
router.post(
  '/cinemeet/matches/:matchId/invitations/:invitationId/cancel',
  cineMeetGroupController.cancelInvitation
);

// --- Group Booking & Group Chat ---
router.get('/cinemeet/groups', cineMeetGroupController.getMyGroups);
router.get('/cinemeet/matches/:matchId/group', cineMeetGroupController.getGroupForMatch);
router.get('/cinemeet/groups/:groupId', cineMeetGroupController.getGroup);
router.get('/cinemeet/groups/:groupId/seats', cineMeetGroupController.getGroupSeats);
router.post('/cinemeet/groups/:groupId/seat', cineMeetGroupController.selectSeat);
router.post('/cinemeet/groups/:groupId/cancel', cineMeetGroupController.cancelGroup);

router.get('/cinemeet/groups/:groupId/messages', async (req, res, next) => {
  try {
    res.json(await groupChatService.getMessages(req.user.email, req.params.groupId));
  } catch (error) {
    next(error);
  }
});
router.post('/cinemeet/groups/:groupId/messages', async (req, res, next) => {
  try {
    res
      .status(201)
      .json(await groupChatService.sendMessage(req.user.email, req.params.groupId, req.body));
  } catch (error) {
    next(error);
  }
});

// --- GroupBooking Controller Endpoints (VNPay) ---
router.get('/cinemeet/group-bookings/match/:matchId', groupBookingController.getGroupForMatch);
// Static provider callbacks must precede the dynamic groupId route.
router.get('/cinemeet/group-bookings/vnpay-return', groupBookingController.handleVNPayReturn);
router.get('/cinemeet/group-bookings/vnpay-ipn', groupBookingController.handleVNPayIPN);
router.get('/cinemeet/group-bookings/:groupId', groupBookingController.getGroup);
router.get('/cinemeet/group-bookings/:groupId/seats', groupBookingController.getGroupSeats);
router.post('/cinemeet/group-bookings/:groupId/seats/reset', groupBookingController.resetSeats);
router.post('/cinemeet/group-bookings/:groupId/seats/:seatId', groupBookingController.selectSeat);
router.post(
  '/cinemeet/group-bookings/:groupId/payment/vnpay-url',
  groupBookingController.createVNPayUrl
);
router.get('/cinemeet/group-bookings/payment-attempts/:txnRef', groupBookingController.getPaymentAttemptStatus);
router.delete('/cinemeet/group-bookings/:groupId', groupBookingController.cancelGroup);

// --- CineMeet Reports (User & Admin) ---
router.post('/cinemeet/reports', cineMeetReportController.create);
router.get('/cinemeet/reports', cineMeetReportController.findMine);
router.get('/admin/cinemeet/reports', requireRole('ADMIN'), cineMeetReportController.findAll);
router.get('/admin/cinemeet/reports/:id', requireRole('ADMIN'), cineMeetReportController.findById);
router.put(
  '/admin/cinemeet/reports/:id/review',
  requireRole('ADMIN'),
  cineMeetReportController.startReview
);
router.put(
  '/admin/cinemeet/reports/:id/resolve',
  requireRole('ADMIN'),
  cineMeetReportController.resolve
);

export default router;
