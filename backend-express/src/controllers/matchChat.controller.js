import * as matchChatService from '../services/matchChat.service.js';

export const getMessages = async (req, res, next) => {
  try {
    const { beforeId, limit } = req.query;
    res.json(
      await matchChatService.getMessages(req.user.email, req.params.matchId, beforeId, limit)
    );
  } catch (error) {
    next(error);
  }
};

export const sendMessage = async (req, res, next) => {
  try {
    res
      .status(201)
      .json(await matchChatService.sendMessage(req.user.email, req.params.matchId, req.body));
  } catch (error) {
    next(error);
  }
};