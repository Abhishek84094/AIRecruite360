import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import {
  analyzeDropoff,
  askAssistant,
  getAiStatus,
  getEvaluation,
  runEvaluation,
} from '../controllers/aiController.js';
import { listActivities, listMyFeedback, submitFeedback } from '../controllers/miscController.js';
import { getEmailStatus, verifyAndSendTestEmail } from '../services/email/emailService.js';
import { asyncHandler, sendSuccess } from '../utils/http.js';
import { requireAuth } from '../middleware/auth.js';

const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: env.isTest ? 500 : 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many AI requests. Please wait a minute before trying again.',
  },
});

export const aiRouter = Router();
aiRouter.use(requireAuth);
aiRouter.get('/status', getAiStatus);
aiRouter.get('/evaluations/:applicationId', getEvaluation);
aiRouter.post('/evaluations/:applicationId', aiLimiter, runEvaluation);
aiRouter.post('/assistant', aiLimiter, askAssistant);
aiRouter.post('/dropoff-analysis', aiLimiter, analyzeDropoff);

export const activityRouter = Router();
activityRouter.use(requireAuth);
activityRouter.get('/', listActivities);

export const feedbackRouter = Router();
feedbackRouter.use(requireAuth);
feedbackRouter.post('/', submitFeedback);
feedbackRouter.get('/mine', listMyFeedback);

export const emailRouter = Router();
emailRouter.use(requireAuth);
emailRouter.get(
  '/status',
  asyncHandler(async (_req, res) => {
    return sendSuccess(res, getEmailStatus());
  })
);
emailRouter.post(
  '/test',
  asyncHandler(async (req, res) => {
    const result = await verifyAndSendTestEmail({ to: req.user.email });
    return sendSuccess(
      res,
      result,
      result.sent ? 'Test email sent successfully' : result.reason || 'Test email not sent'
    );
  })
);
