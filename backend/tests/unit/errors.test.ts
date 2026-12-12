import { describe, expect, it } from "vitest";
import {
  AlreadyCancelledError,
  AppError,
  ConflictError,
  DuplicateCodeError,
  EventStartedError,
  ForbiddenError,
  NotFoundError,
  SoldOutError,
  UnauthorizedError,
  ValidationError,
} from "../../src/domain/errors.js";

describe("Domain Errors", () => {
  it("maps ValidationError to 400 with optional details", () => {
    const details = [{ path: "tickets", message: "Must be >= 1" }];
    const err = new ValidationError("Invalid request", details);

    expect(err).toBeInstanceOf(Error);
    expect(err).toBeInstanceOf(AppError);
    expect(err.name).toBe("ValidationError");
    expect(err.statusCode).toBe(400);
    expect(err.code).toBe("VALIDATION_ERROR");
    expect(err.message).toBe("Invalid request");
    expect(err.details).toEqual(details);
  });

  it("maps UnauthorizedError, ForbiddenError, and NotFoundError to 401, 403, and 404", () => {
    const unauthorized = new UnauthorizedError();
    const forbidden = new ForbiddenError("Admin only");
    const notFound = new NotFoundError("Event not found");

    expect(unauthorized.statusCode).toBe(401);
    expect(unauthorized.code).toBe("UNAUTHORIZED");
    expect(forbidden.statusCode).toBe(403);
    expect(forbidden.code).toBe("FORBIDDEN");
    expect(forbidden.message).toBe("Admin only");
    expect(notFound.statusCode).toBe(404);
    expect(notFound.code).toBe("NOT_FOUND");
    expect(notFound.message).toBe("Event not found");
  });

  it("maps ConflictError and its domain subclasses to 409", () => {
    const conflict = new ConflictError("Generic conflict");
    const duplicate = new DuplicateCodeError("ROCK-2026");
    const duplicateDefault = new DuplicateCodeError();
    const soldOut = new SoldOutError();
    const started = new EventStartedError();
    const cancelled = new AlreadyCancelledError();

    expect(conflict.statusCode).toBe(409);
    expect(conflict.code).toBe("CONFLICT");

    for (const err of [duplicate, soldOut, started, cancelled]) {
      expect(err).toBeInstanceOf(ConflictError);
      expect(err).toBeInstanceOf(AppError);
      expect(err.statusCode).toBe(409);
    }

    expect(duplicate.code).toBe("DUPLICATE_EVENT_CODE");
    expect(duplicate.message).toContain("ROCK-2026");
    expect(duplicateDefault.message).toBe("Event code already exists");
    expect(soldOut.code).toBe("SOLD_OUT");
    expect(started.code).toBe("EVENT_STARTED");
    expect(cancelled.code).toBe("ALREADY_CANCELLED");
  });
});
