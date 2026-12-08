import service from '../services/addressService';
import authService from '../services/authService';
import { id, jsonBody, success, errorResponse } from '../services/serviceSupport';

async function list(req, res) {
  try {
    const account = await authService.authenticateRequest(req);
    return success(res, await service.list(account.MaTaiKhoan));
  } catch (error) { return errorResponse(res, error); }
}

async function create(req, res) {
  try {
    const account = await authService.authenticateRequest(req);
    return success(res, await service.create(account.MaTaiKhoan, jsonBody(req)), 201);
  } catch (error) { return errorResponse(res, error); }
}

async function update(req, res) {
  try {
    const account = await authService.authenticateRequest(req);
    return success(res, await service.update(account.MaTaiKhoan, id(req.params.addressId, 'addressId'), jsonBody(req)));
  } catch (error) { return errorResponse(res, error); }
}

async function remove(req, res) {
  try {
    const account = await authService.authenticateRequest(req);
    return success(res, await service.remove(account.MaTaiKhoan, id(req.params.addressId, 'addressId')));
  } catch (error) { return errorResponse(res, error); }
}

export default { list, create, update, remove };
