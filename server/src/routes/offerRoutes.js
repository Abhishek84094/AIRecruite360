import { Router } from 'express';
import {
  createOffer,
  listOffers,
  updateOffer,
  updateOfferStatus,
} from '../controllers/offerController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);

router.get('/', listOffers);
router.post('/', createOffer);
router.patch('/:id', updateOffer);
router.patch('/:id/status', updateOfferStatus);

export default router;
