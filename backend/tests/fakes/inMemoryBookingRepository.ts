import { randomUUID } from "node:crypto";
import {
  AlreadyCancelledError,
  EventStartedError,
  ForbiddenError,
  NotFoundError,
} from "../../src/domain/errors.js";
import type {
  AtomicBookInput,
  BookingRecord,
  BookingRepository,
  BookingWithEvent,
  CancelBookingInput,
} from "../../src/repositories/booking.repository.js";
import type { InMemoryEventRepository } from "./inMemoryEventRepository.js";

export class InMemoryBookingRepository implements BookingRepository {
  private readonly bookings = new Map<string, BookingRecord>();
  private readonly eventRepo: InMemoryEventRepository;

  constructor(eventRepo: InMemoryEventRepository) {
    this.eventRepo = eventRepo;
  }

  bookAtomic(input: AtomicBookInput): Promise<BookingRecord> {
    const reserved = this.eventRepo.reserveSeatsAtomic(input.eventId, input.tickets, input.now);

    const record: BookingRecord = {
      id: randomUUID(),
      userId: input.userId,
      eventId: input.eventId,
      tickets: input.tickets,
      totalPriceCents: reserved.priceCents * input.tickets,
      bookedAt: new Date(input.now.getTime()),
      status: "CONFIRMED",
      cancelledAt: null,
    };

    this.bookings.set(record.id, record);
    return Promise.resolve({ ...record });
  }

  findByUserIdWithEvent(userId: string): Promise<BookingWithEvent[]> {
    const items: BookingWithEvent[] = [];

    for (const booking of this.bookings.values()) {
      if (booking.userId !== userId) {
        continue;
      }
      const event = this.eventRepo.findAnyById(booking.eventId);
      if (!event) {
        continue;
      }
      items.push({
        ...booking,
        event: {
          id: event.id,
          code: event.code,
          name: event.name,
          venue: event.venue,
          category: event.category,
          startsAt: event.startsAt,
          priceCents: event.priceCents,
          deletedAt: event.deletedAt,
        },
      });
    }

    items.sort((a, b) => b.bookedAt.getTime() - a.bookedAt.getTime());
    return Promise.resolve(items);
  }

  cancelAtomic(input: CancelBookingInput): Promise<BookingRecord> {
    const booking = this.bookings.get(input.bookingId);
    if (!booking) {
      return Promise.reject(new NotFoundError("Booking not found"));
    }
    if (booking.userId !== input.userId) {
      return Promise.reject(new ForbiddenError("You can only cancel your own bookings"));
    }
    if (booking.status !== "CONFIRMED") {
      return Promise.reject(new AlreadyCancelledError());
    }

    const event = this.eventRepo.findAnyById(booking.eventId);
    if (!event) {
      return Promise.reject(new NotFoundError("Event not found"));
    }
    if (event.startsAt.getTime() <= input.now.getTime()) {
      return Promise.reject(
        new EventStartedError("Cannot cancel a booking after the event has started"),
      );
    }

    const updated: BookingRecord = {
      ...booking,
      status: "CANCELLED",
      cancelledAt: new Date(input.now.getTime()),
    };
    this.bookings.set(booking.id, updated);
    this.eventRepo.restoreSeats(booking.eventId, booking.tickets, input.now);

    return Promise.resolve({ ...updated });
  }
}
