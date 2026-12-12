import { describe, expect, it } from "vitest";
import { loadConfig } from "../../src/config/env.js";

const validBaseEnv: NodeJS.ProcessEnv = {
  DATABASE_URL: "postgresql://postgres:postgres@localhost:5432/event_booking_dev",
  JWT_SECRET: "a-sufficiently-long-secret-for-tests",
};

describe("loadConfig", () => {
  it("loads required fields and applies defaults", () => {
    const config = loadConfig(validBaseEnv);

    expect(config).toEqual({
      nodeEnv: "development",
      port: 3000,
      databaseUrl: validBaseEnv.DATABASE_URL,
      jwtSecret: validBaseEnv.JWT_SECRET,
      jwtExpiresIn: "1h",
      corsOrigins: ["http://localhost:5173"],
    });
  });

  it("parses explicit values, comma-separated CORS origins, and optional admin credentials", () => {
    const config = loadConfig({
      NODE_ENV: "production",
      PORT: "8080",
      DATABASE_URL: "postgresql://user:pass@db.example.com:5432/prod",
      JWT_SECRET: "prod-secret-value-at-least-16-chars",
      JWT_EXPIRES_IN: "2h",
      CORS_ORIGIN: "https://app.example.com, https://admin.example.com ",
      ADMIN_EMAIL: "admin@example.com",
      ADMIN_PASSWORD: "StrongPassword123!",
    });

    expect(config).toEqual({
      nodeEnv: "production",
      port: 8080,
      databaseUrl: "postgresql://user:pass@db.example.com:5432/prod",
      jwtSecret: "prod-secret-value-at-least-16-chars",
      jwtExpiresIn: "2h",
      corsOrigins: ["https://app.example.com", "https://admin.example.com"],
      adminEmail: "admin@example.com",
      adminPassword: "StrongPassword123!",
    });
  });

  it("throws a clear error when required env vars are missing", () => {
    expect(() => loadConfig({})).toThrow(/DATABASE_URL/);
    expect(() => loadConfig({ DATABASE_URL: validBaseEnv.DATABASE_URL })).toThrow(/JWT_SECRET/);
  });

  it("rejects short JWT_SECRET, invalid PORT, and invalid NODE_ENV", () => {
    expect(() =>
      loadConfig({
        ...validBaseEnv,
        JWT_SECRET: "too-short",
      }),
    ).toThrow(/JWT_SECRET/);

    expect(() =>
      loadConfig({
        ...validBaseEnv,
        PORT: "99999",
      }),
    ).toThrow(/PORT/);

    expect(() =>
      loadConfig({
        ...validBaseEnv,
        NODE_ENV: "staging",
      }),
    ).toThrow(/NODE_ENV/);
  });

  it("treats empty ADMIN_EMAIL and ADMIN_PASSWORD strings as omitted", () => {
    const config = loadConfig({
      ...validBaseEnv,
      ADMIN_EMAIL: "",
      ADMIN_PASSWORD: "",
    });

    expect(config.adminEmail).toBeUndefined();
    expect(config.adminPassword).toBeUndefined();
  });

  it("rejects blank CORS_ORIGIN and malformed ADMIN_EMAIL", () => {
    expect(() =>
      loadConfig({
        ...validBaseEnv,
        CORS_ORIGIN: " ,  ",
      }),
    ).toThrow(/CORS_ORIGIN/);

    expect(() =>
      loadConfig({
        ...validBaseEnv,
        ADMIN_EMAIL: "not-an-email",
      }),
    ).toThrow(/ADMIN_EMAIL/);
  });
});
