import { AUTH_COOKIE_NAME } from '../config/env.js';
import { User } from '../models/User.js';
import { AppError, asyncHandler } from '../utils/http.js';
import { verifyAuthToken } from '../utils/tokens.js';

function extractToken(req) {
  if (req.cookies && req.cookies[AUTH_COOKIE_NAME]) {
    return req.cookies[AUTH_COOKIE_NAME];
  }
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

export const optionalAuth = asyncHandler(async (req, _res, next) => {
  const token = extractToken(req);
  if (!token) {
    req.user = null;
    return next();
  }
  try {
    const decoded = verifyAuthToken(token);
    const user = await User.findById(decoded.sub).select('-passwordHash');
    req.user = user || null;
  } catch {
    req.user = null;
  }
  return next();
});

export const requireAuth = asyncHandler(async (req, _res, next) => {
  const token = extractToken(req);
  if (!token) {
    throw new AppError('Authentication required. Please sign in.', 401);
  }
  let decoded;
  try {
    decoded = verifyAuthToken(token);
  } catch {
    throw new AppError('Session is invalid or expired. Please sign in again.', 401);
  }
  const user = await User.findById(decoded.sub).select('-passwordHash');
  if (!user) {
    throw new AppError('User account no longer exists.', 401);
  }
  req.user = user;
  return next();
});

export function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401));
    }
    if (!roles.includes(req.user.role)) {
      return next(new AppError('You do not have permission to perform this action.', 403));
    }
    return next();
  };
}
