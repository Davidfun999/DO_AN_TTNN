import service from '../services/bankTransferService';
import { ApiError, success, errorResponse } from '../services/serviceSupport';

function bankTransferConfig(_req, res) {
  try { return success(res, service.getBankTransferConfig()); }
  catch (error) { return errorResponse(res, error); }
}

async function webhook(req, res) {
  if (!req.is('application/json')) {
    return res.status(415).json({ success: false, message: 'Content-Type application/json is required' });
  }
  try {
    await service.receiveWebhook(req.headers, req.body);
    return res.status(200).json({ success: true });
  } catch (error) {
    if (error instanceof ApiError) {
      return res.status(error.status).json({ success: false, message: error.message });
    }
    console.error('SePay webhook processing failed:', error.original?.code || error.code || error.name);
    return res.status(500).json({ success: false, message: 'Webhook processing failed' });
  }
}

export default { bankTransferConfig, webhook };
