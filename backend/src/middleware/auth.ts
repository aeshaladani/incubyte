import type { NextFunction, Request, RequestHandler, Response } from "express";
import { ForbiddenError, UnauthorizedError } from "../domain/errors.js";
import type { TokenService } from "../lib/security.js";
import type { UserRole } from "../repositories/user.repository.js";

/**
 * Verifies the Bearer JWT on incoming requests and populates req.user.
 */
export function authenticate(tokenService: TokenService): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const header = req.headers.authorization;
    if (!header?.startsWith("Bearer ")) {
      next(new UnauthorizedError("Authentication required"));
      return;
    }

    const token = header.slice("Bearer ".length).trim();
    if (token.length === 0) {
      next(new UnauthorizedError("Authentication required"));
      return;
    }

    const payload = tokenService.verify(token);
    req.user = { id: payload.sub, role: payload.role };
    next();
  };
}

/**
 * Enforces role-based access control after authenticate has populated req.user.
 */
export function requireRole(...allowedRoles: UserRole[]): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new UnauthorizedError("Authentication required"));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(new ForbiddenError("Insufficient permissions"));
      return;
    }

    next();
  };
}
