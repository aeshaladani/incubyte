import express, { type Express } from "express";
import type { TokenService } from "./lib/security.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import { createAuthRouter } from "./routes/auth.routes.js";
import { createBookingRouter } from "./routes/booking.routes.js";
import { createEventRouter } from "./routes/event.routes.js";
import { healthRouter } from "./routes/health.routes.js";
import type { AuthService } from "./services/auth.service.js";
import type { BookingService } from "./services/booking.service.js";
import type { EventService } from "./services/event.service.js";

export interface AppDependencies {
  authService?: AuthService;
  eventService?: EventService;
  bookingService?: BookingService;
  tokenService?: TokenService;
}

/**
 * Creates and configures the Express application without binding a port
 * so HTTP tests can inject fake dependencies and invoke it via Supertest.
 */
export function createApp(deps: AppDependencies = {}): Express {
  const app = express();

  app.use(express.json({ limit: "100kb" }));
  app.use("/api", healthRouter);

  if (deps.authService) {
    app.use("/api/auth", createAuthRouter(deps.authService));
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
