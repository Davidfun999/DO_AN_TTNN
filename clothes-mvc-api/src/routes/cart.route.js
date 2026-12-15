import express from 'express';
import cart from '../controllers/cartController';

const router = express.Router();
router.get('/', cart.get);
router.post('/items', cart.addItem);
router.patch('/items/:variantId', cart.updateItem);
router.delete('/items/:variantId', cart.removeItem);
router.delete('/', cart.clear);

export default router;
