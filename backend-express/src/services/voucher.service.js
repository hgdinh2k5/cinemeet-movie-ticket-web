import Voucher from '../models/Voucher.js';
import Booking from '../models/Booking.js';
import { VoucherStatus, VoucherType } from '../constants/enums.js';
import { voucherFactory } from '../patterns/decorator/voucherDecorator.js';
import { parseVietnamDateTime } from '../utils/dateFilter.util.js';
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
  const parsed = parseVietnamDateTime(dateTimeStr);
  if (!parsed) {
    throw new ApiError(400, `Định dạng thời gian không hợp lệ: ${dateTimeStr}`);
  }
  return parsed;
};

const mapRequestToData = (request) => {
  if (!request?.name || !String(request.name).trim()) {
    throw new ApiError(400, 'Tên voucher không được để trống');
  }
  if (!request?.code || !String(request.code).trim()) {
    throw new ApiError(400, 'Mã voucher không được để trống');
  }
  if (!request?.voucherType || !Object.values(VoucherType).includes(request.voucherType)) {
    throw new ApiError(400, 'Loại voucher không hợp lệ');
  }

  const startTime = parseDateTime(request.startTime);
  const endTime = parseDateTime(request.endTime);
  if (startTime && endTime && startTime >= endTime) {
    throw new ApiError(400, 'Thời gian kết thúc phải sau thời gian bắt đầu');
  }

  const discountPercent = request.discountPercent != null ? Number(request.discountPercent) : null;
  const buyQuantity = request.buyQuantity != null ? Number(request.buyQuantity) : null;
  const freeQuantity = request.freeQuantity != null ? Number(request.freeQuantity) : null;
  const minTickets = request.minTickets != null ? Number(request.minTickets) : null;
  const maxDiscountAmount =
    request.maxDiscountAmount != null ? Number(request.maxDiscountAmount) : null;

  if (
    [
      VoucherType.PERCENT_DISCOUNT,
      VoucherType.MIN_TICKET_DISCOUNT,
      VoucherType.MAX_CAP_PERCENT_DISCOUNT,
    ].includes(request.voucherType)
  ) {
    if (!Number.isFinite(discountPercent) || discountPercent <= 0 || discountPercent > 100) {
      throw new ApiError(400, 'Phần trăm giảm giá phải từ 1 đến 100');
    }
  }
  if (request.voucherType === VoucherType.BUY_N_GET_FREE) {
    if (!Number.isFinite(buyQuantity) || buyQuantity < 1 || !Number.isFinite(freeQuantity) || freeQuantity < 1) {
      throw new ApiError(400, 'Số vé mua và số vé tặng phải lớn hơn hoặc bằng 1');
    }
  }
  if (request.voucherType === VoucherType.MIN_TICKET_DISCOUNT) {
    if (!Number.isFinite(minTickets) || minTickets < 1) {
      throw new ApiError(400, 'Số vé tối thiểu phải lớn hơn hoặc bằng 1');
    }
  }
  if (request.voucherType === VoucherType.MAX_CAP_PERCENT_DISCOUNT) {
    if (!Number.isFinite(maxDiscountAmount) || maxDiscountAmount <= 0) {
      throw new ApiError(400, 'Số tiền giảm tối đa phải lớn hơn 0');
    }
  }

  const minimumOrderAmount =
    request.minimumOrderAmount != null && request.minimumOrderAmount !== ''
      ? Number(request.minimumOrderAmount)
      : 0;
  const usageLimit =
    request.usageLimit != null && request.usageLimit !== '' ? Number(request.usageLimit) : 0;
  if (!Number.isFinite(minimumOrderAmount) || minimumOrderAmount < 0) {
    throw new ApiError(400, 'Đơn tối thiểu không hợp lệ');
  }
  if (!Number.isFinite(usageLimit) || usageLimit < 0) {
    throw new ApiError(400, 'Giới hạn sử dụng không hợp lệ');
  }

  return {
    name: String(request.name).trim(),
    code: String(request.code).trim().toUpperCase(),
    description: request.description ? String(request.description).trim() : '',
    voucherType: request.voucherType,
    discountPercent,
    buyQuantity,
    freeQuantity,
    minTickets,
    maxDiscountAmount,
    minimumOrderAmount,
    usageLimit,
    startTime,
    endTime,
  };
};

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
  const data = mapRequestToData(request);
  if (await Voucher.exists({ code: data.code })) {
    throw new ApiError(400, 'Mã voucher đã tồn tại');
  }
  const voucher = await Voucher.create({
    ...data,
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

  const data = mapRequestToData(request);
  if (
    voucher.code.toUpperCase() !== data.code &&
    (await Voucher.exists({ code: data.code, _id: { $ne: id } }))
  ) {
    throw new ApiError(400, 'Mã voucher mới đã tồn tại');
  }

  Object.assign(voucher, data);
  await voucher.save();
  return mapToResponse(voucher);
};

export const activateVoucher = async (id) => {
  const voucher = await Voucher.findById(id);
  if (!voucher) throw new ApiError(404, 'Không tìm thấy voucher');
  if (voucher.status === VoucherStatus.EXPIRED) {
    throw new ApiError(400, 'Không thể kích hoạt voucher đã hết hạn');
  }
  if (voucher.endTime && new Date() > voucher.endTime) {
    voucher.status = VoucherStatus.EXPIRED;
    await voucher.save();
    throw new ApiError(400, 'Không thể kích hoạt voucher đã quá thời hạn sử dụng');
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