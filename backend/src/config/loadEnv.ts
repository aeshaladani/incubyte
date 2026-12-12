import { existsSync } from "node:fs";
import path from "node:path";

/**
 * Loads environment variables from .env files in either the current working
 * directory or the monorepo root without failing when absent.
 */
export function loadEnvFiles(
  cwd: string = process.cwd(),
  moduleDir: string = import.meta.dirname,
): void {
  const candidates = [path.resolve(cwd, ".env"), path.resolve(moduleDir, "../../../.env")];
  const visited = new Set<string>();

  for (const filePath of candidates) {
    if (visited.has(filePath)) {
      continue;
    }
    visited.add(filePath);
    if (existsSync(filePath)) {
      process.loadEnvFile(filePath);
    }
  }
}
