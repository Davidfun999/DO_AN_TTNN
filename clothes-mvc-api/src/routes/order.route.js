import express from 'express';
import order from '../controllers/orderController';

const router = express.Router();
router.get('/', order.list);
router.post('/', order.create);
router.get('/:orderId', order.get);
router.post('/:orderId/cancel', order.cancel);

export default router;
