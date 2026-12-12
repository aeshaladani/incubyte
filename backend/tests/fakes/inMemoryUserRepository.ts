import { randomUUID } from "node:crypto";
import { ConflictError } from "../../src/domain/errors.js";
import type {
  CreateUserInput,
  UserRecord,
  UserRepository,
} from "../../src/repositories/user.repository.js";

export class InMemoryUserRepository implements UserRepository {
  private readonly users = new Map<string, UserRecord>();

  findByEmail(email: string): Promise<UserRecord | null> {
    const normalized = email.trim().toLowerCase();
    for (const user of this.users.values()) {
      if (user.email === normalized) {
        return Promise.resolve({ ...user });
      }
    }
    return Promise.resolve(null);
  }

  findById(id: string): Promise<UserRecord | null> {
    const found = this.users.get(id);
    return Promise.resolve(found ? { ...found } : null);
  }

  async create(input: CreateUserInput): Promise<UserRecord> {
    const existing = await this.findByEmail(input.email);
    if (existing) {
      throw new ConflictError("An account with this email already exists", "EMAIL_IN_USE");
    }

    const record: UserRecord = {
      id: randomUUID(),
      name: input.name,
      email: input.email.trim().toLowerCase(),
      passwordHash: input.passwordHash,
      role: input.role,
      createdAt: new Date("2026-06-01T12:00:00.000Z"),
    };
    this.users.set(record.id, record);
    return { ...record };
  }

  async upsertAdmin(input: CreateUserInput): Promise<UserRecord> {
    const normalized = input.email.trim().toLowerCase();
    const existing = await this.findByEmail(normalized);
    if (existing) {
      const updated: UserRecord = {
        ...existing,
        name: input.name,
        passwordHash: input.passwordHash,
        role: "ADMIN",
      };
      this.users.set(updated.id, updated);
      return { ...updated };
    }

    return this.create({
      ...input,
      email: normalized,
      role: "ADMIN",
    });
  }
}
