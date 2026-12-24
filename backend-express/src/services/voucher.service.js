import Voucher from '../models/Voucher.js';
import Booking from '../models/Booking.js';
import { VoucherStatus } from '../constants/enums.js';
import { voucherFactory } from '../patterns/decorator/voucherDecorator.js';
import ApiError from '../utils/apiError.util.js';

const mapToResponse = (voucher) => {
  const component = voucherFactory.createVoucherComponent(voucher);
  return {
    id: voucher._id.toString(),
    name: voucher.name,
    code: voucher.code,
    description: voucher.description || null,
    voucherType: voucher.voucherType || null,
    discountPercent: voucher.discountPercent ?? null,
    buyQuantity: voucher.buyQuantity ?? null,
    freeQuantity: voucher.freeQuantity ?? null,
    minTickets: voucher.minTickets ?? null,
    maxDiscountAmount: voucher.maxDiscountAmount ?? null,
    minimumOrderAmount: voucher.minimumOrderAmount ?? 0,
    usageLimit: voucher.usageLimit ?? 0,
    usedCount: voucher.usedCount ?? 0,
    status: voucher.status || null,
    startTime: voucher.startTime ? voucher.startTime.toISOString() : null,
    endTime: voucher.endTime ? voucher.endTime.toISOString() : null,
    decoratorDescription: component.getDescription(),
  };
};

const parseDateTime = (dateTimeStr) => {
  if (!dateTimeStr || !String(dateTimeStr).trim()) return null;
  const parsed = new Date(dateTimeStr);
  if (Number.isNaN(parsed.getTime())) {
    throw new ApiError(400, `Định dạng thời gian không hợp lệ: ${dateTimeStr}`);
  }
  return parsed;
};

const mapRequestToData = (request) => ({
  name: request.name,
  code: request.code,
  description: request.description,
  voucherType: request.voucherType,
  discountPercent: request.discountPercent,
  buyQuantity: request.buyQuantity,
  freeQuantity: request.freeQuantity,
  minTickets: request.minTickets,
  maxDiscountAmount: request.maxDiscountAmount,
  minimumOrderAmount: request.minimumOrderAmount != null ? Number(request.minimumOrderAmount) : 0,
  usageLimit: request.usageLimit != null ? Number(request.usageLimit) : 0,
  startTime: parseDateTime(request.startTime),
  endTime: parseDateTime(request.endTime),
});

export const getAllVouchers = async () => {
  const vouchers = await Voucher.find();
  return vouchers.map(mapToResponse);
};

export const getVoucherById = async (id) => {
  const voucher = await Voucher.findById(id);
  if (!voucher) throw new ApiError(404, 'Không tìm thấy voucher');
  return mapToResponse(voucher);
};

export const createVoucher = async (request) => {
  if (await Voucher.exists({ code: request.code })) {
    throw new ApiError(400, 'Mã voucher đã tồn tại');
  }
  const voucher = await Voucher.create({
    ...mapRequestToData(request),
    status: VoucherStatus.SUSPENDED,
    usedCount: 0,
  });
  return mapToResponse(voucher);
};

export const updateVoucher = async (id, request) => {
  const voucher = await Voucher.findById(id);
  if (!voucher) throw new ApiError(404, 'Không tìm thấy voucher');

  if (voucher.status !== VoucherStatus.DRAFT && voucher.status !== VoucherStatus.SUSPENDED) {
    throw new ApiError(400, 'Chỉ có thể chỉnh sửa voucher ở trạng thái KHÓA hoặc DRAFT');
  }

  if (
    voucher.code.toLowerCase() !== String(request.code).toLowerCase() &&
    (await Voucher.exists({ code: request.code, _id: { $ne: id } }))
  ) {
    throw new ApiError(400, 'Mã voucher mới đã tồn tại');
  }

  Object.assign(voucher, mapRequestToData(request));
  await voucher.save();
  return mapToResponse(voucher);
};

export const activateVoucher = async (id) => {
  const voucher = await Voucher.findById(id);
  if (!voucher) throw new ApiError(404, 'Không tìm thấy voucher');
  if (voucher.status === VoucherStatus.EXPIRED) {
    throw new ApiError(400, 'Không thể kích hoạt voucher đã hết hạn');
  }
  voucher.status = VoucherStatus.ACTIVE;
  await voucher.save();
  return mapToResponse(voucher);
};

export const suspendVoucher = async (id) => {
  const voucher = await Voucher.findById(id);
  if (!voucher) throw new ApiError(404, 'Không tìm thấy voucher');
  if (voucher.status !== VoucherStatus.ACTIVE) {
    throw new ApiError(400, 'Chỉ có thể tạm ngưng voucher đang hoạt động');
  }
  voucher.status = VoucherStatus.SUSPENDED;
  await voucher.save();
  return mapToResponse(voucher);
};

export const deleteVoucher = async (id) => {
  const voucher = await Voucher.findById(id);
  if (!voucher) throw new ApiError(404, 'Không tìm thấy voucher');
  if (voucher.status !== VoucherStatus.DRAFT && voucher.status !== VoucherStatus.SUSPENDED) {
    throw new ApiError(400, 'Chỉ có thể xóa voucher ở trạng thái KHÓA hoặc DRAFT');
  }

  await Booking.updateMany({ voucher: id }, { $set: { voucher: null } });
  await Voucher.findByIdAndDelete(id);
};

export const applyVoucher = async (code, originalPrice, ticketCount) => {
  const voucher = await Voucher.findOne({ code });
  if (!voucher) {
    throw new ApiError(400, 'Mã voucher không tồn tại');
  }
  if (voucher.status !== VoucherStatus.ACTIVE) {
    throw new ApiError(400, 'Voucher không hoạt động');
  }

  const now = new Date();
  if (voucher.startTime && now < voucher.startTime) {
    throw new ApiError(400, 'Voucher chưa đến thời gian áp dụng');
  }
  if (voucher.endTime && now > voucher.endTime) {
    voucher.status = VoucherStatus.EXPIRED;
    await voucher.save();
    throw new ApiError(400, 'Voucher đã hết hạn sử dụng');
  }
  if (voucher.usageLimit > 0 && voucher.usedCount >= voucher.usageLimit) {
    throw new ApiError(400, 'Voucher đã đạt giới hạn lượt sử dụng');
  }
  if (originalPrice < voucher.minimumOrderAmount) {
    throw new ApiError(
      400,
      `Giá trị đơn hàng không đủ điều kiện tối thiểu (${voucher.minimumOrderAmount} VNĐ)`
    );
  }

  const component = voucherFactory.createVoucherComponent(voucher);
  return component.calculatePrice(Number(originalPrice), Number(ticketCount));
};

export const getApplicableVouchers = async (originalPrice, ticketCount) => {
  const now = new Date();
  const priceNum = Number(originalPrice);
  const countNum = Number(ticketCount);

  const potentialVouchers = await Voucher.find({
    status: VoucherStatus.ACTIVE,
    minimumOrderAmount: { $lte: priceNum },
    $and: [
      { $or: [{ startTime: null }, { startTime: { $lte: now } }] },
      { $or: [{ endTime: null }, { endTime: { $gte: now } }] },
    ],
  });

  return potentialVouchers
    .filter((v) => v.usageLimit === 0 || v.usedCount < v.usageLimit)
    .filter((v) => {
      const component = voucherFactory.createVoucherComponent(v);
      return component.calculatePrice(priceNum, countNum) < priceNum;
    })
    .map(mapToResponse);
};