import express from 'express';
import address from '../controllers/addressController';

const router = express.Router();
router.get('/', address.list);
router.post('/', address.create);
router.patch('/:addressId', address.update);
router.delete('/:addressId', address.remove);

export default router;
