import type { Prisma, PrismaClient } from "@prisma/client";
import { DuplicateCodeError } from "../domain/errors.js";
import { isPrismaUniqueViolation } from "../lib/prismaErrors.js";
import type {
  CreateEventInput,
  EventRecord,
  EventRepository,
  PaginatedEventsResult,
  PaginationParams,
  UpdateEventInput,
} from "./event.repository.js";

export class PrismaEventRepository implements EventRepository {
  private readonly prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  async create(input: CreateEventInput): Promise<EventRecord> {
    const normalizedCode = input.code.trim().toUpperCase();
    try {
      return await this.prisma.event.create({
        data: {
          code: normalizedCode,
          name: input.name,
          venue: input.venue,
          category: input.category,
          startsAt: input.startsAt,
          priceCents: input.priceCents,
          seatsAvailable: input.seatsAvailable,
        },
      });
    } catch (err) {
      if (isPrismaUniqueViolation(err, "code")) {
        throw new DuplicateCodeError(normalizedCode);
      }
      throw err;
    }
  }

  async findById(id: string): Promise<EventRecord | null> {
    return this.prisma.event.findFirst({
      where: {
        id,
        deletedAt: null,
      },
    });
  }

  async findByCode(code: string): Promise<EventRecord | null> {
    return this.prisma.event.findUnique({
      where: {
        code: code.trim().toUpperCase(),
      },
    });
  }

  async findUpcoming(now: Date, pagination: PaginationParams): Promise<PaginatedEventsResult> {
    const where: Prisma.EventWhereInput = {
      deletedAt: null,
      startsAt: { gt: now },
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.event.findMany({
        where,
        orderBy: { startsAt: "asc" },
        skip: (pagination.page - 1) * pagination.limit,
        take: pagination.limit,
      }),
      this.prisma.event.count({ where }),
    ]);

    return { items, total };
  }

  async update(id: string, input: UpdateEventInput): Promise<EventRecord | null> {
    const existing = await this.findById(id);
    if (!existing) {
      return null;
    }

    const data: Prisma.EventUpdateInput = {};
    if (input.code !== undefined) {
      data.code = input.code.trim().toUpperCase();
    }
    if (input.name !== undefined) {
      data.name = input.name;
    }
    if (input.venue !== undefined) {
      data.venue = input.venue;
    }
    if (input.category !== undefined) {
      data.category = input.category;
    }
    if (input.startsAt !== undefined) {
      data.startsAt = input.startsAt;
    }
    if (input.priceCents !== undefined) {
      data.priceCents = input.priceCents;
    }

    try {
      return await this.prisma.event.update({
        where: { id },
        data,
      });
    } catch (err) {
      if (isPrismaUniqueViolation(err, "code")) {
        throw new DuplicateCodeError(input.code?.trim().toUpperCase());
      }
      throw err;
    }
  }

  async softDelete(id: string, deletedAt: Date): Promise<boolean> {
    const result = await this.prisma.event.updateMany({
      where: {
        id,
        deletedAt: null,
      },
      data: {
        deletedAt,
      },
    });
    return result.count > 0;
  }
}
