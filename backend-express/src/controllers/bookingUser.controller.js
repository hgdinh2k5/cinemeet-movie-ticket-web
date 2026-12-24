import Customer from '../models/Customer.js';
import * as bookingUserService from '../services/bookingUser.service.js';
import ApiError from '../utils/apiError.util.js';

const extractCustomerId = async (req) => {
  if (!req.user?.email) {
    throw new ApiError(401, 'Chưa đăng nhập');
  }
  const customer = await Customer.findOne({ email: req.user.email });
  if (!customer) {
    throw new ApiError(404, 'Không tìm thấy khách hàng');
  }
  return customer._id;
};

export const getMyBookings = async (req, res, next) => {
  try {
    const customerId = await extractCustomerId(req);
    res.json(await bookingUserService.getMyBookings(customerId));
  } catch (error) {
    next(error);
  }
};

export const getBookingDetail = async (req, res, next) => {
  try {
    const customerId = await extractCustomerId(req);
    res.json(await bookingUserService.getBookingDetail(req.params.id, customerId));
  } catch (error) {
    next(error);
  }
};