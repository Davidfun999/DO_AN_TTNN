import express from 'express';
import categories from '../controllers/danhMucController';
import sizes from '../controllers/kichCoController';
import colors from '../controllers/mauSacController';
import products from '../controllers/sanPhamController';
import images from '../controllers/anhSanPhamController';
import variants from '../controllers/bienTheController';
import home from '../controllers/home.controller';
import auth from '../controllers/authController';
import store from '../controllers/storeController';
import cart from '../controllers/cartController';
import address from '../controllers/addressController';
import order from '../controllers/orderController';
import staff from '../controllers/staffController';
import adminOrder from '../controllers/adminOrderController';
import payment from '../controllers/paymentController';

const authRouter = express.Router();
authRouter.post('/register', auth.register);
authRouter.post('/login', auth.login);
authRouter.get('/me', auth.me);
authRouter.patch('/me', auth.updateProfile);
authRouter.patch('/change-password', auth.changePassword);
authRouter.post('/logout', auth.logout);

const storeRouter = express.Router();
storeRouter.get('/home', store.home);
storeRouter.get('/filters', store.filters);
storeRouter.get('/products', store.listProducts);
storeRouter.get('/products/:productId', store.getProductDetail);

const cartRouter = express.Router();
cartRouter.get('/', cart.get);
cartRouter.post('/items', cart.addItem);
cartRouter.patch('/items/:variantId', cart.updateItem);
cartRouter.delete('/items/:variantId', cart.removeItem);
cartRouter.delete('/', cart.clear);

const addressRouter = express.Router();
addressRouter.get('/', address.list);
addressRouter.post('/', address.create);
addressRouter.patch('/:addressId', address.update);
addressRouter.delete('/:addressId', address.remove);

const orderRouter = express.Router();
orderRouter.get('/', order.list);
orderRouter.post('/', order.create);
orderRouter.get('/:orderId', order.get);
orderRouter.post('/:orderId/cancel', order.cancel);

const paymentRouter = express.Router();
paymentRouter.get('/bank-transfer/config', payment.bankTransferConfig);
paymentRouter.post('/sepay/webhook', payment.webhook);

const router = express.Router();
router.get('/categories/tree', categories.tree);
router.patch('/categories/:id/visibility', categories.visibility);
router.patch('/sizes/order', sizes.order);
for (const [url, controller] of [['categories', categories], ['sizes', sizes], ['colors', colors]]) {
  router.get(`/${url}`, controller.list);
  router.get(`/${url}/:id`, controller.get);
  router.post(`/${url}`, controller.create);
  router.patch(`/${url}/:id`, controller.update);
  router.delete(`/${url}/:id`, controller.remove);
}
router.get('/products', products.list);
router.get('/products/next-code', products.nextCode);
router.get('/products/:productId', products.get);
router.post('/products', products.create);
router.patch('/products/:productId', products.update);
router.patch('/products/:productId/status', products.status);
router.delete('/products/:productId', products.remove);

const imageUrl = '/products/:productId/images';
router.get(imageUrl, images.list);
router.get(`${imageUrl}/:imageId`, images.get);
router.post(imageUrl, images.create);
router.patch(`${imageUrl}/:imageId/file`, images.replace);
router.patch(`${imageUrl}/:imageId/status`, images.status);
router.delete(`${imageUrl}/:imageId`, images.remove);

const variantUrl = '/products/:productId/variants';
router.get(variantUrl, variants.list);
router.get(`${variantUrl}/:variantId`, variants.get);
router.post(variantUrl, variants.create);
router.patch(`${variantUrl}/:variantId`, variants.update);
router.patch(`${variantUrl}/:variantId/image`, variants.image);
router.patch(`${variantUrl}/:variantId/status`, variants.status);
router.patch(`${variantUrl}/:variantId/threshold`, variants.threshold);
router.patch(`${variantUrl}/:variantId/stock`, variants.stock);
router.delete(`${variantUrl}/:variantId`, variants.remove);

router.get('/staff', staff.list);
router.post('/staff', staff.create);
router.patch('/staff/:staffId/status', staff.status);

router.get('/orders', adminOrder.list);
router.patch('/orders/:orderId/status', adminOrder.updateStatus);
router.patch('/orders/:orderId/cancel-requests/:requestId', adminOrder.resolveCancel);

export default function initWebRouter(app) {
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
  app.use('/api/admin', router);
}
