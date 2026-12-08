import service from '../services/cartService';
import authService from '../services/authService';
import { id, jsonBody, success, errorResponse } from '../services/serviceSupport';

function cartContext(req) {
  let userId = null;
  const header = req.headers?.authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  if (match) {
    try { userId = authService.verifyToken(match[1].trim()).sub; } catch { userId = null; }
  }
  const sessionId = req.headers?.['x-cart-session'] || '';
  return { userId, sessionId: typeof sessionId === 'string' ? sessionId : '' };
}

async function get(req, res) {
  try { return success(res, await service.getCart(cartContext(req))); }
  catch (error) { return errorResponse(res, error); }
}

async function addItem(req, res) {
  try { return success(res, await service.addItem(cartContext(req), jsonBody(req)), 201); }
  catch (error) { return errorResponse(res, error); }
}

async function updateItem(req, res) {
  try { return success(res, await service.updateItem(cartContext(req), id(req.params.variantId, 'variantId'), jsonBody(req))); }
  catch (error) { return errorResponse(res, error); }
}

async function removeItem(req, res) {
  try { return success(res, await service.removeItem(cartContext(req), id(req.params.variantId, 'variantId'))); }
  catch (error) { return errorResponse(res, error); }
}

async function clear(req, res) {
  try { return success(res, await service.clearCart(cartContext(req))); }
  catch (error) { return errorResponse(res, error); }
}

export default { get, addItem, updateItem, removeItem, clear };
