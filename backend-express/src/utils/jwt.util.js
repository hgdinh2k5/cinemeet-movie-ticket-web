import jwt from 'jsonwebtoken';

export const generateToken = (user) => {
  const configuredLifetime = process.env.JWT_EXPIRES_IN?.trim();
  // Keep numeric millisecond values compatible with the existing env example.
  const expiresIn = configuredLifetime && !/^\d+$/.test(configuredLifetime)
    ? configuredLifetime
    : Math.floor(Number(configuredLifetime || process.env.JWT_EXPIRATION || 86400000) / 1000);

  return jwt.sign(
    {
      sub: user.email,
      role: user.role,
    },
    process.env.JWT_SECRET,
    { expiresIn }
  );
};

export const verifyToken = (token) => {
  try {
    return jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return null;
  }
};
