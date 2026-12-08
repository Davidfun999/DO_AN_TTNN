import service from '../services/danhMucService';
import { id, jsonBody, success, listSuccess, errorResponse } from '../services/serviceSupport';

async function list(req, res) {
  try { return listSuccess(res, await service.list(req.query)); } catch (error) { return errorResponse(res, error); }
}
async function get(req, res) {
  try { return success(res, await service.get(id(req.params.id))); } catch (error) { return errorResponse(res, error); }
}
async function create(req, res) {
  try { return success(res, await service.create(jsonBody(req)), 201); } catch (error) { return errorResponse(res, error); }
}
async function update(req, res) {
  try { return success(res, await service.update(id(req.params.id), jsonBody(req))); } catch (error) { return errorResponse(res, error); }
}
async function remove(req, res) {
  try { return success(res, await service.remove(id(req.params.id))); } catch (error) { return errorResponse(res, error); }
}
async function tree(req, res) {
  try { return success(res, await service.tree(req.query)); } catch (error) { return errorResponse(res, error); }
}
async function visibility(req, res) {
  try { return success(res, await service.update(id(req.params.id), jsonBody(req), 'visibility')); } catch (error) { return errorResponse(res, error); }
}
export default { list, get, create, update, remove, tree, visibility };

