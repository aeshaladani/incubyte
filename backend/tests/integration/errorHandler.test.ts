import express from "express";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { createApp } from "../../src/app.js";
import {
  AlreadyCancelledError,
  DuplicateCodeError,
  EventStartedError,
  ForbiddenError,
  NotFoundError,
  SoldOutError,
  UnauthorizedError,
  ValidationError,
} from "../../src/domain/errors.js";
import { errorHandler, notFoundHandler } from "../../src/middleware/errorHandler.js";

function createErrorTestApp() {
  const app = express();
  app.use(express.json());

  app.get("/test/validation", () => {
    throw new ValidationError("Invalid tickets", [{ path: "tickets", message: "Must be >= 1" }]);
  });
  app.get("/test/unauthorized", () => {
    throw new UnauthorizedError("Missing token");
  });
  app.get("/test/forbidden", () => {
    throw new ForbiddenError("Admins only");
  });
  app.get("/test/not-found", () => {
    throw new NotFoundError("Event missing");
  });
  app.get("/test/duplicate-code", () => {
    throw new DuplicateCodeError("CONF-1");
  });
  app.get("/test/sold-out", () => {
    throw new SoldOutError();
  });
  app.get("/test/started", () => {
    throw new EventStartedError();
  });
  app.get("/test/already-cancelled", () => {
    throw new AlreadyCancelledError();
  });
  app.get("/test/zod", () => {
    z.object({ tickets: z.number().int().min(1) }).parse({ tickets: 0 });
  });
  app.post("/test/json", (req, res) => {
    res.status(200).json(req.body);
  });
  app.get("/test/unexpected", () => {
    throw new Error("Sensitive database connection string leak");
  });
  app.get("/test/non-error-throw", (_req, _res, next) => {
    next("raw-string-error");
  });

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

describe("Error-handling middleware", () => {
  it("formats domain errors into standard { error: { code, message, details? } } responses", async () => {
    const app = createErrorTestApp();

    const validationRes = await request(app).get("/test/validation");
    expect(validationRes.status).toBe(400);
    expect(validationRes.body).toEqual({
      error: {
        code: "VALIDATION_ERROR",
        message: "Invalid tickets",
        details: [{ path: "tickets", message: "Must be >= 1" }],
      },
    });

    const unauthRes = await request(app).get("/test/unauthorized");
    expect(unauthRes.status).toBe(401);
    expect(unauthRes.body).toEqual({
      error: { code: "UNAUTHORIZED", message: "Missing token" },
    });

    const forbiddenRes = await request(app).get("/test/forbidden");
    expect(forbiddenRes.status).toBe(403);
    expect(forbiddenRes.body).toEqual({
      error: { code: "FORBIDDEN", message: "Admins only" },
    });

    const notFoundRes = await request(app).get("/test/not-found");
    expect(notFoundRes.status).toBe(404);
    expect(notFoundRes.body).toEqual({
      error: { code: "NOT_FOUND", message: "Event missing" },
    });

    const duplicateRes = await request(app).get("/test/duplicate-code");
    expect(duplicateRes.status).toBe(409);
    expect(duplicateRes.body).toMatchObject({
      error: { code: "DUPLICATE_EVENT_CODE" },
    });

    const soldOutRes = await request(app).get("/test/sold-out");
    expect(soldOutRes.status).toBe(409);
    expect(soldOutRes.body).toMatchObject({ error: { code: "SOLD_OUT" } });

    const startedRes = await request(app).get("/test/started");
    expect(startedRes.status).toBe(409);
    expect(startedRes.body).toMatchObject({ error: { code: "EVENT_STARTED" } });

    const cancelledRes = await request(app).get("/test/already-cancelled");
    expect(cancelledRes.status).toBe(409);
    expect(cancelledRes.body).toMatchObject({ error: { code: "ALREADY_CANCELLED" } });
  });

  it("maps ZodError to 400 VALIDATION_ERROR with structured issue details", async () => {
    const app = createErrorTestApp();

    const res = await request(app).get("/test/zod");

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: {
        code: "VALIDATION_ERROR",
        message: "Validation failed",
        details: [expect.objectContaining({ path: "tickets" })],
      },
    });
  });

  it("maps malformed JSON request bodies to 400 INVALID_JSON", async () => {
    const app = createErrorTestApp();

    const res = await request(app)
      .post("/test/json")
      .set("Content-Type", "application/json")
      .send("{ invalid json");

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: {
        code: "INVALID_JSON",
        message: "Malformed JSON request body",
      },
    });
  });

  it("masks unexpected errors as 500 INTERNAL_SERVER_ERROR without leaking details", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const app = createErrorTestApp();

    const res = await request(app).get("/test/unexpected");

    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      error: {
        code: "INTERNAL_SERVER_ERROR",
        message: "An unexpected error occurred",
      },
    });
    expect(JSON.stringify(res.body)).not.toContain("Sensitive database");

    const nonErrorRes = await request(app).get("/test/non-error-throw");
    expect(nonErrorRes.status).toBe(500);
    expect(nonErrorRes.body).toEqual({
      error: {
        code: "INTERNAL_SERVER_ERROR",
        message: "An unexpected error occurred",
      },
    });
    errorSpy.mockRestore();
  });

  it("returns 404 JSON error for unmatched routes on createApp", async () => {
    const app = createApp();

    const res = await request(app).get("/api/does-not-exist");

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: {
        code: "NOT_FOUND",
        message: "Route GET /api/does-not-exist not found",
      },
    });
  });
});
