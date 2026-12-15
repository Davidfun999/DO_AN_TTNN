import express from 'express';
import auth from '../controllers/authController';

const router = express.Router();
router.post('/register', auth.register);
router.post('/login', auth.login);
router.get('/me', auth.me);
router.patch('/me', auth.updateProfile);
router.patch('/change-password', auth.changePassword);
router.post('/logout', auth.logout);

export default router;
