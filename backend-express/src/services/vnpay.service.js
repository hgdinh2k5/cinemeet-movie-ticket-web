import crypto from 'crypto';
import { isIP } from 'node:net';

const pad2 = (n) => String(n).padStart(2, '0');

const formatVNPayDate = (date) => {
  // Chuyển sang múi giờ Asia/Ho_Chi_Minh (UTC+7)
  const vnTime = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  return (
    vnTime.getUTCFullYear() +
    pad2(vnTime.getUTCMonth() + 1) +
    pad2(vnTime.getUTCDate()) +
    pad2(vnTime.getUTCHours()) +
    pad2(vnTime.getUTCMinutes()) +
    pad2(vnTime.getUTCSeconds())
  );
};

const encodeVNPayParam = (value) => {
  return encodeURIComponent(String(value)).replace(/%20/g, '+');
};

export const hmacSHA512 = (key, data) => {
  return crypto.createHmac('sha512', key).update(Buffer.from(data, 'utf-8')).digest('hex');
};

export const getRandomNumber = (len = 8) => {
  const chars = '0123456789';
  let result = '';
  for (let i = 0; i < len; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
};

export const getIpAddress = (req) => {
  const forwarded = req.headers?.['x-forwarded-for'];
  const address = String(forwarded || req.socket?.remoteAddress || req.ip || '')
    .split(',')[0].trim();
  if (address === '::1') return '127.0.0.1';
  const mapped = address.replace(/^::ffff:/i, '');
  if (isIP(mapped)) return mapped;
  return '127.0.0.1';
};

export const createPaymentUrl = (req, amount, orderInfo, txnRef, customReturnUrl, customExpireAt, customCreatedAt) => {
  const vnp_TmnCode = process.env.VNPAY_TMN_CODE;
  const vnp_HashSecret = process.env.VNPAY_HASH_SECRET;
  const vnp_PayUrl = process.env.VNPAY_URL || 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html';
  const vnp_ReturnUrl =
    customReturnUrl || process.env.VNPAY_RETURN_URL || 'http://localhost:8081/api/bookings/vnpay-return';
  const vnp_Version = process.env.VNPAY_VERSION || '2.1.0';
  const vnp_Command = process.env.VNPAY_COMMAND || 'pay';

  const now = customCreatedAt ? new Date(customCreatedAt) : new Date();
  const expire = new Date(Math.min(now.getTime() + 15 * 60 * 1000,
    customExpireAt ? new Date(customExpireAt).getTime() : Infinity));

  const vnp_Params = {
    vnp_Version,
    vnp_Command,
    vnp_TmnCode,
    vnp_Amount: String(Math.round(amount) * 100),
    vnp_CurrCode: 'VND',
    vnp_TxnRef: txnRef,
    vnp_OrderInfo: orderInfo,
    vnp_OrderType: 'other',
    vnp_Locale: 'vn',
    vnp_ReturnUrl,
    vnp_IpAddr: getIpAddress(req),
    vnp_CreateDate: formatVNPayDate(now),
    vnp_ExpireDate: formatVNPayDate(expire),
  };

  const sortedKeys = Object.keys(vnp_Params).sort();
  const hashDataParts = [];
  const queryParts = [];

  for (const key of sortedKeys) {
    const val = vnp_Params[key];
    if (val !== undefined && val !== null && String(val).length > 0) {
      const encodedVal = encodeVNPayParam(val);
      const encodedKey = encodeVNPayParam(key);
      hashDataParts.push(`${key}=${encodedVal}`);
      queryParts.push(`${encodedKey}=${encodedVal}`);
    }
  }

  const hashData = hashDataParts.join('&');
  const vnp_SecureHash = hmacSHA512(vnp_HashSecret, hashData);
  const queryUrl = `${queryParts.join('&')}&vnp_SecureHash=${vnp_SecureHash}`;

  return `${vnp_PayUrl}?${queryUrl}`;
};

export const verifyPayment = (requestParams) => {
  const vnp_HashSecret = process.env.VNPAY_HASH_SECRET;
  const vnp_SecureHash = requestParams.vnp_SecureHash;
  if (!vnp_HashSecret || !/^[a-f0-9]{128}$/i.test(vnp_SecureHash || '')) return false;

  const params = { ...requestParams };
  delete params.vnp_SecureHashType;
  delete params.vnp_SecureHash;

  const sortedKeys = Object.keys(params).sort();
  const hashDataParts = [];

  for (const key of sortedKeys) {
    const val = params[key];
    if (val !== undefined && val !== null && String(val).length > 0) {
      hashDataParts.push(`${key}=${encodeVNPayParam(val)}`);
    }
  }

  const signValue = hmacSHA512(vnp_HashSecret, hashDataParts.join('&'));
  return crypto.timingSafeEqual(Buffer.from(signValue, 'hex'), Buffer.from(vnp_SecureHash, 'hex'));
};
