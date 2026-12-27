import { getIO } from '../config/socket.js';

export const publishMatch = (matchId, type, payload) => {
  try {
    const io = getIO();
    io.to(`match:${matchId}`).emit('cinemeet_event', {
      type,
      payload,
      timestamp: new Date().toISOString(),
    });
    if (payload?.status === 'BLOCKED' || payload?.status === 'CLOSED') {
      io.in(`match:${matchId}`).socketsLeave(`match:${matchId}`);
    }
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
    if (payload?.status === 'CANCELLED' || payload?.status === 'EXPIRED') {
      io.in(`group:${groupId}`).socketsLeave(`group:${groupId}`);
    }
  } catch {
    // Bỏ qua nếu socket chưa khởi tạo
  }
};
