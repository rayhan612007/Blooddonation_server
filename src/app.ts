import express, { Application, NextFunction, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { connectDB } from './config/db.js';
import { env } from './config/env.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { usersRoutes } from './modules/users/users.routes.js';
import { profileRoutes } from './modules/profile/profile.routes.js';
import { donationRequestsRoutes } from './modules/donationRequests/donationRequests.routes.js';
import { fundingRoutes } from './modules/funding/funding.routes.js';
import { stripeWebhookHandler } from './modules/funding/funding.controller.js';
import { statsRoutes } from './modules/stats/stats.routes.js';
import { dashboardRoutes } from './modules/dashboard/dashboard.routes.js';
import { searchRoutes } from './modules/search/search.routes.js';
import { chatbotRoutes } from './modules/chatbot/chatbot.routes.js';
import { healthRoutes } from './modules/health/health.routes.js';
import { geoRoutes } from './modules/geo/geo.routes.js';
import { HttpError } from './utils/http-error.js';

export function createApp(): Application {
  const app = express();

  const corsOptions: cors.CorsOptions = {
    origin: (origin, callback) => {
      if (!origin) {
        callback(null, true);
        return;
      }
      const normalized = origin.replace(/\/+$/, '');
      if (env.clientOrigins.includes(normalized)) {
        callback(null, true);
        return;
      }
      callback(new HttpError(403, `CORS blocked for origin: ${origin}`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  };

  app.use(helmet());
  app.options(/.*/, cors(corsOptions));
  app.use(cors(corsOptions));
  app.use(cookieParser());

  app.use('/api', async (_req: Request, _res: Response, next: NextFunction) => {
    try {
      await connectDB();
      next();
    } catch (error) {
      next(error);
    }
  });

  app.post(
    '/api/funding/webhook',
    express.raw({ type: 'application/json' }),
    stripeWebhookHandler
  );

  app.use(express.json({ limit: '2mb' }));

  app.use('/api/auth', authRoutes);

  app.use('/api/health', healthRoutes);
  app.use('/api/geo', geoRoutes);
  app.use('/api/profile', profileRoutes);
  app.use('/api/users', usersRoutes);
  app.use('/api/donors', searchRoutes);
  app.use('/api/donation-requests', donationRequestsRoutes);
  app.use('/api/funding', fundingRoutes);
  app.use('/api/stats', statsRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/chatbot', chatbotRoutes);

  app.use((_req: Request, res: Response) => {
    res.status(404).json({
      success: false,
      message: 'Route not found',
    });
  });

  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof HttpError) {
      res.status(err.statusCode).json({
        success: false,
        message: err.message,
        ...(err.details ? { errors: err.details } : {}),
      });
      return;
    }

    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ success: false, message: 'Invalid JSON payload' });
      return;
    }

    console.error('Unhandled server error:', err);
    res.status(500).json({
      success: false,
      message: err.message || 'Internal server error',
    });
  });

  return app;
}

const app = createApp();

export default app;
