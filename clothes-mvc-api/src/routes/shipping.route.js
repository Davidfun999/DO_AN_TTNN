import express from 'express';
import shipping from '../controllers/shippingController';

const router = express.Router();
router.get('/config', shipping.config);
router.get('/provinces', shipping.provinces);
router.get('/districts', shipping.districts);
router.get('/wards', shipping.wards);
router.get('/services', shipping.availableServices);
router.post('/fee', shipping.calculateFee);
router.post('/ghn/webhook', shipping.webhook);

export default router;
