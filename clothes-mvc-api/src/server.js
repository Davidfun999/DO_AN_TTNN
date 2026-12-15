import express from 'express';
import cors from 'cors';
import db from './models';
import connectDB from './config/connectDB';
import viewEngine from './config/viewEngine';
import { initUploads } from './config/uploadConfig';
import initWebRouter from './route/web';
import { ApiError, errorResponse, integer } from './services/serviceSupport';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('query parser', 'simple');
  app.use(cors({ origin: process.env.CORS_ORIGIN || 'http://localhost:3000' }));
  const parser = express.json({ limit: '256kb' });
  const rawWebhookParser = express.raw({ type: '*/*', limit: '256kb' });
  app.use((req, res, next) => {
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
        return errorResponse(res, new ApiError(status, status === 413 ? 'BODY_TOO_LARGE' : status === 415 ? 'UNSUPPORTED_CONTENT_TYPE' : 'INVALID_JSON', status === 413 ? 'Body vượt giới hạn 256 KiB' : status === 415 ? 'Encoding JSON không hỗ trợ' : 'JSON không hợp lệ'));
      }
      return next();
    });
  });
  viewEngine(app);
  initWebRouter(app);
  app.use((_req, res) => errorResponse(res, new ApiError(404, 'ENDPOINT_NOT_FOUND', 'Không tìm thấy endpoint')));
  return app;
}
export const app = createApp();

export async function start() {
  const port = integer(process.env.PORT || '6969', 'PORT', { min: 1, max: 65535 });
  const host = process.env.HOST || '127.0.0.1';
  await connectDB();
  await initUploads();
  const server = await new Promise((resolve, reject) => {
    const listener = app.listen(port, host, () => resolve(listener));
    listener.once('error', reject);
  });
  console.log(`Database connected. Admin catalog API: http://${host}:${port}/api/admin`);
  return server;
}

if (require.main === module) {
  let server;
  let stopping = false;
  const shutdown = async () => {
    if (stopping) return;
    stopping = true;
    if (server) await new Promise(resolve => server.close(resolve));
    await db.sequelize.close();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  start().then(listener => { server = listener; }).catch(async error => {
    console.error('Startup failed:', error.original?.code || error.code || error.name);
    await db.sequelize.close();
    process.exitCode = 1;
  });
}
export default app;
