import * as customerService from '../services/customer.service.js';
import ApiError from '../utils/apiError.util.js';

export const getMyProfile = async (req, res, next) => {
  try {
    if (!req.user) throw new ApiError(401, 'Unauthorized');
    const result = await customerService.getCustomerByEmail(req.user.email);
    res.json(result);
  } catch (error) {
    next(error);
  }
};

export const updateMyProfile = async (req, res, next) => {
  try {
    if (!req.user) throw new ApiError(401, 'Unauthorized');
    const result = await customerService.updateCustomerProfile(req.user.email, req.body);
    res.json(result);
  } catch (error) {
    next(error);
  }
};

export const updateAvatar = async (req, res, next) => {
  try {
    if (!req.user) throw new ApiError(401, 'Unauthorized');
    const result = await customerService.updateAvatar(req.user.email, req.file);
    res.json(result);
  } catch (error) {
    next(error);
  }
};