import { pathToFileURL } from "node:url";
import { z } from "zod";
import { createPrismaClient } from "../lib/prisma.js";
import { BcryptPasswordHasher, type PasswordHasher } from "../lib/security.js";
import { PrismaUserRepository } from "../repositories/prismaUser.repository.js";
import type { UserRecord, UserRepository } from "../repositories/user.repository.js";

const seedEnvSchema = z.object({
  ADMIN_EMAIL: z
    .string({ error: "ADMIN_EMAIL is required" })
    .trim()
    .toLowerCase()
    .pipe(z.email("ADMIN_EMAIL must be a valid email address")),
  ADMIN_PASSWORD: z
    .string({ error: "ADMIN_PASSWORD is required" })
    .min(8, "ADMIN_PASSWORD must be at least 8 characters"),
});

export interface SeedAdminDeps {
  userRepo: UserRepository;
  passwordHasher: PasswordHasher;
  env?: NodeJS.ProcessEnv;
}

/**
 * Idempotently creates or updates the seeded ADMIN account using credentials
 * from environment variables so admins are never created via public registration.
 */
export async function seedAdmin({
  userRepo,
  passwordHasher,
  env = process.env,
}: SeedAdminDeps): Promise<UserRecord> {
  const parsed = seedEnvSchema.safeParse(env);
  if (!parsed.success) {
    const message = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid admin seed configuration: ${message}`);
  }

  const passwordHash = await passwordHasher.hash(parsed.data.ADMIN_PASSWORD);
  return userRepo.upsertAdmin({
    name: "System Admin",
    email: parsed.data.ADMIN_EMAIL,
    passwordHash,
    role: "ADMIN",
  });
}

async function runCli(): Promise<void> {
  try {
    process.loadEnvFile();
  } catch {
    // .env file is optional when environment variables are supplied directly.
  }

  const prisma = createPrismaClient();
  try {
    const userRepo = new PrismaUserRepository(prisma);
    const passwordHasher = new BcryptPasswordHasher();
    const admin = await seedAdmin({ userRepo, passwordHasher });
    console.log(`Seeded admin account: ${admin.email} (${admin.id})`);
  } finally {
    await prisma.$disconnect();
  }
}

const isMainModule =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMainModule) {
  runCli().catch((err: unknown) => {
    console.error("Failed to seed admin:", err instanceof Error ? err.message : err);
    process.exitCode = 1;
  });
}
