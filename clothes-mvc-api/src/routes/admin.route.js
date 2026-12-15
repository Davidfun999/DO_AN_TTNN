import express from 'express';
import productRouter from './product.route';
import staff from '../controllers/staffController';
import adminOrder from '../controllers/adminOrderController';

const router = express.Router();

router.use('/', productRouter);

router.get('/staff', staff.list);
router.post('/staff', staff.create);
router.patch('/staff/:staffId/status', staff.status);

router.get('/orders', adminOrder.list);
router.patch('/orders/:orderId/status', adminOrder.updateStatus);
router.patch('/orders/:orderId/cancel-requests/:requestId', adminOrder.resolveCancel);

export default router;
