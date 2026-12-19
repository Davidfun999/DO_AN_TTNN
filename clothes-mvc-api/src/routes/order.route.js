import express from 'express';
import order from '../controllers/orderController';
import shipping from '../controllers/shippingController';

const router = express.Router();
router.get('/', order.list);
router.post('/', order.create);
router.get('/:orderId', order.get);
router.get('/:orderId/tracking', shipping.tracking);
router.post('/:orderId/cancel', order.cancel);

export default router;
