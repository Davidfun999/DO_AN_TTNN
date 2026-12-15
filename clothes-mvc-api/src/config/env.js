import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config({ path: path.resolve(process.cwd(), '.env'), quiet: true });

export const rootDir = process.cwd();
export const port = process.env.PORT || '6969';
export const host = process.env.HOST || '127.0.0.1';
export const corsOrigin = process.env.CORS_ORIGIN || 'http://localhost:3000';
export const uploadDir = path.resolve(rootDir, process.env.UPLOAD_DIR || 'public/uploads/products');
export const stagingDir = path.resolve(rootDir, '.tmp/products');

export default {
  rootDir,
  port,
  host,
  corsOrigin,
  uploadDir,
  stagingDir,
};
