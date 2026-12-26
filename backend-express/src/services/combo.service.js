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

export const getAllCombos = async () => {
  const combos = await Combo.find();
  if (combos.length === 0) {
    throw new ApiError(404, 'Không có dữ liệu combo');
  }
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
  const combo = await Combo.create({
    name: request.name,
    description: request.description,
    price: request.price,
    imageUrl: request.imageUrl,
    category: request.category || 'COMBO',
    size: request.size || 'M',
    isActive: request.isActive !== undefined && request.isActive !== null ? request.isActive : true,
  });
  return mapToResponse(combo);
};

export const updateCombo = async (id, request) => {
  const combo = await Combo.findById(id);
  if (!combo) throw new ApiError(404, 'Không tìm thấy combo');

  combo.name = request.name;
  combo.description = request.description;
  combo.price = request.price;
  combo.imageUrl = request.imageUrl;
  if (request.category) combo.category = request.category;
  if (request.size) combo.size = request.size;
  if (request.isActive !== undefined && request.isActive !== null) {
    combo.isActive = request.isActive;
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
    return;
  }
  await Combo.findByIdAndDelete(id);
};