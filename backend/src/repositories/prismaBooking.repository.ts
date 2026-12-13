import type { PrismaClient } from "@prisma/client";
import {
  AlreadyCancelledError,
  EventStartedError,
  ForbiddenError,
  NotFoundError,
  SoldOutError,
} from "../domain/errors.js";
import type {
  AtomicBookInput,
  BookingRecord,
  BookingRepository,
  BookingWithEvent,
  CancelBookingInput,
} from "./booking.repository.js";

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
    return this.prisma.$transaction(
      async (tx) => {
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
      },
      { maxWait: 25_000, timeout: 25_000 },
    );
  }

  async findByUserIdWithEvent(userId: string): Promise<BookingWithEvent[]> {
    return this.prisma.booking.findMany({
      where: { userId },
      orderBy: [{ bookedAt: "desc" }, { id: "desc" }],
      include: {
        event: {
          select: {
            id: true,
            code: true,
            name: true,
            venue: true,
            category: true,
            startsAt: true,
            priceCents: true,
            deletedAt: true,
          },
        },
      },
    });
  }

  /**
   * Cancels a CONFIRMED booking atomically inside a transaction using a
   * conditional update WHERE status = CONFIRMED so concurrent cancel requests
   * cannot restore seats twice.
   */
  async cancelAtomic(input: CancelBookingInput): Promise<BookingRecord> {
    return this.prisma.$transaction(
      async (tx) => {
        const booking = await tx.booking.findUnique({
          where: { id: input.bookingId },
          include: {
            event: {
              select: { startsAt: true },
            },
          },
        });

        if (!booking) {
          throw new NotFoundError("Booking not found");
        }
        if (booking.userId !== input.userId) {
          throw new ForbiddenError("You can only cancel your own bookings");
        }
        if (booking.status !== "CONFIRMED") {
          throw new AlreadyCancelledError();
        }
        if (booking.event.startsAt.getTime() <= input.now.getTime()) {
          throw new EventStartedError("Cannot cancel a booking after the event has started");
        }

        const updated = await tx.booking.updateMany({
          where: {
            id: input.bookingId,
            userId: input.userId,
            status: "CONFIRMED",
          },
          data: {
            status: "CANCELLED",
            cancelledAt: input.now,
          },
        });

        if (updated.count === 0) {
          throw new AlreadyCancelledError();
        }

        await tx.event.update({
          where: { id: booking.eventId },
          data: {
            seatsAvailable: { increment: booking.tickets },
            updatedAt: input.now,
          },
        });

        return tx.booking.findUniqueOrThrow({
          where: { id: input.bookingId },
        });
      },
      { maxWait: 25_000, timeout: 25_000 },
    );
  }
}
