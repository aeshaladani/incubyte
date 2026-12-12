import express, { type Express } from "express";
import type { TokenService } from "./lib/security.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import { createAuthRouter } from "./routes/auth.routes.js";
import { healthRouter } from "./routes/health.routes.js";
import type { AuthService } from "./services/auth.service.js";

export interface AppDependencies {
  authService?: AuthService;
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

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
