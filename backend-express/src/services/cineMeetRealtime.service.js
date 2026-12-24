import { getIO } from '../config/socket.js';

export const publishMatch = (matchId, type, payload) => {
  try {
    const io = getIO();
    io.to(`match:${matchId}`).emit('cinemeet_event', {
      type,
      payload,
      timestamp: new Date().toISOString(),
    });
  } catch {
    // Bỏ qua nếu socket chưa khởi tạo
  }
};

export const publishGroup = (groupId, type, payload) => {
  try {
    const io = getIO();
    io.to(`group:${groupId}`).emit('cinemeet_event', {
      type,
      payload,
      timestamp: new Date().toISOString(),
    });
  } catch {
    // Bỏ qua nếu socket chưa khởi tạo
  }
};