import { Router } from 'express';
import { verifySessionToken } from '../middleware/verify-session-token';
import {
    addLocation,
    editLocation,
    previewAvailability,
    readSettings,
    removeLocation,
    updateAppEnabled,
    updateSection,
} from '../controllers/delivery-settings.controller';

const router = Router();

// Every route needs a valid token. A "support" staff user can only use GET.
router.use(verifySessionToken);

router.get('/', readSettings);
router.get('/preview', previewAvailability);
router.put('/app', updateAppEnabled);
router.post('/pickup-locations', addLocation);
router.put('/pickup-locations/:id', editLocation);
router.delete('/pickup-locations/:id', removeLocation);
router.put('/:section', updateSection); // general | pickup | local_delivery | shipping

export default router;