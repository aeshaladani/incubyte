import { PrismaClient } from "@prisma/client";

/**
 * Ensures Prisma's connection pool can queue bursty concurrent transactions
 * (such as simultaneous booking attempts) without failing early at the
 * default 9-connection / 10s pool timeout over remote PostgreSQL connections.
 */
export function withPoolDefaults(rawUrl: string): string {
  const parsed = new URL(rawUrl);
  if (!parsed.searchParams.has("connection_limit")) {
    parsed.searchParams.set("connection_limit", "20");
  }
  if (!parsed.searchParams.has("pool_timeout")) {
    parsed.searchParams.set("pool_timeout", "30");
  }
  return parsed.toString();
}

export function createPrismaClient(
  databaseUrl: string | undefined = process.env.DATABASE_URL,
): PrismaClient {
  if (!databaseUrl) {
    return new PrismaClient();
  }
  return new PrismaClient({
    datasources: { db: { url: withPoolDefaults(databaseUrl) } },
  });
}
