import express from 'express';
import cors from 'cors';
import path from 'path';
import { extractUser, requireAuth, requireRole } from './middlewares/auth.middleware.js';
import { globalErrorHandler } from './middlewares/error.middleware.js';
import authRoutes from './routes/auth.routes.js';
import customerRoutes from './routes/customer.routes.js';
import employeeRoutes from './routes/employee.routes.js';
import genreRoutes from './routes/genre.routes.js';
import movieRoutes from './routes/movie.routes.js';
import favoriteMovieRoutes from './routes/favoriteMovie.routes.js';
import cinemaRoutes from './routes/cinema.routes.js';
import roomRoutes from './routes/room.routes.js';
import showtimeRoutes from './routes/showtime.routes.js';
import bookingRoutes from './routes/booking.routes.js';
import bookingAdminRoutes from './routes/bookingAdmin.routes.js';
import bookingUserRoutes from './routes/bookingUser.routes.js';
import comboRoutes from './routes/combo.routes.js';
import voucherRoutes from './routes/voucher.routes.js';
import publicVoucherRoutes from './routes/publicVoucher.routes.js';
import staffComboOrderRoutes from './routes/staffComboOrder.routes.js';
import posRoutes from './routes/pos.routes.js';
import * as employeeController from './controllers/employee.controller.js';
import dashboardRoutes from './routes/dashboard.routes.js';
import managerCustomerRoutes from './routes/managerCustomer.routes.js';
import supportRequestRoutes from './routes/supportRequest.routes.js';
import uploadRoutes from './routes/upload.routes.js';
import cineMeetRoutes from './routes/cineMeet.routes.js';
import chatbotRoutes from './chatbot/core/api/chatbot.routes.js';
import preferenceRoutes, { behaviorRouter } from './routes/preference.routes.js';
import recommendationRoutes from './routes/recommendation.routes.js';
const app = express();

app.use(cors({ origin: true, credentials: true }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Giải mã JWT cho mọi request
app.use(extractUser);

// Quy tắc phân quyền từ SecurityConfig.java
app.use('/api/staff', requireRole('STAFF', 'ADMIN'));
app.patch('/api/staff/:id/transfer-branch', requireRole('ADMIN'), employeeController.transferBranch);
app.use('/api/admin', requireRole('ADMIN'));
app.use('/api/customer', requireAuth);
app.use('/api/customers', requireAuth);
app.use('/api/cinemeet', (req, res, next) => {
  if (req.path === '/group-bookings/vnpay-return' || req.path === '/group-bookings/vnpay-ipn') return next();
  return requireAuth(req, res, next);
});

app.use('/api/auth', authRoutes);
app.use('/api/preferences', preferenceRoutes);
app.use('/api/behaviors', behaviorRouter);
app.use('/api/recommendations', recommendationRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/admin/employees', employeeRoutes);
app.use('/api/genres', genreRoutes);
app.use('/api/movies', movieRoutes);
app.use('/api/favorites', favoriteMovieRoutes);
app.use('/api/admin/cinemas', cinemaRoutes);
app.use('/api/admin', roomRoutes);
app.use('/api/admin/showtimes', showtimeRoutes);
const avatarDir = process.env.AVATAR_UPLOAD_DIR || 'uploads/avatars';
app.use('/uploads/avatars', express.static(path.resolve(avatarDir)));
app.use('/api/bookings', bookingRoutes);
app.use('/api/customer/bookings', bookingUserRoutes);
app.use('/api/combos', comboRoutes);
app.use('/api/admin/vouchers', voucherRoutes);
app.use('/api/vouchers', publicVoucherRoutes);
app.use('/api/staff/combo-orders', staffComboOrderRoutes);
app.use('/api/staff/pos', posRoutes);
app.use('/api/admin/bookings', bookingAdminRoutes);
app.use('/api/admin/dashboard', dashboardRoutes);
app.use('/api/admin/customers', managerCustomerRoutes);
app.use('/api/support', supportRequestRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/chatbot', chatbotRoutes);
app.use('/api/v1/chatbot', chatbotRoutes);
app.use('/api', cineMeetRoutes);

// Route kiểm tra trạng thái server
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', database: 'MongoDB', port: process.env.PORT || 8081 });
});

app.use(globalErrorHandler);

export default app;
