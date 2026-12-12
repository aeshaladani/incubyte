import { describe, expect, it } from "vitest";
import {
  AlreadyCancelledError,
  EventStartedError,
  ForbiddenError,
  NotFoundError,
} from "../../src/domain/errors.js";
import { BookingService } from "../../src/services/booking.service.js";
import { EventService } from "../../src/services/event.service.js";
import { InMemoryBookingRepository } from "../fakes/inMemoryBookingRepository.js";
import { InMemoryEventRepository } from "../fakes/inMemoryEventRepository.js";
import { FakeClock } from "../helpers/fakeClock.js";

describe("BookingService my bookings & cancellation", () => {
  async function setup(initialTime = "2026-06-01T12:00:00.000Z") {
    const eventRepo = new InMemoryEventRepository();
    const bookingRepo = new InMemoryBookingRepository(eventRepo);
    const clock = new FakeClock(initialTime);
    const eventService = new EventService(eventRepo, clock);
    const bookingService = new BookingService(bookingRepo, clock);

    const event1 = await eventService.createEvent({
      code: "EV-1",
      name: "First Concert",
      venue: "Arena A",
      category: "CONCERT",
      startsAt: new Date("2026-06-10T18:00:00.000Z"),
      priceCents: 3000,
      seatsAvailable: 10,
    });
    const event2 = await eventService.createEvent({
      code: "EV-2",
      name: "Second Conf",
      venue: "Hall B",
      category: "CONFERENCE",
      startsAt: new Date("2026-06-20T09:00:00.000Z"),
      priceCents: 5000,
      seatsAvailable: 10,
    });

    return { eventService, bookingService, clock, event1, event2 };
  }

  it("returns only the user's bookings with event summaries sorted newest first", async () => {
    const { bookingService, eventService, clock, event1, event2 } = await setup();

    const b1 = await bookingService.bookTickets({
      userId: "user-1",
      eventId: event1.id,
      tickets: 2,
    });
    clock.advanceByMs(60_000);
    await bookingService.bookTickets({
      userId: "user-2",
      eventId: event1.id,
      tickets: 1,
    });
    clock.advanceByMs(60_000);
    const b3 = await bookingService.bookTickets({
      userId: "user-1",
      eventId: event2.id,
      tickets: 3,
    });

    // Soft-deleted event should still keep existing booking summary visible
    await eventService.softDeleteEvent(event1.id);

    const myBookings = await bookingService.getMyBookings("user-1");
    expect(myBookings.map((b) => b.id)).toEqual([b3.id, b1.id]);
    expect(myBookings[0]?.event).toMatchObject({
      id: event2.id,
      code: "EV-2",
      name: "Second Conf",
      venue: "Hall B",
      category: "CONFERENCE",
    });
    expect(myBookings[1]?.event).toMatchObject({
      id: event1.id,
      code: "EV-1",
      name: "First Concert",
    });
  });

  it("cancels a CONFIRMED booking before start, sets cancelledAt, and returns seats", async () => {
    const { bookingService, eventService, clock, event1 } = await setup();

    const booking = await bookingService.bookTickets({
      userId: "user-1",
      eventId: event1.id,
      tickets: 4,
    });
    expect((await eventService.getEventById(event1.id)).seatsAvailable).toBe(6);

    clock.setNow("2026-06-05T10:00:00.000Z");
    const cancelled = await bookingService.cancelBooking("user-1", booking.id);

    expect(cancelled.status).toBe("CANCELLED");
    expect(cancelled.cancelledAt?.toISOString()).toBe("2026-06-05T10:00:00.000Z");
    expect((await eventService.getEventById(event1.id)).seatsAvailable).toBe(10);
  });

  it("rejects cancelling unknown booking (404), another user's booking (403), or twice (409)", async () => {
    const { bookingService, eventService, event1 } = await setup();

    const booking = await bookingService.bookTickets({
      userId: "user-1",
      eventId: event1.id,
      tickets: 2,
    });

    await expect(bookingService.cancelBooking("user-1", "unknown-booking")).rejects.toThrow(
      NotFoundError,
    );
    await expect(bookingService.cancelBooking("user-2", booking.id)).rejects.toThrow(
      ForbiddenError,
    );

    await bookingService.cancelBooking("user-1", booking.id);
    await expect(bookingService.cancelBooking("user-1", booking.id)).rejects.toThrow(
      AlreadyCancelledError,
    );

    // Seats should only be returned once
    expect((await eventService.getEventById(event1.id)).seatsAvailable).toBe(10);
  });

  it("rejects cancelling at or after event start time", async () => {
    const { bookingService, eventService, clock, event1 } = await setup();

    const booking = await bookingService.bookTickets({
      userId: "user-1",
      eventId: event1.id,
      tickets: 2,
    });

    clock.setNow("2026-06-10T18:00:00.000Z");
    await expect(bookingService.cancelBooking("user-1", booking.id)).rejects.toThrow(
      EventStartedError,
    );

    clock.setNow("2026-06-10T19:00:00.000Z");
    await expect(bookingService.cancelBooking("user-1", booking.id)).rejects.toThrow(
      EventStartedError,
    );

    expect((await eventService.getEventById(event1.id)).seatsAvailable).toBe(8);
  });

  it("prevents double seat restoration under concurrent cancel requests", async () => {
    const { bookingService, eventService, event1 } = await setup();

    const booking = await bookingService.bookTickets({
      userId: "user-1",
      eventId: event1.id,
      tickets: 3,
    });

    const outcomes = await Promise.allSettled([
      bookingService.cancelBooking("user-1", booking.id),
      bookingService.cancelBooking("user-1", booking.id),
    ]);

    expect(outcomes.filter((o) => o.status === "fulfilled")).toHaveLength(1);
    const rejected = outcomes.filter((o) => o.status === "rejected");
    expect(rejected).toHaveLength(1);
    expect(rejected[0]?.reason).toBeInstanceOf(AlreadyCancelledError);
    expect((await eventService.getEventById(event1.id)).seatsAvailable).toBe(10);
  });
});
