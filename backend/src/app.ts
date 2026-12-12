import express, { type Express } from "express";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import { healthRouter } from "./routes/health.routes.js";

/**
 * Creates and configures the Express application without binding a port
 * so HTTP tests can invoke it directly via Supertest.
 */
export function createApp(): Express {
  const app = express();

  app.use(express.json({ limit: "100kb" }));
  app.use("/api", healthRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
