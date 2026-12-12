import express, { type Express } from "express";

/**
 * Creates and configures the Express application instance without binding a port
 * so HTTP tests can invoke it directly via Supertest.
 */
export function createApp(): Express {
  const app = express();

  app.get("/api/health", (_req, res) => {
    res.status(200).json({ status: "ok" });
  });

  return app;
}
