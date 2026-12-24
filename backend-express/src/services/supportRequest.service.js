import SupportRequest from '../models/SupportRequest.js';
import User from '../models/User.js';
import ApiError from '../utils/apiError.util.js';

export const createSupportRequest = async (email, request) => {
  const user = await User.findOne({ email });
  if (!user) {
    throw new ApiError(404, 'Không tìm thấy tài khoản');
  }
  if (!request?.title?.trim() || !request?.content?.trim() || !request?.issueType?.trim()) {
    throw new ApiError(400, 'Vui lòng nhập đầy đủ tiêu đề, loại vấn đề và nội dung');
  }

  return SupportRequest.create({
    user: user._id,
    title: request.title.trim(),
    content: request.content.trim(),
    issueType: request.issueType.trim(),
    status: 'Chờ xử lý',
  });
};

export const getMyRequests = async (email) => {
  const user = await User.findOne({ email });
  if (!user) {
    throw new ApiError(404, 'Không tìm thấy tài khoản');
  }

  const list = await SupportRequest.find({ user: user._id }).sort({ createdAt: -1 });
  return list.map((item) => ({
    id: item._id.toString(),
    title: item.title,
    content: item.content,
    issueType: item.issueType,
    status: item.status,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  }));
};