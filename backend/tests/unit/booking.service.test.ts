import { describe, expect, it } from "vitest";
import {
  EventStartedError,
  NotFoundError,
  SoldOutError,
  ValidationError,
} from "../../src/domain/errors.js";
import { BookingService } from "../../src/services/booking.service.js";
import { EventService } from "../../src/services/event.service.js";
import { InMemoryBookingRepository } from "../fakes/inMemoryBookingRepository.js";
import { InMemoryEventRepository } from "../fakes/inMemoryEventRepository.js";
import { FakeClock } from "../helpers/fakeClock.js";

describe("BookingService & EventService.addSeats", () => {
  async function setup(initialTime = "2026-06-01T12:00:00.000Z") {
    const eventRepo = new InMemoryEventRepository();
    const bookingRepo = new InMemoryBookingRepository(eventRepo);
    const clock = new FakeClock(initialTime);
    const eventService = new EventService(eventRepo, clock);
    const bookingService = new BookingService(bookingRepo, clock);

    const event = await eventService.createEvent({
      code: "CONF-2026",
      name: "Craft Conf",
      venue: "Main Hall",
      category: "CONFERENCE",
      startsAt: new Date("2026-06-10T10:00:00.000Z"),
      priceCents: 2500,
      seatsAvailable: 5,
    });

    return { eventRepo, bookingRepo, clock, eventService, bookingService, event };
  }

  it("adds seats to an active event and rejects non-existent or soft-deleted events", async () => {
    const { eventService, event } = await setup();

    const updated = await eventService.addSeats(event.id, 15);
    expect(updated.seatsAvailable).toBe(20);

    await expect(eventService.addSeats("missing-id", 5)).rejects.toThrow(NotFoundError);

    await eventService.softDeleteEvent(event.id);
    await expect(eventService.addSeats(event.id, 5)).rejects.toThrow(NotFoundError);
  });

  it("books tickets, snapshots totalPriceCents, decrements seatsAvailable, and resists later price edits", async () => {
    const { eventService, bookingService, event, clock } = await setup();

    const booking = await bookingService.bookTickets({
      userId: "user-1",
      eventId: event.id,
      tickets: 3,
    });

    expect(booking.userId).toBe("user-1");
    expect(booking.eventId).toBe(event.id);
    expect(booking.tickets).toBe(3);
    expect(booking.totalPriceCents).toBe(7500);
    expect(booking.status).toBe("CONFIRMED");
    expect(booking.bookedAt.toISOString()).toBe(clock.now().toISOString());
    expect(booking.cancelledAt).toBeNull();

    const refreshed = await eventService.getEventById(event.id);
    expect(refreshed.seatsAvailable).toBe(2);

    // Updating event price afterwards must not alter existing booking snapshot
    await eventService.updateEvent(event.id, { priceCents: 9999 });
    expect(booking.totalPriceCents).toBe(7500);

    // Exact boundary: book remaining 2 seats
    const secondBooking = await bookingService.bookTickets({
      userId: "user-2",
      eventId: event.id,
      tickets: 2,
    });
    expect(secondBooking.totalPriceCents).toBe(19998);
    expect((await eventService.getEventById(event.id)).seatsAvailable).toBe(0);
  });

  it("rejects invalid ticket counts without changing seatsAvailable", async () => {
    const { eventService, bookingService, event } = await setup();

    for (const invalidCount of [0, -1, 1.5, Number.NaN]) {
      await expect(
        bookingService.bookTickets({
          userId: "user-1",
          eventId: event.id,
          tickets: invalidCount,
        }),
      ).rejects.toThrow(ValidationError);
    }

    expect((await eventService.getEventById(event.id)).seatsAvailable).toBe(5);
  });

  it("rejects booking when seats are insufficient or event is sold out without altering seatsAvailable", async () => {
    const { eventService, bookingService, event } = await setup();

    await expect(
      bookingService.bookTickets({
        userId: "user-1",
        eventId: event.id,
        tickets: 6,
      }),
    ).rejects.toThrow(SoldOutError);

    expect((await eventService.getEventById(event.id)).seatsAvailable).toBe(5);
  });

  it("rejects booking at or after event start time and for soft-deleted/missing events", async () => {
    const { eventService, bookingService, event, clock } = await setup();

    // Exact start boundary (startsAt === now)
    clock.setNow("2026-06-10T10:00:00.000Z");
    await expect(
      bookingService.bookTickets({ userId: "user-1", eventId: event.id, tickets: 1 }),
    ).rejects.toThrow(EventStartedError);

    // After start
    clock.setNow("2026-06-10T11:00:00.000Z");
    await expect(
      bookingService.bookTickets({ userId: "user-1", eventId: event.id, tickets: 1 }),
    ).rejects.toThrow(EventStartedError);

    expect((await eventService.getEventById(event.id)).seatsAvailable).toBe(5);

    // Soft-deleted or missing event
    clock.setNow("2026-06-01T12:00:00.000Z");
    await eventService.softDeleteEvent(event.id);
    await expect(
      bookingService.bookTickets({ userId: "user-1", eventId: event.id, tickets: 1 }),
    ).rejects.toThrow(NotFoundError);
    await expect(
      bookingService.bookTickets({ userId: "user-1", eventId: "unknown-id", tickets: 1 }),
    ).rejects.toThrow(NotFoundError);
  });

  it("prevents overselling under 20 concurrent booking attempts for 5 seats", async () => {
    const { eventService, bookingService, event } = await setup();

    const outcomes = await Promise.allSettled(
      Array.from({ length: 20 }, (_, i) =>
        bookingService.bookTickets({
          userId: `user-${String(i)}`,
          eventId: event.id,
          tickets: 1,
        }),
      ),
    );

    const fulfilled = outcomes.filter((o) => o.status === "fulfilled");
    const rejected = outcomes.filter((o) => o.status === "rejected");

    expect(fulfilled).toHaveLength(5);
    expect(rejected).toHaveLength(15);
    for (const failure of rejected) {
      expect(failure.reason).toBeInstanceOf(SoldOutError);
    }
    expect((await eventService.getEventById(event.id)).seatsAvailable).toBe(0);
  });
});
