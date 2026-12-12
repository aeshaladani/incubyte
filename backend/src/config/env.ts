import { z } from "zod";

export type NodeEnv = "development" | "test" | "production";

export interface AppConfig {
  nodeEnv: NodeEnv;
  port: number;
  databaseUrl: string;
  jwtSecret: string;
  jwtExpiresIn: string;
  corsOrigins: string[];
  adminEmail?: string;
  adminPassword?: string;
}

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: z.string().trim().min(1, "DATABASE_URL is required"),
  JWT_SECRET: z.string().min(16, "JWT_SECRET must be at least 16 characters"),
  JWT_EXPIRES_IN: z.string().trim().min(1).default("1h"),
  CORS_ORIGIN: z.string().default("http://localhost:5173"),
  ADMIN_EMAIL: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z.email("ADMIN_EMAIL must be a valid email address").optional(),
  ),
  ADMIN_PASSWORD: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z.string().min(8, "ADMIN_PASSWORD must be at least 8 characters").optional(),
  ),
});

function parseCorsOrigins(raw: string): string[] {
  const origins = raw
    .split(",")
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  if (origins.length === 0) {
    throw new Error(
      "Invalid environment configuration: CORS_ORIGIN must include at least one origin",
    );
  }

  return origins;
}

/**
 * Validates and parses environment variables using Zod so misconfigured
 * deployments fail immediately at startup with explicit field messages.
 */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.safeParse(env);

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".") || "env"}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  const corsOrigins = parseCorsOrigins(parsed.data.CORS_ORIGIN);

  const config: AppConfig = {
    nodeEnv: parsed.data.NODE_ENV,
    port: parsed.data.PORT,
    databaseUrl: parsed.data.DATABASE_URL,
    jwtSecret: parsed.data.JWT_SECRET,
    jwtExpiresIn: parsed.data.JWT_EXPIRES_IN,
    corsOrigins,
  };

  if (parsed.data.ADMIN_EMAIL !== undefined) {
    config.adminEmail = parsed.data.ADMIN_EMAIL;
  }

  if (parsed.data.ADMIN_PASSWORD !== undefined) {
    config.adminPassword = parsed.data.ADMIN_PASSWORD;
  }

  return config;
}
