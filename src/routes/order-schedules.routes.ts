import { Router } from 'express';
import { listOrders } from '../controllers/order-schedules.controller';
import { verifySessionToken } from '../middleware/verify-session-token';

const router = Router();

router.use(verifySessionToken);
router.get('/', listOrders);

export default router;