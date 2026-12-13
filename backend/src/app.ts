import cors from "cors";
import express, { type Express } from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import { ForbiddenError } from "./domain/errors.js";
import type { TokenService } from "./lib/security.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import { createAuthRouter } from "./routes/auth.routes.js";
import { createBookingRouter } from "./routes/booking.routes.js";
import { createEventRouter } from "./routes/event.routes.js";
import { healthRouter } from "./routes/health.routes.js";
import type { AuthService } from "./services/auth.service.js";
import type { BookingService } from "./services/booking.service.js";
import type { EventService } from "./services/event.service.js";

export interface AuthRateLimitOptions {
  windowMs: number;
  limit: number;
}

export interface AppDependencies {
  authService?: AuthService;
  eventService?: EventService;
  bookingService?: BookingService;
  tokenService?: TokenService;
  corsOrigins?: string[];
  authRateLimit?: AuthRateLimitOptions;
}

const DEFAULT_CORS_ORIGINS = ["http://localhost:5173"];
const DEFAULT_AUTH_RATE_LIMIT: AuthRateLimitOptions = {
  windowMs: 15 * 60 * 1000,
  limit: 100,
};

/**
 * Creates and configures the Express application without binding a port
 * so HTTP tests can inject fake dependencies and invoke it via Supertest.
 */
export function createApp(deps: AppDependencies = {}): Express {
  const app = express();
  // Trust the first reverse-proxy hop (Render/Fly) so express-rate-limit safely reads X-Forwarded-For.
  app.set("trust proxy", 1);
  const allowedOrigins = new Set(deps.corsOrigins ?? DEFAULT_CORS_ORIGINS);
  const rateLimitConfig = deps.authRateLimit ?? DEFAULT_AUTH_RATE_LIMIT;

  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.has(origin)) {
          callback(null, true);
          return;
        }
        callback(new ForbiddenError("Origin not allowed by CORS"));
      },
    }),
  );
  app.use(express.json({ limit: "100kb" }));

  app.use("/api", healthRouter);

  if (deps.authService) {
    const authLimiter = rateLimit({
      windowMs: rateLimitConfig.windowMs,
      limit: rateLimitConfig.limit,
      standardHeaders: "draft-8",
      legacyHeaders: false,
      handler(_req, res) {
        res.status(429).json({
          error: {
            code: "RATE_LIMIT_EXCEEDED",
            message: "Too many authentication requests, please try again later",
          },
        });
      },
    });
    app.use("/api/auth", authLimiter, createAuthRouter(deps.authService));
  }

  if (deps.eventService && deps.tokenService) {
    app.use(
      "/api/events",
      createEventRouter(deps.eventService, deps.tokenService, deps.bookingService),
    );
  }

  if (deps.bookingService && deps.tokenService) {
    app.use("/api/bookings", createBookingRouter(deps.bookingService, deps.tokenService));
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
