import service from '../services/storeService';
import { id, success, listSuccess, errorResponse } from '../services/serviceSupport';

async function home(_req, res) {
  try { return success(res, await service.home()); }
  catch (error) { return errorResponse(res, error); }
}

async function filters(_req, res) {
  try { return success(res, await service.filters()); }
  catch (error) { return errorResponse(res, error); }
}

async function listProducts(req, res) {
  try { return listSuccess(res, await service.listProducts(req.query)); }
  catch (error) { return errorResponse(res, error); }
}

async function getProductDetail(req, res) {
  try { return success(res, await service.getProductDetail(id(req.params.productId, 'productId'))); }
  catch (error) { return errorResponse(res, error); }
}

export default { home, filters, listProducts, getProductDetail };
