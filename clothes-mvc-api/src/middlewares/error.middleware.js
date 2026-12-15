import express from 'express';
import { ApiError } from '../utils/apiError';
import { errorResponse } from '../utils/response.util';

export function createBodyParserMiddleware() {
  const parser = express.json({ limit: '256kb' });
  const rawWebhookParser = express.raw({ type: '*/*', limit: '256kb' });

  return (req, res, next) => {
    try { decodeURI(req.path); } catch {
      return errorResponse(res, new ApiError(400, 'INVALID_URL', 'URL không hợp lệ'));
    }
    const isBankTransferWebhook = req.method === 'POST' && req.path === '/api/payments/sepay/webhook';
    const selectedParser = isBankTransferWebhook ? rawWebhookParser : parser;
    return selectedParser(req, res, error => {
      if (error) {
        const status = error.status === 413 ? 413 : error.status === 415 ? 415 : 400;
        if (isBankTransferWebhook) {
          return res.status(status).json({ success: false, message: 'Webhook body không hợp lệ' });
        }
        return errorResponse(
          res,
          new ApiError(
            status,
            status === 413 ? 'BODY_TOO_LARGE' : status === 415 ? 'UNSUPPORTED_CONTENT_TYPE' : 'INVALID_JSON',
            status === 413 ? 'Body vượt giới hạn 256 KiB' : status === 415 ? 'Encoding JSON không hỗ trợ' : 'JSON không hợp lệ',
          ),
        );
      }
      return next();
    });
  };
}

export function notFoundMiddleware(_req, res) {
  return errorResponse(res, new ApiError(404, 'ENDPOINT_NOT_FOUND', 'Không tìm thấy endpoint'));
}

export function errorHandlerMiddleware(error, _req, res, _next) {
  return errorResponse(res, error);
}

export default {
  createBodyParserMiddleware,
  notFoundMiddleware,
  errorHandlerMiddleware,
};
