import type { PrismaClient } from "@prisma/client";
import { ConflictError } from "../domain/errors.js";
import { isPrismaUniqueViolation } from "../lib/prismaErrors.js";
import type { CreateUserInput, UserRecord, UserRepository } from "./user.repository.js";

export class PrismaUserRepository implements UserRepository {
  private readonly prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  async findByEmail(email: string): Promise<UserRecord | null> {
    return this.prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
    });
  }

  async findById(id: string): Promise<UserRecord | null> {
    return this.prisma.user.findUnique({
      where: { id },
    });
  }

  async create(input: CreateUserInput): Promise<UserRecord> {
    try {
      return await this.prisma.user.create({
        data: {
          name: input.name,
          email: input.email.trim().toLowerCase(),
          passwordHash: input.passwordHash,
          role: input.role,
        },
      });
    } catch (err) {
      if (isPrismaUniqueViolation(err, "email")) {
        throw new ConflictError("An account with this email already exists", "EMAIL_IN_USE");
      }
      throw err;
    }
  }

  async upsertAdmin(input: CreateUserInput): Promise<UserRecord> {
    const email = input.email.trim().toLowerCase();
    return this.prisma.user.upsert({
      where: { email },
      update: {
        name: input.name,
        passwordHash: input.passwordHash,
        role: "ADMIN",
      },
      create: {
        name: input.name,
        email,
        passwordHash: input.passwordHash,
        role: "ADMIN",
      },
    });
  }
}
