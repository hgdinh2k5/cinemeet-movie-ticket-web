import User from '../../../models/User.js';

const pad2 = (n) => String(n).padStart(2, '0');

const WEEKDAYS_VI = [
  'Chủ Nhật',
  'Thứ Hai',
  'Thứ Ba',
  'Thứ Tư',
  'Thứ Năm',
  'Thứ Sáu',
  'Thứ Bảy',
];

export const getVietnamParts = (date = new Date()) => {
  const vnTime = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  const year = vnTime.getUTCFullYear();
  const month = vnTime.getUTCMonth() + 1;
  const day = vnTime.getUTCDate();
  const hour = vnTime.getUTCHours();
  const minute = vnTime.getUTCMinutes();
  const dayOfWeek = vnTime.getUTCDay();
  const dateStr = `${year}-${pad2(month)}-${pad2(day)}`;
  const timeStr = `${pad2(hour)}:${pad2(minute)}`;
  return {
    year,
    month,
    day,
    hour,
    minute,
    dayOfWeek,
    weekdayLabel: WEEKDAYS_VI[dayOfWeek],
    dateStr,
    timeStr,
    displayDate: `${pad2(day)}/${pad2(month)}/${year}`,
    displayDateTime: `${pad2(day)}/${pad2(month)}/${year} ${timeStr}`,
  };
};

export const createRuntimeContext = async ({
  reqUser = null,
  clock = () => new Date(),
  timezone = 'Asia/Ho_Chi_Minh',
  clientContext = {},
  userLookup = null,
} = {}) => {
  const now = clock();
  const vn = getVietnamParts(now);

  let role = 'GUEST';
  let accountId = null;
  let fullName = null;
  let email = null;

  if (reqUser?.role === 'ADMIN' || reqUser?.role === 'STAFF') {
    role = 'INTERNAL';
    email = reqUser.email || null;
  } else if (reqUser?.role === 'CUSTOMER' && reqUser?.email) {
    role = 'CUSTOMER';
    email = reqUser.email;
    if (reqUser.id) {
      accountId = String(reqUser.id);
      fullName = reqUser.fullName || null;
    } else if (typeof userLookup === 'function') {
      const userDoc = await userLookup(reqUser.email);
      if (userDoc) {
        accountId = String(userDoc._id || userDoc.id);
        fullName = userDoc.fullName || null;
      }
    } else {
      try {
        const userDoc = await User.findOne({ email: reqUser.email }).select('_id fullName email').lean();
        if (userDoc) {
          accountId = userDoc._id.toString();
          fullName = userDoc.fullName || null;
        }
      } catch {
        // Ignore lookup errors in offline unit tests
      }
    }
  }

  return {
    now,
    timezone,
    vn,
    role,
    accountId,
    fullName,
    email,
    clientContext: clientContext || {},
    pendingBookingDraft: null,
    toolCallLog: [],
  };
};
