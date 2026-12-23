import { Router } from 'express';
import {
  getDashboardFunnel,
  getDashboardSummary,
  getRecentActivity,
  getTopMatches,
  getUpcomingInterviews,
} from '../controllers/dashboardController.js';
import { getAnalyticsOverview } from '../controllers/analyticsController.js';
import { requireAuth } from '../middleware/auth.js';

export const dashboardRouter = Router();
dashboardRouter.use(requireAuth);
dashboardRouter.get('/summary', getDashboardSummary);
dashboardRouter.get('/funnel', getDashboardFunnel);
dashboardRouter.get('/upcoming-interviews', getUpcomingInterviews);
dashboardRouter.get('/recent-activity', getRecentActivity);
dashboardRouter.get('/top-matches', getTopMatches);

export const analyticsRouter = Router();
analyticsRouter.use(requireAuth);
analyticsRouter.get('/overview', getAnalyticsOverview);
