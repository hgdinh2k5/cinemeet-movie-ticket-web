import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';

let io = null;

export const initSocket = (httpServer) => {
  io = new Server(httpServer, {
    cors: {
      origin: process.env.FRONTEND_URL || 'http://localhost:5173',
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  // Xác thực JWT khi client kết nối socket (nếu có gửi token)
  io.use((socket, next) => {
    const token =
      socket.handshake.auth?.token ||
      socket.handshake.headers?.authorization?.replace(/^Bearer\s+/i, '');

    if (token) {
      try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        socket.user = decoded;
      } catch {
        return next(new Error('Token Socket không hợp lệ'));
      }
    }
    next();
  });

  io.on('connection', (socket) => {
    // Client tham gia phòng chat 1-1 theo matchId
    socket.on('join_match', (matchId) => {
      if (matchId) socket.join(`match:${matchId}`);
    });

    socket.on('leave_match', (matchId) => {
      if (matchId) socket.leave(`match:${matchId}`);
    });

    // Client tham gia phòng chat nhóm theo groupId
    socket.on('join_group', (groupId) => {
      if (groupId) socket.join(`group:${groupId}`);
    });

    socket.on('leave_group', (groupId) => {
      if (groupId) socket.leave(`group:${groupId}`);
    });
  });

  return io;
};

export const getIO = () => {
  if (!io) {
    throw new Error('Socket.IO chưa được khởi tạo. Hãy gọi initSocket(httpServer) trước.');
  }
  return io;
};