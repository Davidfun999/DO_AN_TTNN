import service from '../services/shipping.service';
import authService from '../services/authService';
import { errorResponse, id, jsonBody, success } from '../services/serviceSupport';

function config(_req, res) {
  return success(res, service.getGhnConfig());
}

async function provinces(_req, res) {
  try {
    return success(res, await service.getProvinces());
  } catch (error) { return errorResponse(res, error); }
}

async function districts(req, res) {
  try {
    return success(res, await service.getDistricts(req.query.provinceId));
  } catch (error) { return errorResponse(res, error); }
}

async function wards(req, res) {
  try {
    return success(res, await service.getWards(req.query.districtId));
  } catch (error) { return errorResponse(res, error); }
}

async function availableServices(req, res) {
  try {
    return success(res, await service.getAvailableServices(req.query));
  } catch (error) { return errorResponse(res, error); }
}

async function calculateFee(req, res) {
  try {
    return success(res, await service.calculateShippingFee(jsonBody(req)));
  } catch (error) { return errorResponse(res, error); }
}

async function createAdminShipment(req, res) {
  try {
    const actor = await authService.requireRoles(req, ['ADMIN', 'NHAN_VIEN']);
    const body = req.is('application/json') ? req.body : {};
    return success(res, await service.createGhnShipment(actor.MaTaiKhoan, id(req.params.orderId, 'orderId'), body), 201);
  } catch (error) { return errorResponse(res, error); }
}

async function syncAdminShipment(req, res) {
  try {
    const actor = await authService.requireRoles(req, ['ADMIN', 'NHAN_VIEN']);
    return success(res, await service.syncGhnShipment(actor.MaTaiKhoan, id(req.params.orderId, 'orderId')));
  } catch (error) { return errorResponse(res, error); }
}

async function cancelAdminShipment(req, res) {
  try {
    const actor = await authService.requireRoles(req, ['ADMIN', 'NHAN_VIEN']);
    return success(res, await service.cancelGhnShipment(actor.MaTaiKhoan, id(req.params.orderId, 'orderId')));
  } catch (error) { return errorResponse(res, error); }
}

async function tracking(req, res) {
  try {
    const user = await authService.authenticateRequest(req);
    const isStaffOrAdmin = ['ADMIN', 'NHAN_VIEN'].includes(user?.VaiTro?.TenMa);
    return success(res, await service.getOrderTracking(user.MaTaiKhoan, id(req.params.orderId, 'orderId'), isStaffOrAdmin));
  } catch (error) { return errorResponse(res, error); }
}

async function webhook(req, res) {
  try {
    const result = await service.handleGhnWebhook(jsonBody(req), req.headers);
    return res.status(200).json({ success: true, data: result });
  } catch (error) {
    return errorResponse(res, error);
  }
}

export default {
  config,
  provinces,
  districts,
  wards,
  availableServices,
  calculateFee,
  createAdminShipment,
  syncAdminShipment,
  cancelAdminShipment,
  tracking,
  webhook,
};
