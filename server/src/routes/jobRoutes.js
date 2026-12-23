import { Router } from 'express';
import {
  createJob,
  deleteJob,
  duplicateJob,
  getJob,
  listJobs,
  updateJob,
  updateJobStatus,
} from '../controllers/jobController.js';
import { optionalAuth, requireAuth } from '../middleware/auth.js';

const router = Router();

// Public GET returns only Active jobs; authenticated recruiter sees all with filters & counts
router.get('/', optionalAuth, listJobs);
router.get('/:id', optionalAuth, getJob);

router.post('/', requireAuth, createJob);
router.patch('/:id', requireAuth, updateJob);
router.patch('/:id/status', requireAuth, updateJobStatus);
router.post('/:id/duplicate', requireAuth, duplicateJob);
router.delete('/:id', requireAuth, deleteJob);

export default router;
