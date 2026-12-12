/**
 * Base class for all domain and application errors that map deterministically
 * to structured HTTP error responses in the global error-handling middleware.
 */
export abstract class AppError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details: unknown;

  protected constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = new.target.name;
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export class ValidationError extends AppError {
  constructor(message = "Validation failed", details?: unknown) {
    super(400, "VALIDATION_ERROR", message, details);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Authentication required") {
    super(401, "UNAUTHORIZED", message);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "You do not have permission to perform this action") {
    super(403, "FORBIDDEN", message);
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Resource not found") {
    super(404, "NOT_FOUND", message);
  }
}

export class ConflictError extends AppError {
  constructor(message = "Conflict", code = "CONFLICT", details?: unknown) {
    super(409, code, message, details);
  }
}

export class DuplicateCodeError extends ConflictError {
  constructor(eventCode?: string) {
    const message = eventCode
      ? `Event code '${eventCode}' already exists`
      : "Event code already exists";
    super(message, "DUPLICATE_EVENT_CODE");
  }
}

export class SoldOutError extends ConflictError {
  constructor(message = "Insufficient seats available") {
    super(message, "SOLD_OUT");
  }
}

export class EventStartedError extends ConflictError {
  constructor(message = "Event has already started") {
    super(message, "EVENT_STARTED");
  }
}

export class AlreadyCancelledError extends ConflictError {
  constructor(message = "Booking is already cancelled") {
    super(message, "ALREADY_CANCELLED");
  }
}
