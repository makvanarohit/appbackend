import { Router } from 'express';
import storeRoutes from './store.routes';
import deliverySettingsRoutes from './delivery-settings.routes';
import orderSchedulesRoutes from './order-schedules.routes';

const router = Router();

router.use('/store', storeRoutes);
router.use('/delivery-settings', deliverySettingsRoutes);
router.use('/order-schedules', orderSchedulesRoutes);

export default router;