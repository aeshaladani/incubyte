import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { JwtTokenService } from "../../src/lib/security.js";
import { authenticate, requireRole } from "../../src/middleware/auth.js";
import { errorHandler } from "../../src/middleware/errorHandler.js";

const SECRET = "test-jwt-secret-with-at-least-16-chars";

function createProtectedTestApp() {
  const tokenService = new JwtTokenService(SECRET, "1h");
  const app = express();

  app.get("/protected", authenticate(tokenService), (req, res) => {
    res.status(200).json({ user: req.user });
  });

  app.get("/admin-only", authenticate(tokenService), requireRole("ADMIN"), (req, res) => {
    res.status(200).json({ ok: true, role: req.user?.role });
  });

  app.use(errorHandler);
  return { app, tokenService };
}

describe("Auth middleware & role guard", () => {
  it("rejects missing, malformed, or invalid bearer tokens with 401", async () => {
    const { app } = createProtectedTestApp();

    const noHeader = await request(app).get("/protected");
    expect(noHeader.status).toBe(401);

    const wrongScheme = await request(app).get("/protected").set("Authorization", "Basic abc123");
    expect(wrongScheme.status).toBe(401);

    const badToken = await request(app).get("/protected").set("Authorization", "Bearer not-a-jwt");
    expect(badToken.status).toBe(401);

    const otherSecretToken = new JwtTokenService("another-secret-at-least-16-chars", "1h").sign({
      sub: "user-1",
      role: "USER",
    });
    const wrongSig = await request(app)
      .get("/protected")
      .set("Authorization", `Bearer ${otherSecretToken}`);
    expect(wrongSig.status).toBe(401);
  });

  it("rejects expired tokens with 401", async () => {
    const { app } = createProtectedTestApp();
    const expiredToken = new JwtTokenService(SECRET, "-1s").sign({
      sub: "user-1",
      role: "USER",
    });

    const res = await request(app).get("/protected").set("Authorization", `Bearer ${expiredToken}`);

    expect(res.status).toBe(401);
  });

  it("attaches user id and role for valid tokens", async () => {
    const { app, tokenService } = createProtectedTestApp();
    const token = tokenService.sign({ sub: "user-123", role: "USER" });

    const res = await request(app).get("/protected").set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ user: { id: "user-123", role: "USER" } });
  });

  it("enforces requireRole with 403 for USER and 200 for ADMIN", async () => {
    const { app, tokenService } = createProtectedTestApp();
    const userToken = tokenService.sign({ sub: "user-1", role: "USER" });
    const adminToken = tokenService.sign({ sub: "admin-1", role: "ADMIN" });

    const userRes = await request(app)
      .get("/admin-only")
      .set("Authorization", `Bearer ${userToken}`);
    expect(userRes.status).toBe(403);

    const adminRes = await request(app)
      .get("/admin-only")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(adminRes.status).toBe(200);
    expect(adminRes.body).toEqual({ ok: true, role: "ADMIN" });
  });
});
