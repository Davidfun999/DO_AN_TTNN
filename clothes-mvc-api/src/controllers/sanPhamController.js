import service from '../services/sanPhamService';
import { id, jsonBody, success, listSuccess, errorResponse } from '../services/serviceSupport';
import { parseMultipart } from '../middlewares/upload.middleware';

async function list(req, res) {
  try { return listSuccess(res, await service.list(req.query)); } catch (error) { return errorResponse(res, error); }
}
async function get(req, res) {
  try { return success(res, await service.get(id(req.params.productId))); } catch (error) { return errorResponse(res, error); }
}
async function create(req, res) {
  try {
    const files = await parseMultipart(req, res);
    return success(res, await service.create(req.body, files), 201);
  } catch (error) { return errorResponse(res, error); }
}
async function update(req, res) {
  try { return success(res, await service.update(id(req.params.productId), jsonBody(req))); } catch (error) { return errorResponse(res, error); }
}
async function status(req, res) {
  try { return success(res, await service.update(id(req.params.productId), jsonBody(req), 'status')); } catch (error) { return errorResponse(res, error); }
}
async function remove(req, res) {
  try { return success(res, await service.remove(id(req.params.productId))); } catch (error) { return errorResponse(res, error); }
}
async function nextCode(req, res) {
  try { return success(res, await service.nextCode(req.query)); } catch (error) { return errorResponse(res, error); }
}
export default { list, get, create, update, status, remove, nextCode };

