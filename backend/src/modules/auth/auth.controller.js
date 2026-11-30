import { sendSuccess } from '../../utils/response.js';
import * as authService from './auth.service.js';

export async function register(req, res, next) {
  try {
    const result = await authService.registerUser(req.body);
    return sendSuccess(res, result, 'Registration successful', 201);
  } catch (err) {
    return next(err);
  }
}

export async function login(req, res, next) {
  try {
    const result = await authService.loginUser(req.body);
    return sendSuccess(res, result, 'Login successful', 200);
  } catch (err) {
    return next(err);
  }
}

export async function logout(_req, res) {
  return sendSuccess(res, null, 'Logged out successfully', 200);
}

export async function me(req, res, next) {
  try {
    const result = await authService.getMe(req.user.id);
    return sendSuccess(res, result, 'Profile fetched', 200);
  } catch (err) {
    return next(err);
  }
}

export async function updateMe(req, res, next) {
  try {
    const result = await authService.updateProfile(req.user.id, req.body);
    return sendSuccess(res, result, 'Profile updated', 200);
  } catch (err) {
    return next(err);
  }
}
