import { Router } from 'express';
import {
  createInterview,
  listInterviews,
  submitInterviewFeedback,
  updateInterview,
  updateInterviewStatus,
} from '../controllers/interviewController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);

router.get('/', listInterviews);
router.post('/', createInterview);
router.patch('/:id', updateInterview);
router.patch('/:id/status', updateInterviewStatus);
router.post('/:id/feedback', submitInterviewFeedback);

export default router;
