import * as supportRequestService from '../services/supportRequest.service.js';

export const createSupportRequest = async (req, res) => {
  try {
    if (!req.user?.email) {
      return res.status(401).json({ message: 'Vui lòng đăng nhập để gửi yêu cầu hỗ trợ' });
    }

    const saved = await supportRequestService.createSupportRequest(req.user.email, req.body);
    return res.status(201).json({
      success: true,
      message: 'Gửi yêu cầu hỗ trợ thành công',
      id: saved._id.toString(),
      status: saved.status,
    });
  } catch (error) {
    const status = error.statusCode || 500;
    return res.status(status).json({
      success: false,
      message: error.statusCode
        ? error.message
        : 'Gửi yêu cầu hỗ trợ thất bại. Vui lòng thử lại sau.',
    });
  }
};

export const getMyRequests = async (req, res, next) => {
  try {
    if (!req.user?.email) {
      return res.status(401).json({ message: 'Vui lòng đăng nhập' });
    }
    res.json(await supportRequestService.getMyRequests(req.user.email));
  } catch (error) {
    next(error);
  }
};