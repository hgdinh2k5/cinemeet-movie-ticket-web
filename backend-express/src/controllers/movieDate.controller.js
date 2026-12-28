import * as movieDateService from '../services/movieDate.service.js';

export const getMovieDates = async (req, res, next) => {
  try {
    res.json(await movieDateService.getMovieDatesForMatch(req.user.email, req.params.matchId));
  } catch (error) {
    next(error);
  }
};

export const proposeMovieDate = async (req, res, next) => {
  try {
    res
      .status(201)
      .json(await movieDateService.proposeMovieDate(req.user.email, req.params.matchId, req.body));
  } catch (error) {
    next(error);
  }
};

export const respondToMovieDate = async (req, res, next) => {
  try {
    res.json(
      await movieDateService.respondToMovieDate(
        req.user.email,
        req.params.matchId,
        req.params.dateId,
        req.query.accept
      )
    );
  } catch (error) {
    next(error);
  }
};

export const cancelMovieDate = async (req, res, next) => {
  try {
    res.json(await movieDateService.cancelMovieDate(req.user.email, req.params.matchId, req.params.dateId));
  } catch (error) {
    next(error);
  }
};
