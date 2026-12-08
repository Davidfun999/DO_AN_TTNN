import service from '../services/bienTheService';
import authService from '../services/authService';
import { id, jsonBody, success, listSuccess, errorResponse } from '../services/serviceSupport';

function optionalActorId(req) {
  const header = req.headers?.authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  if (!match) return null;
  try { return authService.verifyToken(match[1].trim()).sub; } catch { return null; }
}

async function list(req, res) {
  try { return listSuccess(res, await service.list(id(req.params.productId), req.query)); } catch (error) { return errorResponse(res, error); }
}
async function get(req, res) {
  try { return success(res, await service.get(id(req.params.productId), id(req.params.variantId))); } catch (error) { return errorResponse(res, error); }
}
async function create(req, res) {
  try { return success(res, await service.create(id(req.params.productId), jsonBody(req)), 201); } catch (error) { return errorResponse(res, error); }
}
async function remove(req, res) {
  try { return success(res, await service.remove(id(req.params.productId), id(req.params.variantId), req.query)); } catch (error) { return errorResponse(res, error); }
}

async function update(req, res) {
  try { return success(res, await service.update(id(req.params.productId), id(req.params.variantId), jsonBody(req), 'update')); } catch (error) { return errorResponse(res, error); }
}

async function image(req, res) {
  try { return success(res, await service.update(id(req.params.productId), id(req.params.variantId), jsonBody(req), 'image')); } catch (error) { return errorResponse(res, error); }
}

async function status(req, res) {
  try { return success(res, await service.update(id(req.params.productId), id(req.params.variantId), jsonBody(req), 'status')); } catch (error) { return errorResponse(res, error); }
}

async function threshold(req, res) {
  try { return success(res, await service.update(id(req.params.productId), id(req.params.variantId), jsonBody(req), 'threshold')); } catch (error) { return errorResponse(res, error); }
}

async function stock(req, res) {
  try { return success(res, await service.adjustStock(id(req.params.productId), id(req.params.variantId), jsonBody(req), optionalActorId(req))); } catch (error) { return errorResponse(res, error); }
}
export default { list, get, create, update, image, status, threshold, stock, remove };

