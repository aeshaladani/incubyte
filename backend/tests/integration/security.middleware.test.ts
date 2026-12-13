import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { BcryptPasswordHasher, JwtTokenService } from "../../src/lib/security.js";
import { AuthService } from "../../src/services/auth.service.js";
import { InMemoryUserRepository } from "../fakes/inMemoryUserRepository.js";

describe("Security Middleware (helmet, CORS, body limit, auth rate limit)", () => {
  function setup(corsOrigins = ["https://app.example.com"], limit = 2) {
    const userRepo = new InMemoryUserRepository();
    const hasher = new BcryptPasswordHasher(4);
    const tokenService = new JwtTokenService("security-middleware-test-secret-1234", "1h");
    const authService = new AuthService(userRepo, hasher, tokenService);

    const app = createApp({
      authService,
      tokenService,
      corsOrigins,
      authRateLimit: { windowMs: 60_000, limit },
    });

    return { app };
  }

  it("sets Helmet security headers on responses", async () => {
    const { app } = setup();

    const res = await request(app).get("/api/health");

    expect(res.status).toBe(200);
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-frame-options"]).toBe("SAMEORIGIN");
  });

  it("allows configured CORS origins and rejects disallowed origins with 403", async () => {
    const { app } = setup(["https://allowed.example.com"]);

    const allowedRes = await request(app)
      .get("/api/health")
      .set("Origin", "https://allowed.example.com");
    expect(allowedRes.status).toBe(200);
    expect(allowedRes.headers["access-control-allow-origin"]).toBe("https://allowed.example.com");

    const blockedRes = await request(app)
      .get("/api/health")
      .set("Origin", "https://evil.example.com");
    expect(blockedRes.status).toBe(403);
    expect(blockedRes.body).toMatchObject({ error: { code: "FORBIDDEN" } });
  });

  it("rate-limits excessive requests to /api/auth routes with 429", async () => {
    const { app } = setup(["http://localhost:5173"], 2);

    const r1 = await request(app)
      .post("/api/auth/login")
      .set("X-Forwarded-For", "203.0.113.10")
      .send({ email: "a@b.com", password: "x" });
    const r2 = await request(app)
      .post("/api/auth/login")
      .set("X-Forwarded-For", "203.0.113.10")
      .send({ email: "a@b.com", password: "x" });
    const r3 = await request(app)
      .post("/api/auth/login")
      .set("X-Forwarded-For", "203.0.113.10")
      .send({ email: "a@b.com", password: "x" });

    expect(r1.status).toBe(401);
    expect(r2.status).toBe(401);
    expect(r3.status).toBe(429);
    expect(r3.body).toMatchObject({ error: { code: "RATE_LIMIT_EXCEEDED" } });
  });

  it("rejects JSON payloads exceeding 100kb with 413 PAYLOAD_TOO_LARGE", async () => {
    const { app } = setup();
    const oversizedName = "a".repeat(120 * 1024);

    const res = await request(app).post("/api/auth/register").send({
      name: oversizedName,
      email: "user@example.com",
      password: "Password123",
    });

    expect(res.status).toBe(413);
    expect(res.body).toMatchObject({ error: { code: "PAYLOAD_TOO_LARGE" } });
  });
});
