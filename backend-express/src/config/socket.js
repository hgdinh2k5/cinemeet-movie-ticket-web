import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import Customer from '../models/Customer.js';
import Match from '../models/Match.js';
import GroupBookingSession from '../models/GroupBookingSession.js';
import { AccountStatus, GroupBookingStatus, MatchStatus } from '../constants/enums.js';

let io = null;

export const initSocket = (httpServer) => {
  io = new Server(httpServer, {
    cors: {
      origin: process.env.FRONTEND_URL || 'http://localhost:5173',
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  // A socket can only receive events for rooms its authenticated customer belongs to.
  io.use((socket, next) => {
    const token =
      socket.handshake.auth?.token ||
      socket.handshake.headers?.authorization?.replace(/^Bearer\s+/i, '');

    if (!token) return next(new Error('Cần đăng nhập để kết nối CineMeet'));
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      if (!decoded.sub || decoded.role !== 'CUSTOMER') throw new Error('Invalid customer token');
      socket.user = decoded;
      socket.data.tokenExpiresAt = decoded.exp ? decoded.exp * 1000 : null;
      next();
    } catch {
      next(new Error('Token Socket không hợp lệ'));
    }
  });

  io.on('connection', (socket) => {
    const expiryTimer = socket.data.tokenExpiresAt
      ? setTimeout(() => socket.disconnect(true), Math.max(0, socket.data.tokenExpiresAt - Date.now()))
      : null;
    socket.on('disconnect', () => { if (expiryTimer) clearTimeout(expiryTimer); });
    const joinTimes = [];
    const limited = () => {
      const now = Date.now();
      while (joinTimes.length && joinTimes[0] < now - 10000) joinTimes.shift();
      if (joinTimes.length >= 20) return true;
      joinTimes.push(now);
      return false;
    };
    const customerPromise = Customer.findOne({ email: socket.user.sub,
      status: AccountStatus.ACTIVE }).select('_id');
    const roomAction = (kind, join) => async (id, acknowledge) => {
      const done = typeof acknowledge === 'function' ? acknowledge : () => {};
      if (limited() || !mongoose.isValidObjectId(id)) return done({ error: 'Yêu cầu không hợp lệ' });
      try {
        const customer = await customerPromise;
        if (!customer) return done({ error: 'Không tìm thấy thành viên' });
        const permitted = kind === 'match'
          ? await Match.exists({ _id: id, status: MatchStatus.ACTIVE,
            $or: [{ customerA: customer._id }, { customerB: customer._id }] })
          : await GroupBookingSession.exists({ _id: id, participants: customer._id,
            status: { $in: [GroupBookingStatus.WAITING, GroupBookingStatus.PROCESSING, GroupBookingStatus.COMPLETED] } });
        if (!permitted) return done({ error: 'Bạn không thuộc cuộc trò chuyện đang hoạt động' });
        if (join) socket.join(`${kind}:${id}`);
        else socket.leave(`${kind}:${id}`);
        done({ ok: true });
      } catch {
        done({ error: 'Không thể xác thực phòng chat' });
      }
    };
    socket.on('join_match', roomAction('match', true));
    socket.on('leave_match', roomAction('match', false));
    socket.on('join_group', roomAction('group', true));
    socket.on('leave_group', roomAction('group', false));
  });

  return io;
};

export const getIO = () => {
  if (!io) {
    throw new Error('Socket.IO chưa được khởi tạo. Hãy gọi initSocket(httpServer) trước.');
  }
  return io;
};
