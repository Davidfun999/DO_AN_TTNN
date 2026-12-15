import express from 'express';
import createCorsMiddleware from './config/cors';
import viewEngine from './config/viewEngine';
import initRoutes from './routes';
import {
  createBodyParserMiddleware,
  notFoundMiddleware,
  errorHandlerMiddleware,
} from './middlewares/error.middleware';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('query parser', 'simple');
  app.use(createCorsMiddleware());
  app.use(createBodyParserMiddleware());
  viewEngine(app);
  initRoutes(app);
  app.use(notFoundMiddleware);
  app.use(errorHandlerMiddleware);
  return app;
}

export const app = createApp();
export default app;
