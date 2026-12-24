import * as roomService from '../services/room.service.js';

export const getRooms = async (req, res, next) => {
  try {
    res.json(await roomService.getRooms(req.query.cinemaId));
  } catch (error) {
    next(error);
  }
};

export const getRoomsByCinema = async (req, res, next) => {
  try {
    res.json(await roomService.getRooms(req.params.cinemaId));
  } catch (error) {
    next(error);
  }
};

export const getRoomById = async (req, res, next) => {
  try {
    res.json(await roomService.getRoomById(req.params.id));
  } catch (error) {
    next(error);
  }
};

export const createRoom = async (req, res, next) => {
  try {
    res.status(201).json(await roomService.createRoom(req.body));
  } catch (error) {
    next(error);
  }
};

export const updateRoom = async (req, res, next) => {
  try {
    res.json(await roomService.updateRoom(req.params.id, req.body));
  } catch (error) {
    next(error);
  }
};

export const deleteRoom = async (req, res, next) => {
  try {
    await roomService.deleteRoom(req.params.id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};