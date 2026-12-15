import service from '../services/anhSanPhamService';
import { id, jsonBody, success, listSuccess, errorResponse } from '../services/serviceSupport';
import { parseMultipart } from '../middlewares/upload.middleware';

async function list(req, res) {
  try { return listSuccess(res, await service.list(id(req.params.productId), req.query)); } catch (error) { return errorResponse(res, error); }
}
async function get(req, res) {
  try { return success(res, await service.get(id(req.params.productId), id(req.params.imageId))); } catch (error) { return errorResponse(res, error); }
}
async function create(req, res) {
  try {
    const productId = id(req.params.productId);
    const files = await parseMultipart(req, res);
    return success(res, await service.create(productId, req.body, files), 201);
  } catch (error) { return errorResponse(res, error); }
}
async function replace(req, res) {
  try {
    const productId = id(req.params.productId);
    const imageId = id(req.params.imageId);
    const files = await parseMultipart(req, res, true);
    return success(res, await service.replace(productId, imageId, req.body, files));
  } catch (error) { return errorResponse(res, error); }
}
async function status(req, res) {
  try { return success(res, await service.status(id(req.params.productId), id(req.params.imageId), jsonBody(req))); } catch (error) { return errorResponse(res, error); }
}
async function remove(req, res) {
  try { return success(res, await service.remove(id(req.params.productId), id(req.params.imageId))); } catch (error) { return errorResponse(res, error); }
}
export default { list, get, create, replace, status, remove };

