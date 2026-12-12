import express, { type Express } from "express";
import { healthRouter } from "./routes/health.routes.js";

/**
 * Creates and configures the Express application without binding a port
 * so HTTP tests can invoke it directly via Supertest.
 */
export function createApp(): Express {
  const app = express();

  app.use("/api", healthRouter);

  return app;
}
