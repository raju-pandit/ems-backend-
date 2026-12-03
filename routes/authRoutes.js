import express from 'express';
import { getCurrentUser, loginUser, registerUser } from '../controllers/authController.js';

const router = express.Router();

router.post('/login', loginUser);
router.post('/register', registerUser);
router.get('/me', getCurrentUser);

export default router;
