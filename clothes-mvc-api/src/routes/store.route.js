import express from 'express';
import store from '../controllers/storeController';

const router = express.Router();
router.get('/home', store.home);
router.get('/filters', store.filters);
router.get('/products', store.listProducts);
router.get('/products/:productId', store.getProductDetail);

export default router;
