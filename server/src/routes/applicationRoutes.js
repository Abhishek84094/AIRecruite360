import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import {
  downloadApplicationFile,
  getApplication,
  listApplications,
  lookupApplicationStatus,
  submitApplication,
  updateApplicationStage,
} from '../controllers/applicationController.js';
import { requireAuth } from '../middleware/auth.js';
import { applicationUpload } from '../middleware/upload.js';

const router = Router();

const applyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.isTest ? 1000 : 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many application submissions from this IP. Please try again later.',
  },
});

const statusLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.isTest ? 1000 : 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many status lookup attempts. Please wait a few minutes.',
  },
});

// Public routes
router.post('/', applyLimiter, applicationUpload, submitApplication);
router.get('/:id/status', statusLimiter, lookupApplicationStatus);

// Recruiter-only routes
router.get('/', requireAuth, listApplications);
router.get('/:id', requireAuth, getApplication);
router.patch('/:id/stage', requireAuth, updateApplicationStage);
router.get('/:id/files/:kind', requireAuth, downloadApplicationFile);

export default router;
