import Combo from '../models/Combo.js';
import BookingCombo from '../models/BookingCombo.js';
import ApiError from '../utils/apiError.util.js';

const mapToResponse = (combo) => ({
  id: combo._id.toString(),
  name: combo.name,
  description: combo.description || null,
  price: combo.price,
  imageUrl: combo.imageUrl || null,
  category: combo.category || 'COMBO',
  size: combo.size || 'M',
  isActive: combo.isActive,
});

const ALLOWED_CATEGORIES = ['COMBO', 'POPCORN', 'DRINK'];
const ALLOWED_SIZES = ['S', 'M', 'L'];

const validateComboRequest = (request) => {
  if (!request?.name || !String(request.name).trim()) {
    throw new ApiError(400, 'Tên đồ ăn kèm không được để trống');
  }
  if (request.price === undefined || request.price === null || request.price === '') {
    throw new ApiError(400, 'Giá đồ ăn kèm là bắt buộc');
  }
  const price = Number(request.price);
  if (!Number.isFinite(price) || price < 0) {
    throw new ApiError(400, 'Giá đồ ăn kèm phải lớn hơn hoặc bằng 0');
  }
  const category = request.category || 'COMBO';
  if (!ALLOWED_CATEGORIES.includes(category)) {
    throw new ApiError(400, 'Loại sản phẩm không hợp lệ');
  }
  const size = request.size || 'M';
  if (!ALLOWED_SIZES.includes(size)) {
    throw new ApiError(400, 'Kích cỡ sản phẩm không hợp lệ');
  }
  return {
    name: String(request.name).trim(),
    description: request.description ? String(request.description).trim() : '',
    price,
    imageUrl: request.imageUrl || null,
    category,
    size,
  };
};

export const getAllCombos = async () => {
  const combos = await Combo.find();
  return combos.map(mapToResponse);
};

export const getActiveCombos = async () => {
  const combos = await Combo.find({ isActive: true });
  return combos.map(mapToResponse);
};

export const getComboById = async (id) => {
  const combo = await Combo.findById(id);
  if (!combo) throw new ApiError(404, 'Không tìm thấy combo');
  return mapToResponse(combo);
};

export const createCombo = async (request) => {
  const validated = validateComboRequest(request);
  const combo = await Combo.create({
    ...validated,
    isActive: request.isActive !== undefined && request.isActive !== null ? Boolean(request.isActive) : true,
  });
  return mapToResponse(combo);
};

export const updateCombo = async (id, request) => {
  const validated = validateComboRequest(request);
  const combo = await Combo.findById(id);
  if (!combo) throw new ApiError(404, 'Không tìm thấy combo');

  combo.name = validated.name;
  combo.description = validated.description;
  combo.price = validated.price;
  combo.imageUrl = validated.imageUrl;
  combo.category = validated.category;
  combo.size = validated.size;
  if (request.isActive !== undefined && request.isActive !== null) {
    combo.isActive = Boolean(request.isActive);
  }

  await combo.save();
  return mapToResponse(combo);
};

export const changeStatus = async (id, status) => {
  const combo = await Combo.findById(id);
  if (!combo) throw new ApiError(404, 'Không tìm thấy combo');

  combo.isActive = Boolean(status);
  await combo.save();
  return mapToResponse(combo);
};

export const deleteCombo = async (id) => {
  const combo = await Combo.findById(id);
  if (!combo) throw new ApiError(404, 'Không tìm thấy combo');

  const hasOrders = await BookingCombo.exists({ combo: id });
  if (hasOrders) {
    combo.isActive = false;
    await combo.save();
    return {
      action: 'DEACTIVATED',
      message: 'Combo đã có đơn hàng nên đã chuyển sang trạng thái ngừng bán',
    };
  }
  await Combo.findByIdAndDelete(id);
  return {
    action: 'DELETED',
    message: 'Đã xóa combo thành công!',
  };
};