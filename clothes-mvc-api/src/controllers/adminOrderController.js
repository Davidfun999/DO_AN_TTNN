import service from '../services/orderService';
import authService from '../services/authService';
import { id, jsonBody, success, listSuccess, errorResponse } from '../services/serviceSupport';

async function list(req, res) {
  try {
    await authService.requireRoles(req, ['ADMIN', 'NHAN_VIEN']);
    return listSuccess(res, await service.listAllOrders(req.query));
  } catch (error) { return errorResponse(res, error); }
}

async function updateStatus(req, res) {
  try {
    const actor = await authService.requireRoles(req, ['ADMIN', 'NHAN_VIEN']);
    return success(res, await service.updateOrderStatus(actor.MaTaiKhoan, id(req.params.orderId, 'orderId'), jsonBody(req)));
  } catch (error) { return errorResponse(res, error); }
}

async function resolveCancel(req, res) {
  try {
    const actor = await authService.requireRoles(req, ['ADMIN', 'NHAN_VIEN']);
    return success(res, await service.resolveCancelRequest(
      actor.MaTaiKhoan,
      id(req.params.orderId, 'orderId'),
      id(req.params.requestId, 'requestId'),
      jsonBody(req),
    ));
  } catch (error) { return errorResponse(res, error); }
}

export default { list, updateStatus, resolveCancel };
