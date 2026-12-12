import type { Request } from "express";
import { NotFoundError } from "../domain/errors.js";

/**
 * Extracts a non-empty string route parameter or throws NotFoundError.
 */
export function requireParamId(req: Request, resourceName: string): string {
  const id = req.params.id;
  if (typeof id !== "string" || id.trim().length === 0) {
    throw new NotFoundError(`${resourceName} not found`);
  }
  return id;
}
