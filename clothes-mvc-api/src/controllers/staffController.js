import service from '../services/staffService';
import authService from '../services/authService';
import { id, jsonBody, success, listSuccess, errorResponse } from '../services/serviceSupport';

async function list(req, res) {
  try {
    await authService.requireRoles(req, ['ADMIN']);
    return listSuccess(res, await service.list(req.query));
  } catch (error) { return errorResponse(res, error); }
}

async function create(req, res) {
  try {
    await authService.requireRoles(req, ['ADMIN']);
    return success(res, await service.create(jsonBody(req)), 201);
  } catch (error) { return errorResponse(res, error); }
}

async function status(req, res) {
  try {
    await authService.requireRoles(req, ['ADMIN']);
    return success(res, await service.updateStatus(id(req.params.staffId, 'staffId'), jsonBody(req)));
  } catch (error) { return errorResponse(res, error); }
}

export default { list, create, status };
