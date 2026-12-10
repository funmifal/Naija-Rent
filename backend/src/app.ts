import express, { Application, Request, Response } from 'express';
import cors, { CorsOptions } from 'cors';
import helmet from 'helmet';
import { env, parseTrustProxy } from './config/env';
import { healthRouter } from './routes/health.routes';
import { authRouter } from './modules/auth/auth.routes';
import { propertyRouter } from './modules/property/property.routes';
import { viewingRequestRouter } from './modules/viewing-request/viewing-request.routes';
import { notificationRouter } from './modules/notification/notification.routes';
import { favouriteRouter } from './modules/favourite/favourite.routes';
import { dashboardRouter } from './modules/dashboard/dashboard.routes';
import { adminRouter } from './modules/admin/admin.routes';
import { reportRouter } from './modules/report/report.routes';
import { paymentRouter } from './modules/payment/payment.routes';
import { notFoundHandler } from './middleware/not-found';
import { errorHandler } from './middleware/error-handler';
import { requestIdMiddleware, httpLoggingMiddleware } from './middleware/request-context';
import { cookieParserMiddleware } from './middleware/cookies';
import { csrfProtection } from './middleware/csrf';

export const createApp = (): Application => {
  const app: Application = express();

  // 0. Reverse proxy trust (safe, env-driven). Required for correct req.ip / req.secure behind Nginx/Render/etc.
  //    Default false: X-Forwarded-* headers are ignored unless explicitly enabled.
  app.set('trust proxy', parseTrustProxy(env.TRUST_PROXY));

  // 1. Basic Security Headers
  app.use(helmet());

  // 2. Request Correlation ID & HTTP Logging Middleware (Phase 2, Task 2)
  app.use(requestIdMiddleware);
  app.use(httpLoggingMiddleware);

  // 3. CORS Configuration driven by environment variables
  const allowedOrigins = env.CORS_ORIGIN.split(',').map((origin) => origin.trim());
  const corsOptions: CorsOptions = {
    origin: (origin, callback) => {
      // Allow requests with no origin (e.g. mobile apps, curl) or if origin matches whitelist
      if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error(`Origin '${origin}' not allowed by CORS`));
      }
    },
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-ID', 'X-Request-Id', 'X-CSRF-Token'],
    exposedHeaders: ['X-Request-Id'],
  };
  app.use(cors(corsOptions));

  // 3. Request Body Parsers + cookie parser (web cookie auth)
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));
  app.use(cookieParserMiddleware);

  // 3b. CSRF protection for cookie-authenticated browser requests (double-submit).
  //     Bearer-authenticated mobile/API requests are exempt. Webhooks use signature verification.
  app.use(csrfProtection);

  // 4. Root Service Metadata Route
  app.get('/', (_req: Request, res: Response) => {
    res.status(200).json({
      name: 'House Rental API',
      version: '1.0.0',
      status: 'active',
      health: '/api/v1/health',
    });
  });

  // 5. Central Route Registration
  app.use('/api/v1', healthRouter);
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/properties', propertyRouter);
  app.use('/api/v1/viewing-requests', viewingRequestRouter);
  app.use('/api/v1/notifications', notificationRouter);
  app.use('/api/v1/favourites', favouriteRouter);
  app.use('/api/v1/dashboard', dashboardRouter);
  app.use('/api/v1/admin', adminRouter);
  app.use('/api/v1/reports', reportRouter);
  app.use('/api/v1/payments', paymentRouter);

  // 6. Not-Found Middleware
  app.use(notFoundHandler);

  // 7. Central Error Handling Middleware
  app.use(errorHandler);

  return app;
};

export const app = createApp();
