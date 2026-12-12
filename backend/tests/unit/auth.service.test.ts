import { describe, expect, it } from "vitest";
import { ConflictError, UnauthorizedError } from "../../src/domain/errors.js";
import {
  type AuthTokenPayload,
  type PasswordHasher,
  type TokenService,
} from "../../src/lib/security.js";
import { AuthService } from "../../src/services/auth.service.js";
import { InMemoryUserRepository } from "../fakes/inMemoryUserRepository.js";

class FakePasswordHasher implements PasswordHasher {
  hash(plain: string): Promise<string> {
    return Promise.resolve(`hashed:${plain}`);
  }

  verify(plain: string, passwordHash: string): Promise<boolean> {
    return Promise.resolve(passwordHash === `hashed:${plain}`);
  }
}

class FakeTokenService implements TokenService {
  sign(payload: AuthTokenPayload): string {
    return `token:${payload.sub}:${payload.role}`;
  }

  verify(token: string): AuthTokenPayload {
    const [, sub, role] = token.split(":");
    if (!sub || (role !== "USER" && role !== "ADMIN")) {
      throw new UnauthorizedError("Invalid token");
    }
    return { sub, role };
  }
}

describe("AuthService", () => {
  function setup() {
    const userRepo = new InMemoryUserRepository();
    const passwordHasher = new FakePasswordHasher();
    const tokenService = new FakeTokenService();
    const authService = new AuthService(userRepo, passwordHasher, tokenService);
    return { userRepo, authService };
  }

  it("registers a USER with lowercased email, hashed password, and JWT without leaking passwordHash", async () => {
    const { authService, userRepo } = setup();

    const result = await authService.register({
      name: "  Alice Smith  ",
      email: "  Alice@Example.COM ",
      password: "Password123",
    });

    expect(result.token).toBe(`token:${result.user.id}:USER`);
    expect(result.user.name).toBe("Alice Smith");
    expect(result.user.email).toBe("alice@example.com");
    expect(result.user.role).toBe("USER");
    expect("passwordHash" in result.user).toBe(false);

    const saved = await userRepo.findById(result.user.id);
    expect(saved?.passwordHash).toBe("hashed:Password123");
  });

  it("rejects duplicate email registration regardless of casing with ConflictError", async () => {
    const { authService } = setup();

    await authService.register({
      name: "Alice",
      email: "alice@example.com",
      password: "Password123",
    });

    await expect(
      authService.register({
        name: "Alice Two",
        email: "ALICE@example.com",
        password: "Password123",
      }),
    ).rejects.toThrow(ConflictError);
  });

  it("logs in an existing user with case-insensitive email", async () => {
    const { authService } = setup();

    const registered = await authService.register({
      name: "Bob",
      email: "bob@example.com",
      password: "Password123",
    });

    const loggedIn = await authService.login({
      email: "BOB@example.com",
      password: "Password123",
    });

    expect(loggedIn.user.id).toBe(registered.user.id);
    expect(loggedIn.token).toBe(`token:${registered.user.id}:USER`);
    expect("passwordHash" in loggedIn.user).toBe(false);
  });

  it("returns identical generic UnauthorizedError for unknown email and wrong password", async () => {
    const { authService } = setup();

    await authService.register({
      name: "Bob",
      email: "bob@example.com",
      password: "Password123",
    });

    let unknownErr: unknown;
    try {
      await authService.login({ email: "nobody@example.com", password: "Password123" });
    } catch (err) {
      unknownErr = err;
    }

    let wrongPassErr: unknown;
    try {
      await authService.login({ email: "bob@example.com", password: "WrongPassword1" });
    } catch (err) {
      wrongPassErr = err;
    }

    expect(unknownErr).toBeInstanceOf(UnauthorizedError);
    expect(wrongPassErr).toBeInstanceOf(UnauthorizedError);
    expect((unknownErr as Error).message).toBe((wrongPassErr as Error).message);
    expect((unknownErr as Error).message).toBe("Invalid email or password");
  });
});
