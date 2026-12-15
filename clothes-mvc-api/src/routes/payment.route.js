import express from 'express';
import payment from '../controllers/paymentController';

const router = express.Router();
router.get('/bank-transfer/config', payment.bankTransferConfig);
router.post('/sepay/webhook', payment.webhook);

export default router;
