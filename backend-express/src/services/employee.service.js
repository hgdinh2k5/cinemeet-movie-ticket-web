import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import Staff from '../models/Staff.js';
import Admin from '../models/Admin.js';
import Cinema from '../models/Cinema.js';
import { AccountStatus, Role } from '../constants/enums.js';
import { evictSlowStatsCache } from './dashboard.service.js';
import ApiError from '../utils/apiError.util.js';

const EMPLOYEE_ROLES = [Role.ADMIN, Role.STAFF];
const ALLOWED_SORT_FIELDS = ['email', 'fullName', 'role', 'status', 'createdAt'];

const escapeRegex = (str) => String(str).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const toEmployeeResponse = (user) => {
  const res = {
    id: user._id.toString(),
    email: user.email,
    fullName: user.fullName,
    avatarUrl: user.avatarUrl || null,
    phoneNumber: user.phoneNumber || null,
    role: user.role,
    status: user.status,
    position: null,
    cinemaId: null,
    cinemaName: null,
    createdAt: user.createdAt ? user.createdAt.toISOString() : null,
  };

  if (user.role === Role.STAFF) {
    res.position = user.position || null;
    if (user.workingCinema) {
      res.cinemaId = user.workingCinema._id
        ? user.workingCinema._id.toString()
        : user.workingCinema.toString();
      res.cinemaName = user.workingCinema.name || null;
    }
  }
  return res;
};

const findEmployeeUser = async (id) => {
  const user = await User.findById(id).populate('workingCinema');
  if (!user || !EMPLOYEE_ROLES.includes(user.role)) {
    throw new ApiError(404, 'Nhân viên không tồn tại');
  }
  return user;
};

export const getEmployees = async ({
  search,
  fullName,
  email,
  phoneNumber,
  role,
  status,
  cinemaId,
  page = 0,
  size = 10,
  sortBy = 'createdAt',
  sortDirection = 'desc',
}) => {
  if (role && role === Role.CUSTOMER) {
    throw new ApiError(400, 'Vai trò chỉ được phép ADMIN hoặc STAFF');
  }

  const filter = { role: role ? role : { $in: EMPLOYEE_ROLES } };
  if (status && status !== 'ALL') filter.status = status;
  if (cinemaId && cinemaId !== 'ALL') filter.workingCinema = cinemaId;

  const andConditions = [];
  if (search && search.trim()) {
    const regex = new RegExp(escapeRegex(search), 'i');
    andConditions.push({
      $or: [{ fullName: regex }, { email: regex }, { phoneNumber: regex }],
    });
  }
  if (fullName && fullName.trim()) {
    andConditions.push({ fullName: new RegExp(escapeRegex(fullName), 'i') });
  }
  if (email && email.trim()) {
    andConditions.push({ email: new RegExp(escapeRegex(email), 'i') });
  }
  if (phoneNumber && phoneNumber.trim()) {
    andConditions.push({ phoneNumber: new RegExp(escapeRegex(phoneNumber), 'i') });
  }
  if (andConditions.length > 0) {
    filter.$and = andConditions;
  }

  const pageNum = Math.max(0, Number(page) || 0);
  const pageSize = Math.max(1, Number(size) || 10);
  const sortField = ALLOWED_SORT_FIELDS.includes(sortBy) ? sortBy : 'createdAt';
  const sortOrder = String(sortDirection).toLowerCase() === 'asc' ? 1 : -1;

  const [totalElements, users] = await Promise.all([
    User.countDocuments(filter),
    User.find(filter)
      .populate('workingCinema')
      .sort({ [sortField]: sortOrder })
      .skip(pageNum * pageSize)
      .limit(pageSize),
  ]);

  return {
    content: users.map(toEmployeeResponse),
    page: pageNum,
    size: pageSize,
    totalElements,
    totalPages: Math.ceil(totalElements / pageSize),
  };
};

export const getEmployeeById = async (id) => {
  const user = await findEmployeeUser(id);
  return toEmployeeResponse(user);
};

