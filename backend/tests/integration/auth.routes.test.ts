import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { BcryptPasswordHasher, JwtTokenService } from "../../src/lib/security.js";
import { AuthService } from "../../src/services/auth.service.js";
import { InMemoryUserRepository } from "../fakes/inMemoryUserRepository.js";

function setupAuthApp() {
  const userRepo = new InMemoryUserRepository();
  const passwordHasher = new BcryptPasswordHasher(4);
  const tokenService = new JwtTokenService("integration-test-jwt-secret-1234", "1h");
  const authService = new AuthService(userRepo, passwordHasher, tokenService);
  const app = createApp({ authService, tokenService });
  return { app };
}

describe("Auth API (/api/auth)", () => {
  it("POST /api/auth/register creates USER, returns token, and never allows client-supplied ADMIN role", async () => {
    const { app } = setupAuthApp();

    const res = await request(app).post("/api/auth/register").send({
      name: "Jane Doe",
      email: "Jane@Example.com",
      password: "Password123",
      role: "ADMIN",
    });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      user: {
        name: "Jane Doe",
        email: "jane@example.com",
        role: "USER",
      },
    });
    expect(typeof (res.body as { token: unknown }).token).toBe("string");
    expect(JSON.stringify(res.body)).not.toContain("passwordHash");
  });

  it("POST /api/auth/register returns 400 on invalid input and 409 on duplicate email", async () => {
    const { app } = setupAuthApp();

    const badRes = await request(app).post("/api/auth/register").send({
      name: "",
      email: "not-an-email",
      password: "short",
    });
    expect(badRes.status).toBe(400);
    expect(badRes.body).toMatchObject({
      error: { code: "VALIDATION_ERROR" },
    });

    await request(app).post("/api/auth/register").send({
      name: "Jane Doe",
      email: "jane@example.com",
      password: "Password123",
    });

    const dupRes = await request(app).post("/api/auth/register").send({
      name: "Jane Two",
      email: "JANE@example.com",
      password: "Password123",
    });
    expect(dupRes.status).toBe(409);
  });

  it("POST /api/auth/login authenticates valid credentials and returns 401 on invalid ones", async () => {
    const { app } = setupAuthApp();

    await request(app).post("/api/auth/register").send({
      name: "Jane Doe",
      email: "jane@example.com",
      password: "Password123",
    });

    const loginRes = await request(app).post("/api/auth/login").send({
      email: "jane@example.com",
      password: "Password123",
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body).toMatchObject({
      user: {
        email: "jane@example.com",
        role: "USER",
      },
    });
    expect(typeof (loginRes.body as { token: unknown }).token).toBe("string");

    const wrongPassRes = await request(app).post("/api/auth/login").send({
      email: "jane@example.com",
      password: "WrongPassword123",
    });
    expect(wrongPassRes.status).toBe(401);

    const unknownUserRes = await request(app).post("/api/auth/login").send({
      email: "missing@example.com",
      password: "Password123",
    });
    expect(unknownUserRes.status).toBe(401);
    expect(unknownUserRes.body).toEqual(wrongPassRes.body);
  });
});
