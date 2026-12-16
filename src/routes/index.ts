import { Router } from 'express';
import storeRoutes from './store.routes';
import deliverySettingsRoutes from './delivery-settings.routes';

const router = Router();

router.use('/store', storeRoutes);
router.use('/delivery-settings', deliverySettingsRoutes);

export default router;