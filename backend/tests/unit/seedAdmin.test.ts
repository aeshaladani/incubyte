import { describe, expect, it } from "vitest";
import { BcryptPasswordHasher } from "../../src/lib/security.js";
import { seedAdmin } from "../../src/scripts/seedAdmin.js";
import { InMemoryUserRepository } from "../fakes/inMemoryUserRepository.js";

describe("seedAdmin", () => {
  it("throws a clear error when ADMIN_EMAIL or ADMIN_PASSWORD is missing", async () => {
    const userRepo = new InMemoryUserRepository();
    const hasher = new BcryptPasswordHasher(4);

    await expect(seedAdmin({ userRepo, passwordHasher: hasher, env: {} })).rejects.toThrow(
      /ADMIN_EMAIL/,
    );

    await expect(
      seedAdmin({
        userRepo,
        passwordHasher: hasher,
        env: { ADMIN_EMAIL: "admin@example.com" },
      }),
    ).rejects.toThrow(/ADMIN_PASSWORD/);
  });

  it("creates and idempotently updates the ADMIN user with hashed password", async () => {
    const userRepo = new InMemoryUserRepository();
    const hasher = new BcryptPasswordHasher(4);

    const first = await seedAdmin({
      userRepo,
      passwordHasher: hasher,
      env: {
        ADMIN_EMAIL: "Admin@Example.com",
        ADMIN_PASSWORD: "StrongPassword123!",
      },
    });

    expect(first.email).toBe("admin@example.com");
    expect(first.role).toBe("ADMIN");
    await expect(hasher.verify("StrongPassword123!", first.passwordHash)).resolves.toBe(true);

    const second = await seedAdmin({
      userRepo,
      passwordHasher: hasher,
      env: {
        ADMIN_EMAIL: "admin@example.com",
        ADMIN_PASSWORD: "UpdatedPassword456!",
      },
    });

    expect(second.id).toBe(first.id);
    expect(second.role).toBe("ADMIN");
    await expect(hasher.verify("UpdatedPassword456!", second.passwordHash)).resolves.toBe(true);
  });
});
