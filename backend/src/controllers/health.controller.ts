import type { Request, Response } from "express";

/**
 * Liveness probe handler; intentionally avoids database checks so it
 * reports HTTP process availability independently.
 */
export function getHealth(_req: Request, res: Response): void {
  res.status(200).json({ status: "ok" });
}
