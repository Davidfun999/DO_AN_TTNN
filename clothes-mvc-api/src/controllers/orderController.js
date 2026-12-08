import service from '../services/orderService';
import authService from '../services/authService';
import { id, jsonBody, success, listSuccess, errorResponse } from '../services/serviceSupport';

async function create(req, res) {
  try {
    const account = await authService.authenticateRequest(req);
    return success(res, await service.placeOrder(account.MaTaiKhoan, jsonBody(req)), 201);
  } catch (error) { return errorResponse(res, error); }
}

async function list(req, res) {
  try {
    const account = await authService.authenticateRequest(req);
    return listSuccess(res, await service.listOrders(account.MaTaiKhoan, req.query));
  } catch (error) { return errorResponse(res, error); }
}

async function get(req, res) {
  try {
    const account = await authService.authenticateRequest(req);
    return success(res, await service.getOrder(account.MaTaiKhoan, id(req.params.orderId, 'orderId')));
  } catch (error) { return errorResponse(res, error); }
}

async function cancel(req, res) {
  try {
    const account = await authService.authenticateRequest(req);
    return success(res, await service.cancelOrder(account.MaTaiKhoan, id(req.params.orderId, 'orderId'), jsonBody(req)));
  } catch (error) { return errorResponse(res, error); }
}

export default { create, list, get, cancel };
