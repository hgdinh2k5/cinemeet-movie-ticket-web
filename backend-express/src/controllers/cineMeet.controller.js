import * as cineMeetService from '../services/cineMeet.service.js';

export const discover = async (req, res, next) => {
  try {
    res.json(await cineMeetService.discover(req.user.email));
  } catch (error) {
    next(error);
  }
};

export const updateLocation = async (req, res, next) => {
  try {
    res.json(await cineMeetService.updateCurrentLocationWithFallback(req.user.email, req.body));
  } catch (error) {
    next(error);
  }
};

export const swipeLeft = async (req, res, next) => {
  try {
    res.status(201).json(await cineMeetService.swipeLeft(req.user.email, req.body.targetCustomerId));
  } catch (error) {
    next(error);
  }
};

export const swipeRight = async (req, res, next) => {
  try {
    res
      .status(201)
      .json(await cineMeetService.swipeRight(req.user.email, req.body.targetCustomerId));
  } catch (error) {
    next(error);
  }
};

export const blockMatch = async (req, res, next) => {
  try {
    res.json(await cineMeetService.blockMatch(req.user.email, req.params.id));
  } catch (error) {
    next(error);
  }
};

export const closeMatch = async (req, res, next) => {
  try {
    res.json(await cineMeetService.closeMatch(req.user.email, req.params.id));
  } catch (error) {
    next(error);
  }
};

export const getMatches = async (req, res, next) => {
  try {
    res.json(await cineMeetService.getMatches(req.user.email));
  } catch (error) {
    next(error);
  }
};

export const getLikedProfiles = async (req, res, next) => {
  try {
    res.json(await cineMeetService.getLikedProfiles(req.user.email));
  } catch (error) {
    next(error);
  }
};

export const getMatchById = async (req, res, next) => {
  try {
    res.json(await cineMeetService.getMatchById(req.user.email, req.params.id));
  } catch (error) {
    next(error);
  }
};