export const createEmployee = async (request) => {
  if (!request?.role || !EMPLOYEE_ROLES.includes(request.role)) {
    throw new ApiError(400, 'Vai trò chỉ được phép ADMIN hoặc STAFF');
  }
  if (!request.email || !String(request.email).trim()) {
    throw new ApiError(400, 'Email không được để trống');
  }
  if (!request.fullName || !String(request.fullName).trim()) {
    throw new ApiError(400, 'Họ tên không được để trống');
  }
  if (!request.password || !request.password.trim()) {
    throw new ApiError(400, 'Mật khẩu không được để trống khi tạo mới');
  }
  if (request.role === Role.STAFF && !request.cinemaId) {
    throw new ApiError(400, 'Nhân viên phải được gán rạp làm việc');
  }

  const email = String(request.email).trim().toLowerCase();
  if (await User.exists({ email })) {
    throw new ApiError(400, 'Email đã được sử dụng');
  }

  const phoneNumber =
    request.phoneNumber && String(request.phoneNumber).trim()
      ? String(request.phoneNumber).trim()
      : undefined;
  if (phoneNumber && (await User.exists({ phoneNumber }))) {
    throw new ApiError(400, 'Số điện thoại đã được sử dụng');
  }

  const passwordHash = await bcrypt.hash(request.password, 10);
  const commonData = {
    email,
    fullName: String(request.fullName).trim(),
    ...(phoneNumber ? { phoneNumber } : {}),
    passwordHash,
    role: request.role,
    status: AccountStatus.ACTIVE,
  };

  let createdUser;
  if (request.role === Role.STAFF) {
    const cinema = await Cinema.findById(request.cinemaId);
    if (!cinema) {
      throw new ApiError(400, 'Rạp chiếu không tồn tại');
    }
    createdUser = await Staff.create({
      ...commonData,
      position: request.position ? request.position.trim() : null,
      workingCinema: cinema._id,
    });
  } else {
    createdUser = await Admin.create(commonData);
  }

  evictSlowStatsCache();
  return getEmployeeById(createdUser._id);
};

export const updateEmployee = async (id, request) => {
  const user = await findEmployeeUser(id);
  if (!request.role || !EMPLOYEE_ROLES.includes(request.role)) {
    throw new ApiError(400, 'Vai trò chỉ được phép ADMIN hoặc STAFF');
  }
  if (user.role !== request.role) {
    throw new ApiError(400, 'Không thể thay đổi vai trò sau khi tạo tài khoản');
  }

  if (!request?.email || !String(request.email).trim()) {
    throw new ApiError(400, 'Email không được để trống');
  }
  if (!request?.fullName || !String(request.fullName).trim()) {
    throw new ApiError(400, 'Họ tên không được để trống');
  }

  const email = String(request.email).trim().toLowerCase();
  if (await User.exists({ email, _id: { $ne: id } })) {
    throw new ApiError(400, 'Email đã được sử dụng');
  }

  const phoneNumber =
    request.phoneNumber && String(request.phoneNumber).trim()
      ? String(request.phoneNumber).trim()
      : undefined;
  if (phoneNumber && (await User.exists({ phoneNumber, _id: { $ne: id } }))) {
    throw new ApiError(400, 'Số điện thoại đã được sử dụng');
  }

  user.email = email;
  user.fullName = String(request.fullName).trim();
  user.phoneNumber = phoneNumber;

  if (user.role === Role.STAFF) {
    user.position = request.position ? request.position.trim() : null;
    if (request.cinemaId) {
      const cinema = await Cinema.findById(request.cinemaId);
      if (!cinema) {
        throw new ApiError(400, 'Rạp chiếu không tồn tại');
      }
      user.workingCinema = cinema._id;
    }
  }

  await user.save();
  return getEmployeeById(id);
};

export const transferBranch = async (id, cinemaId) => {
  if (!cinemaId) {
    throw new ApiError(400, 'Vui lòng chọn chi nhánh mới');
  }
  const user = await findEmployeeUser(id);
  if (user.role !== Role.STAFF) {
    throw new ApiError(400, 'Chỉ có thể điều chuyển chi nhánh cho nhân viên (STAFF)');
  }
  const cinema = await Cinema.findById(cinemaId);
  if (!cinema) {
    throw new ApiError(404, 'Rạp chiếu không tồn tại');
  }
  user.workingCinema = cinema._id;
  await user.save();
  return getEmployeeById(id);
};

export const deleteEmployee = async (id) => {
  const user = await findEmployeeUser(id);
  if (user.role === Role.ADMIN) {
    const adminCount = await Admin.countDocuments({ role: Role.ADMIN });
    if (adminCount <= 1) {
      throw new ApiError(400, 'Không thể xóa Admin cuối cùng');
    }
  }
  await User.findByIdAndDelete(id);
  evictSlowStatsCache();
};

export const lockEmployee = async (id) => {
  const user = await findEmployeeUser(id);
  if (user.role === Role.ADMIN) {
    const activeAdminCount = await Admin.countDocuments({
      role: Role.ADMIN,
      status: AccountStatus.ACTIVE,
    });
    if (activeAdminCount <= 1 && user.status === AccountStatus.ACTIVE) {
      throw new ApiError(400, 'Không thể khóa Admin cuối cùng đang hoạt động');
    }
  }
  user.status = AccountStatus.LOCKED;
  await user.save();
  return getEmployeeById(id);
};

export const unlockEmployee = async (id) => {
  const user = await findEmployeeUser(id);
  user.status = AccountStatus.ACTIVE;
  await user.save();
  return getEmployeeById(id);
};

export const changePassword = async (id, newPassword) => {
  if (!newPassword || !String(newPassword).trim()) {
    throw new ApiError(400, 'Mật khẩu mới không được để trống');
  }
  const user = await findEmployeeUser(id);
  user.passwordHash = await bcrypt.hash(newPassword, 10);
  await user.save();
};