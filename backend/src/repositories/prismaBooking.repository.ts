import type { PrismaClient } from "@prisma/client";
import { EventStartedError, NotFoundError, SoldOutError } from "../domain/errors.js";
import type { AtomicBookInput, BookingRecord, BookingRepository } from "./booking.repository.js";

interface ReservedEventRow {
  priceCents: number;
}

export class PrismaBookingRepository implements BookingRepository {
  private readonly prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  /**
   * Reserves seats and inserts the CONFIRMED booking in a single database
   * transaction using a conditional UPDATE so concurrent requests can never
   * oversell available seats.
   */
  async bookAtomic(input: AtomicBookInput): Promise<BookingRecord> {
    return this.prisma.$transaction(async (tx) => {
      const updatedRows = await tx.$queryRaw<ReservedEventRow[]>`
        UPDATE "Event"
        SET "seatsAvailable" = "seatsAvailable" - ${input.tickets},
            "updatedAt" = ${input.now}
        WHERE "id" = ${input.eventId}
          AND "seatsAvailable" >= ${input.tickets}
          AND "startsAt" > ${input.now}
          AND "deletedAt" IS NULL
        RETURNING "priceCents"
      `;

      const reserved = updatedRows[0];
      if (!reserved) {
        const event = await tx.event.findUnique({
          where: { id: input.eventId },
          select: { deletedAt: true, startsAt: true },
        });

        if (!event) {
          throw new NotFoundError("Event not found");
        }
        if (event.deletedAt !== null) {
          throw new NotFoundError("Event not found");
        }
        if (event.startsAt.getTime() <= input.now.getTime()) {
          throw new EventStartedError();
        }
        throw new SoldOutError();
      }

      return tx.booking.create({
        data: {
          userId: input.userId,
          eventId: input.eventId,
          tickets: input.tickets,
          totalPriceCents: reserved.priceCents * input.tickets,
          bookedAt: input.now,
          status: "CONFIRMED",
        },
      });
    });
  }
}
