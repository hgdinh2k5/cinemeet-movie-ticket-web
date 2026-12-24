import { verifyToken } from '../utils/jwt.util.js';
import ApiError from '../utils/apiError.util.js';

export const extractUser = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }

  const token = authHeader.substring(7);
  const payload = verifyToken(token);

  if (payload) {
    req.user = {
      email: payload.sub,
      role: payload.role,
    };
  }
  next();
};

export const requireAuth = (req, res, next) => {
  if (!req.user) {
    return next(new ApiError(401, 'Unauthorized: Vui lòng đăng nhập'));
  }
  next();
};

export const requireRole = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return next(new ApiError(401, 'Unauthorized: Vui lòng đăng nhập'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(new ApiError(403, 'Forbidden: Bạn không có quyền truy cập'));
    }
    next();
  };
};