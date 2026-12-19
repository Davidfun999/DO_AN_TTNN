import express from 'express';
import productRouter from './product.route';
import staff from '../controllers/staffController';
import adminOrder from '../controllers/adminOrderController';
import shipping from '../controllers/shippingController';

const router = express.Router();

router.use('/', productRouter);

router.get('/staff', staff.list);
router.post('/staff', staff.create);
router.patch('/staff/:staffId/status', staff.status);

router.get('/orders', adminOrder.list);
router.patch('/orders/:orderId/status', adminOrder.updateStatus);
router.patch('/orders/:orderId/cancel-requests/:requestId', adminOrder.resolveCancel);
router.post('/orders/:orderId/ghn/create', shipping.createAdminShipment);
router.post('/orders/:orderId/ghn/sync', shipping.syncAdminShipment);
router.post('/orders/:orderId/ghn/cancel', shipping.cancelAdminShipment);

export default router;
