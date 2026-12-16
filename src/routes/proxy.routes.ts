// Storefront routes. Shopify forwards  https://<shop>/apps/<subpath>/...  to  <APP_HOST>/proxy/...
import { Router } from 'express';
import { availability, widgetConfig } from '../controllers/proxy.controller';
import { verifyAppProxy } from '../middleware/verify-app-proxy';
import { proxyLimiter } from '../middleware/rate-limit';

const router = Router();

// The signature is checked first. The limit then counts per shop (the shop is signed).
router.use(verifyAppProxy);
router.use(proxyLimiter);
router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store'); // dates depend on the time of the request
    next();
});

router.get('/config', widgetConfig);
router.get('/availability', availability);

export default router;