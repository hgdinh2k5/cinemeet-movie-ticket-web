import { Router } from 'express';
import * as roomController from '../controllers/room.controller.js';

const router = Router();

router.get('/rooms', roomController.getRooms);
router.get('/cinemas/:cinemaId/rooms', roomController.getRoomsByCinema);
router.get('/rooms/:id', roomController.getRoomById);
router.post('/rooms', roomController.createRoom);
router.put('/rooms/:id', roomController.updateRoom);
router.delete('/rooms/:id', roomController.deleteRoom);

export default router;