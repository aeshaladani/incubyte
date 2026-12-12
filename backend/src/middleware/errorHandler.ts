import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { AppError, NotFoundError } from "../domain/errors.js";

interface ErrorResponseBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

function isMalformedJsonError(err: unknown): boolean {
  return err instanceof SyntaxError && "status" in err && err.status === 400 && "body" in err;
}

function isPayloadTooLargeError(err: unknown): boolean {
  return (
    typeof err === "object" && err !== null && "type" in err && err.type === "entity.too.large"
  );
}

function formatErrorBody(code: string, message: string, details?: unknown): ErrorResponseBody {
  if (details !== undefined) {
    return { error: { code, message, details } };
  }
  return { error: { code, message } };
}

/**
 * Catch-all middleware for unmatched routes so 404 responses use the same
 * standard JSON error envelope as domain errors.
 */
export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(new NotFoundError(`Route ${req.method} ${req.originalUrl} not found`));
}

/**
 * Central Express error-handling middleware mapping domain errors, Zod validation
 * errors, and malformed JSON bodies to consistent HTTP status codes and payloads.
 */
export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json(formatErrorBody(err.code, err.message, err.details));
    return;
  }

  if (err instanceof ZodError) {
    const details = err.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message,
    }));
    res.status(400).json(formatErrorBody("VALIDATION_ERROR", "Validation failed", details));
    return;
  }

  if (isPayloadTooLargeError(err)) {
    res.status(413).json(formatErrorBody("PAYLOAD_TOO_LARGE", "Request body exceeds size limit"));
    return;
  }

  if (isMalformedJsonError(err)) {
    res.status(400).json(formatErrorBody("INVALID_JSON", "Malformed JSON request body"));
    return;
  }

  console.error("Unhandled error:", err instanceof Error ? err.message : "Unknown error");
  res.status(500).json(formatErrorBody("INTERNAL_SERVER_ERROR", "An unexpected error occurred"));
}
