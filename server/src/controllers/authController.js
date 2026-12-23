import bcrypt from 'bcryptjs';
import { AUTH_COOKIE_NAME, env } from '../config/env.js';
import { User } from '../models/User.js';
import { recordActivity } from '../services/activityService.js';
import { AppError, asyncHandler, sendSuccess } from '../utils/http.js';
import { signAuthToken } from '../utils/tokens.js';
import {
  changePasswordSchema,
  loginSchema,
  registerSchema,
  updateProfileSchema,
} from '../validators/schemas.js';

function getCookieOptions() {
  const isHttpsClient = env.clientUrl.startsWith('https://');
  const resolvedSameSite =
    env.cookieSameSite === 'auto'
      ? env.isProd && isHttpsClient
        ? 'none'
        : 'lax'
      : env.cookieSameSite;
  const secure = resolvedSameSite === 'none' ? true : env.isProd;
  return {
    httpOnly: true,
    sameSite: resolvedSameSite,
    secure,
    path: '/',
  };
}

function setAuthCookie(res, token) {
  res.cookie(AUTH_COOKIE_NAME, token, {
    ...getCookieOptions(),
    maxAge: 24 * 60 * 60 * 1000,
  });
}

export const register = asyncHandler(async (req, res) => {
  if (!env.allowPublicRegistration) {
    throw new AppError('Public recruiter registration is disabled on this server.', 403);
  }
  const input = registerSchema.parse(req.body);
  const existing = await User.findOne({ email: input.email });
  if (existing) {
    throw new AppError('An account with this email already exists.', 409, [
      { field: 'email', message: 'Email is already registered' },
    ]);
  }

  const passwordHash = await bcrypt.hash(input.password, 12);
  const user = await User.create({
    name: input.name,
    email: input.email,
    passwordHash,
    role: 'recruiter',
    organizationName: input.organizationName,
    jobTitle: input.jobTitle,
  });

  const token = signAuthToken({ sub: user._id.toString(), role: user.role });
  setAuthCookie(res, token);

  return sendSuccess(res, { user: user.toJSON() }, 'Account created successfully', 201);
});

export const login = asyncHandler(async (req, res) => {
  const input = loginSchema.parse(req.body);
  const user = await User.findOne({ email: input.email });
  if (!user) {
    throw new AppError('Invalid email or password.', 401);
  }

  const isMatch = await bcrypt.compare(input.password, user.passwordHash);
  if (!isMatch) {
    throw new AppError('Invalid email or password.', 401);
  }

  const token = signAuthToken({ sub: user._id.toString(), role: user.role });
  setAuthCookie(res, token);

  return sendSuccess(res, { user: user.toJSON() }, 'Signed in successfully');
});

export const logout = asyncHandler(async (_req, res) => {
  res.clearCookie(AUTH_COOKIE_NAME, getCookieOptions());
  return sendSuccess(res, {}, 'Signed out successfully');
});

export const session = asyncHandler(async (req, res) => {
  return sendSuccess(res, {
    authenticated: Boolean(req.user),
    user: req.user ? req.user.toJSON() : null,
  });
});

export const me = asyncHandler(async (req, res) => {
  return sendSuccess(res, { user: req.user.toJSON() }, 'Current user retrieved');
});

export const updateProfile = asyncHandler(async (req, res) => {
  const input = updateProfileSchema.parse(req.body);
  const user = await User.findById(req.user._id);
  if (!user) {
    throw new AppError('User not found.', 404);
  }

  if (input.name !== undefined) user.name = input.name;
  if (input.organizationName !== undefined) user.organizationName = input.organizationName;
  if (input.jobTitle !== undefined) user.jobTitle = input.jobTitle;
  if (input.preferences) {
    user.preferences = {
      ...user.preferences.toObject?.(),
      ...user.preferences,
      ...input.preferences,
    };
  }
  await user.save();

  await recordActivity({
    actor: user,
    action: 'profile.updated',
    category: 'settings',
    entityType: 'User',
    entityId: user._id,
    summary: `${user.name} updated account profile settings.`,
  });

  return sendSuccess(res, { user: user.toJSON() }, 'Profile updated successfully');
});

export const changePassword = asyncHandler(async (req, res) => {
  const input = changePasswordSchema.parse(req.body);
  const user = await User.findById(req.user._id);
  if (!user) {
    throw new AppError('User not found.', 404);
  }

  const isMatch = await bcrypt.compare(input.currentPassword, user.passwordHash);
  if (!isMatch) {
    throw new AppError('Current password is incorrect.', 400, [
      { field: 'currentPassword', message: 'Current password is incorrect' },
    ]);
  }

  user.passwordHash = await bcrypt.hash(input.newPassword, 12);
  await user.save();

  await recordActivity({
    actor: user,
    action: 'password.changed',
    category: 'settings',
    entityType: 'User',
    entityId: user._id,
    summary: `${user.name} changed their account password.`,
  });

  return sendSuccess(res, {}, 'Password updated successfully');
});
