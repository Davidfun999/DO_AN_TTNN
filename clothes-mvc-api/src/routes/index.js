import home from '../controllers/home.controller';
import authRouter from './auth.route';
import storeRouter from './store.route';
import cartRouter from './cart.route';
import addressRouter from './address.route';
import orderRouter from './order.route';
import paymentRouter from './payment.route';
import shippingRouter from './shipping.route';
import adminRouter from './admin.route';

export default function initRoutes(app) {
  app.get('/', home.index);
  app.get('/api/health', home.health);
  app.get('/api/schema', home.schema);
  app.get('/uploads/products/:filename', home.image);

  app.use('/api/auth', authRouter);
  app.use('/api/store', storeRouter);
  app.use('/api/cart', cartRouter);
  app.use('/api/addresses', addressRouter);
  app.use('/api/orders', orderRouter);
  app.use('/api/payments', paymentRouter);
  app.use('/api/shipping', shippingRouter);
  app.use('/api/admin', adminRouter);
}
