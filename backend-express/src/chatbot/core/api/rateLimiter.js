const WINDOW_MS = 60 * 1000;
const GUEST_LIMIT = 10;
const CUSTOMER_LIMIT = 30;
const buckets = new Map();

const getClientIp = (req) => {
  const forwarded = req.headers['x-forwarded-for'];
  if (forwarded) return String(forwarded).split(',')[0].trim();
  return req.ip || req.socket?.remoteAddress || 'unknown';
};

export const chatbotRateLimiter = (req, res, next) => {
  const isAuthCustomer = Boolean(req.user?.role === 'CUSTOMER' && req.user?.email);
  const key = isAuthCustomer ? `cust:${req.user.email}` : `guest:${getClientIp(req)}`;
  const limit = isAuthCustomer ? CUSTOMER_LIMIT : GUEST_LIMIT;
  const now = Date.now();

  const list = (buckets.get(key) || []).filter((ts) => now - ts < WINDOW_MS);
  if (list.length >= limit) {
    return res.status(429).json({
      message: 'Bạn gửi tin nhắn hơi nhanh. Vui lòng chờ khoảng 1 phút rồi thử lại nhé!',
    });
  }

  list.push(now);
  buckets.set(key, list);

  // Light periodic cleanup
  if (buckets.size > 500) {
    for (const [k, vals] of buckets.entries()) {
      const alive = vals.filter((ts) => now - ts < WINDOW_MS);
      if (alive.length === 0) buckets.delete(k);
      else buckets.set(k, alive);
    }
  }

  next();
};
