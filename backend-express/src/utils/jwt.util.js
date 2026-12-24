import jwt from 'jsonwebtoken';

export const generateToken = (user) => {
  const expiresInSeconds = Math.floor(
    Number(process.env.JWT_EXPIRATION || 86400000) / 1000
  );

  return jwt.sign(
    {
      sub: user.email,
      role: user.role,
    },
    process.env.JWT_SECRET,
    { expiresIn: expiresInSeconds }
  );
};

export const verifyToken = (token) => {
  try {
    return jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return null;
  }
};