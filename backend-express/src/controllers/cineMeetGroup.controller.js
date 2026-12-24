import * as showtimeService from '../services/showtime.service.js';
import * as invitationService from '../services/movieInvitation.service.js';
import * as groupBookingService from '../services/groupBooking.service.js';
import { ShowtimeStatus } from '../constants/enums.js';

export const getAvailableShowtimes = async (req, res, next) => {
  try {
    res.json(await showtimeService.getShowtimes({ status: ShowtimeStatus.AVAILABLE }));
  } catch (error) {
    next(error);
  }
};

export const getInvitations = async (req, res, next) => {
  try {
    res.json(await invitationService.getInvitations(req.user.email, req.params.matchId));
  } catch (error) {
    next(error);
  }
};

export const createInvitation = async (req, res, next) => {
  try {
    res
      .status(201)
      .json(await invitationService.createInvitation(req.user.email, req.params.matchId, req.body));
  } catch (error) {
    next(error);
  }
};

export const acceptInvitation = async (req, res, next) => {
  try {
    res.json(
      await invitationService.acceptInvitation(
        req.user.email,
        req.params.matchId,
        req.params.invitationId
      )
    );
  } catch (error) {
    next(error);
  }
};

export const rejectInvitation = async (req, res, next) => {
  try {
    res.json(
      await invitationService.rejectInvitation(
        req.user.email,
        req.params.matchId,
        req.params.invitationId
      )
    );
  } catch (error) {
    next(error);
  }
};

export const cancelInvitation = async (req, res, next) => {
  try {
    res.json(
      await invitationService.cancelInvitation(
        req.user.email,
        req.params.matchId,
        req.params.invitationId
      )
    );
  } catch (error) {
    next(error);
  }
};

export const getMyGroups = async (req, res, next) => {
  try {
    res.json(await groupBookingService.getMyGroups(req.user.email));
  } catch (error) {
    next(error);
  }
};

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
      await groupBookingService.selectSeat(req.user.email, req.params.groupId, req.body.seatId)
    );
  } catch (error) {
    next(error);
  }
};

export const updatePayment = async (req, res, next) => {
  try {
    res.json(
      await groupBookingService.updatePaymentStatus(
        req.user.email,
        req.params.groupId,
        req.body.status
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