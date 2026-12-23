import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { getDatabaseStatus } from './config/db.js';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { ensureUploadDirectories } from './middleware/upload.js';
import { AppError, sendError } from './utils/http.js';
import authRoutes from './routes/authRoutes.js';
import jobRoutes from './routes/jobRoutes.js';
import candidateRoutes from './routes/candidateRoutes.js';
import applicationRoutes from './routes/applicationRoutes.js';
import interviewRoutes from './routes/interviewRoutes.js';
import offerRoutes from './routes/offerRoutes.js';
import { analyticsRouter, dashboardRouter } from './routes/dashboardRoutes.js';
import { activityRouter, aiRouter, emailRouter, feedbackRouter } from './routes/aiRoutes.js';
import { isSmtpConfigured } from './services/email/emailService.js';

export function createApp() {
  ensureUploadDirectories();

  const app = express();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        // Allow same-origin / CLI requests with no Origin header, plus configured CLIENT_URL
        if (!origin || origin === env.clientUrl) {
          return callback(null, true);
        }
        if (!env.isProd && /^http:\/\/(localhost|127\.0\.0\.1):(5173|5174|4173)$/.test(origin)) {
          return callback(null, true);
        }
        return callback(new AppError('Origin not allowed by CORS policy.', 403));
      },
      credentials: true,
    })
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    const db = getDatabaseStatus();
    const healthy = db.connected;
    res.status(healthy ? 200 : 503).json({
      success: healthy,
      data: {
        service: 'AIRecruit360 API',
        environment: env.nodeEnv,
        database: db,
        aiConfigured: Boolean(env.groqApiKey),
        emailConfigured: isSmtpConfigured(),
        timestamp: new Date().toISOString(),
      },
      message: healthy ? 'Service is healthy' : 'Database connection unavailable',
    });
  });

  // Fast-fail with 503 if MongoDB is disconnected rather than hanging on Mongoose buffering
  app.use('/api', (req, res, next) => {
    if (req.path === '/health') return next();
    const db = getDatabaseStatus();
    if (!db.connected) {
      return sendError(
        res,
        'Database connection is currently unavailable. Please try again shortly.',
        503
      );
    }
    return next();
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/jobs', jobRoutes);
  app.use('/api/candidates', candidateRoutes);
  app.use('/api/applications', applicationRoutes);
  app.use('/api/interviews', interviewRoutes);
  app.use('/api/offers', offerRoutes);
  app.use('/api/dashboard', dashboardRouter);
  app.use('/api/analytics', analyticsRouter);
  app.use('/api/ai', aiRouter);
  app.use('/api/activities', activityRouter);
  app.use('/api/feedback', feedbackRouter);
  app.use('/api/email', emailRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
