import service from '../services/authService';
import { jsonBody, success, errorResponse } from '../services/serviceSupport';

async function register(req, res) {
  try { return success(res, await service.register(jsonBody(req)), 201); }
  catch (error) { return errorResponse(res, error); }
}

async function login(req, res) {
  try { return success(res, await service.login(jsonBody(req))); }
  catch (error) { return errorResponse(res, error); }
}

async function me(req, res) {
  try {
    const account = await service.authenticateRequest(req);
    return success(res, service.me(account));
  } catch (error) { return errorResponse(res, error); }
}

async function updateProfile(req, res) {
  try {
    const account = await service.authenticateRequest(req);
    return success(res, await service.updateProfile(account, jsonBody(req)));
  } catch (error) { return errorResponse(res, error); }
}

async function changePassword(req, res) {
  try {
    const account = await service.authenticateRequest(req);
    return success(res, await service.changePassword(account, jsonBody(req)));
  } catch (error) { return errorResponse(res, error); }
}

async function logout(req, res) {
  try {
    await service.authenticateRequest(req);
    return success(res, { loggedOut: true });
  } catch (error) { return errorResponse(res, error); }
}

export default { register, login, me, updateProfile, changePassword, logout };
