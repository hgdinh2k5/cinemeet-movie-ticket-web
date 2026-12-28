import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import Customer from '../models/Customer.js';
import ProfileCard from '../models/ProfileCard.js';
import { AccountStatus, Role } from '../constants/enums.js';
import { generateToken } from '../utils/jwt.util.js';
import ApiError from '../utils/apiError.util.js';

const MAX_EMAIL_LENGTH = 254;
const MAX_PASSWORD_BYTES = 72;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const STRONG_PASSWORD_PATTERN = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/;

export const register = async (reqBody) => {
  if (!reqBody) {
    throw new ApiError(400, 'Dữ liệu đăng ký không hợp lệ');
  }

  const email = reqBody.email ? String(reqBody.email).trim().toLowerCase() : '';
  if (!email) {
    throw new ApiError(400, 'Email không được để trống');
  }
  if (email.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(email)) {
    throw new ApiError(400, 'Email không đúng định dạng');
  }

  const existingEmail = await User.exists({ email });
  if (existingEmail) {
    throw new ApiError(409, 'Email đã được sử dụng');
  }

  const fullName = reqBody.fullName ? String(reqBody.fullName).trim() : '';
  if (!fullName) {
    throw new ApiError(400, 'Họ và tên không được để trống');
  }
  if (fullName.length < 2 || fullName.length > 100) {
    throw new ApiError(400, 'Họ và tên phải từ 2 đến 100 ký tự');
  }

  const password = reqBody.password;
  if (!password || !String(password).trim()) {
    throw new ApiError(400, 'Mật khẩu không được để trống');
  }
  if (password.length < 8 || Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES) {
    throw new ApiError(400, 'Mật khẩu phải từ 8 đến 72 ký tự');
  }
  if (!STRONG_PASSWORD_PATTERN.test(password)) {
    throw new ApiError(
      400,
      'Mật khẩu phải có ít nhất 1 chữ hoa, 1 chữ thường và 1 chữ số'
    );
  }

  const rawPhone = reqBody.phoneNumber;
  if (!rawPhone || !String(rawPhone).trim()) {
    throw new ApiError(400, 'Số điện thoại không được để trống');
  }

  let phone = String(rawPhone).trim();
  if (phone.startsWith('+84')) {
    phone = '0' + phone.substring(3);
  } else if (phone.startsWith('84') && phone.length === 11) {
    phone = '0' + phone.substring(2);
  }

  if (!/^0[0-9]{9}$/.test(phone)) {
    throw new ApiError(
      400,
      'Số điện thoại không đúng định dạng (phải gồm 10 chữ số bắt đầu bằng số 0)'
    );
  }

  const existingPhone = await User.exists({ phoneNumber: phone });
  if (existingPhone) {
    throw new ApiError(409, 'Số điện thoại đã được sử dụng');
  }

  const passwordHash = await bcrypt.hash(password, 10);

  const user = new Customer({
    preferenceSurveyStatus: 'PENDING',
    email,
    fullName,
    phoneNumber: phone,
    passwordHash,
    role: Role.CUSTOMER,
    status: AccountStatus.ACTIVE,
  });

  const profile = await ProfileCard.create({
    displayName: user.fullName,
    age: 0,
    cineMeetEnabled: false,
    isVisibleToCustomer: false,
    ownerCustomer: user._id,
  });

  user.profileCard = profile._id;
  await user.save();

  return {
    id: user._id.toString(),
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    status: user.status,
  };
};

export const login = async (reqBody) => {
  if (!reqBody) {
    throw new ApiError(400, 'Dữ liệu đăng nhập không hợp lệ');
  }

  const email = reqBody.email ? String(reqBody.email).trim().toLowerCase() : '';
  const password = reqBody.password;

  if (!email) {
    throw new ApiError(400, 'Email không được để trống');
  }
  if (email.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(email)) {
    throw new ApiError(400, 'Email không đúng định dạng');
  }
  if (!password || !String(password).trim()) {
    throw new ApiError(400, 'Mật khẩu không được để trống');
  }
  if (Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES) {
    throw new ApiError(400, 'Mật khẩu không được vượt quá 72 ký tự');
  }

  const user = await User.findOne({ email });
  if (!user || !user.passwordHash) {
    throw new ApiError(401, 'Email hoặc mật khẩu không đúng');
  }

  const isMatch = await bcrypt.compare(password, user.passwordHash);
  if (!isMatch) {
    throw new ApiError(401, 'Email hoặc mật khẩu không đúng');
  }

  if (user.status === AccountStatus.LOCKED) {
    throw new ApiError(403, 'Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên');
  }
  if (user.status !== AccountStatus.ACTIVE) {
    throw new ApiError(403, 'Tài khoản chưa được kích hoạt');
  }
  if (!user.role) {
    throw new ApiError(403, 'Tài khoản chưa được cấu hình quyền truy cập');
  }

  const token = generateToken(user);
  const customer = user.role === Role.CUSTOMER
    ? await Customer.findById(user._id).select('preferenceSurveyStatus').lean()
    : null;

  return {
    token,
    preferenceSurveyStatus: customer?.preferenceSurveyStatus || null,
    id: user._id.toString(),
    email: user.email,
    fullName: user.fullName,
    phoneNumber: user.phoneNumber,
    role: user.role,
  };
};
