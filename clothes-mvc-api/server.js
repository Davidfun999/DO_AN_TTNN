import './src/config/env';
import app, { createApp } from './src/app';
import { db, connectDB } from './src/config/db';
import { initUploads } from './src/services/image.service';
import { integer } from './src/utils/validation.util';

export { app, createApp };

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
