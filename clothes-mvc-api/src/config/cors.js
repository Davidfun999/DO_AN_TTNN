import cors from 'cors';
import { corsOrigin } from './env';

export function createCorsMiddleware() {
  return cors({ origin: process.env.CORS_ORIGIN || corsOrigin });
}

export default createCorsMiddleware;
