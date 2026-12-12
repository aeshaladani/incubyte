import { describe, expect, it } from "vitest";
import { DuplicateCodeError, NotFoundError, ValidationError } from "../../src/domain/errors.js";
import { EventService } from "../../src/services/event.service.js";
import { InMemoryEventRepository } from "../fakes/inMemoryEventRepository.js";
import { FakeClock } from "../helpers/fakeClock.js";

describe("EventService", () => {
  function setup(initialTime = "2026-06-01T12:00:00.000Z") {
    const eventRepo = new InMemoryEventRepository();
    const clock = new FakeClock(initialTime);
    const service = new EventService(eventRepo, clock);
    return { eventRepo, clock, service };
  }

  it("creates an event with trimmed/uppercased code when startsAt is in the future", async () => {
    const { service } = setup("2026-06-01T12:00:00.000Z");

    const created = await service.createEvent({
      code: "  rock-2026 ",
      name: "  Summer Rock Fest ",
      venue: "  City Arena  ",
      category: "CONCERT",
      startsAt: new Date("2026-06-10T18:00:00.000Z"),
      priceCents: 4999,
      seatsAvailable: 100,
    });

    expect(created.code).toBe("ROCK-2026");
    expect(created.name).toBe("Summer Rock Fest");
    expect(created.venue).toBe("City Arena");
    expect(created.priceCents).toBe(4999);
    expect(created.seatsAvailable).toBe(100);
    expect("deletedAt" in created).toBe(false);
  });

  it("rejects creating an event at or before current clock time", async () => {
    const { service } = setup("2026-06-01T12:00:00.000Z");

    await expect(
      service.createEvent({
        code: "PAST-1",
        name: "Past Show",
        venue: "Hall",
        category: "THEATRE",
        startsAt: new Date("2026-06-01T11:59:59.000Z"),
        priceCents: 2000,
        seatsAvailable: 50,
      }),
    ).rejects.toThrow(ValidationError);

    await expect(
      service.createEvent({
        code: "EXACT-NOW",
        name: "Exact Now Show",
        venue: "Hall",
        category: "THEATRE",
        startsAt: new Date("2026-06-01T12:00:00.000Z"),
        priceCents: 2000,
        seatsAvailable: 50,
      }),
    ).rejects.toThrow(ValidationError);
  });

  it("rejects duplicate event codes regardless of case or surrounding spaces", async () => {
    const { service } = setup();

    await service.createEvent({
      code: "CONF-01",
      name: "Tech Conf",
      venue: "Center",
      category: "CONFERENCE",
      startsAt: new Date("2026-06-10T09:00:00.000Z"),
      priceCents: 10000,
      seatsAvailable: 200,
    });

    await expect(
      service.createEvent({
        code: "  conf-01 ",
        name: "Another Conf",
        venue: "Center 2",
        category: "CONFERENCE",
        startsAt: new Date("2026-06-12T09:00:00.000Z"),
        priceCents: 12000,
        seatsAvailable: 150,
      }),
    ).rejects.toThrow(DuplicateCodeError);
  });

  it("lists only upcoming non-deleted events sorted by startsAt ascending with pagination", async () => {
    const { service, clock } = setup("2026-06-01T12:00:00.000Z");

    await service.createEvent({
      code: "EV-3",
      name: "Third",
      venue: "V",
      category: "SPORTS",
      startsAt: new Date("2026-06-30T10:00:00.000Z"),
      priceCents: 1000,
      seatsAvailable: 10,
    });
    const ev1 = await service.createEvent({
      code: "EV-1",
      name: "First",
      venue: "V",
      category: "CONCERT",
      startsAt: new Date("2026-06-05T10:00:00.000Z"),
      priceCents: 1000,
      seatsAvailable: 10,
    });
    const ev2 = await service.createEvent({
      code: "EV-2",
      name: "Second",
      venue: "V",
      category: "THEATRE",
      startsAt: new Date("2026-06-10T10:00:00.000Z"),
      priceCents: 1000,
      seatsAvailable: 10,
    });
    const toDelete = await service.createEvent({
      code: "EV-DEL",
      name: "Deleted",
      venue: "V",
      category: "THEATRE",
      startsAt: new Date("2026-06-06T10:00:00.000Z"),
      priceCents: 1000,
      seatsAvailable: 10,
    });
    await service.softDeleteEvent(toDelete.id);

    // Advance clock past ev1 so ev1 is no longer upcoming
    clock.setNow("2026-06-05T10:00:00.000Z");

    const page1 = await service.listUpcomingEvents({ page: 1, limit: 1 });
    expect(page1.events.map((e) => e.id)).toEqual([ev2.id]);
    expect(page1.pagination).toEqual({ page: 1, limit: 1, total: 2, totalPages: 2 });

    const page2 = await service.listUpcomingEvents({ page: 2, limit: 1 });
    expect(page2.events.map((e) => e.code)).toEqual(["EV-3"]);
    expect(ev1.id).not.toBe(ev2.id);
  });

  it("updates allowed fields without altering seatsAvailable and enforces unique codes across different events", async () => {
    const { service } = setup();

    const first = await service.createEvent({
      code: "CODE-A",
      name: "Event A",
      venue: "Venue A",
      category: "CONCERT",
      startsAt: new Date("2026-06-15T18:00:00.000Z"),
      priceCents: 3000,
      seatsAvailable: 42,
    });
    await service.createEvent({
      code: "CODE-B",
      name: "Event B",
      venue: "Venue B",
      category: "SPORTS",
      startsAt: new Date("2026-06-20T18:00:00.000Z"),
      priceCents: 4000,
      seatsAvailable: 50,
    });

    // Same event keeping its own code (different casing) succeeds
    const updated = await service.updateEvent(first.id, {
      code: " code-a ",
      name: "Event A Updated",
      priceCents: 3500,
    });
    expect(updated.code).toBe("CODE-A");
    expect(updated.name).toBe("Event A Updated");
    expect(updated.priceCents).toBe(3500);
    expect(updated.seatsAvailable).toBe(42);

    // Changing to a code used by another event fails with 409 DuplicateCodeError
    await expect(service.updateEvent(first.id, { code: "code-b" })).rejects.toThrow(
      DuplicateCodeError,
    );

    // Updating startsAt to a past/current time is rejected
    await expect(
      service.updateEvent(first.id, { startsAt: new Date("2026-06-01T12:00:00.000Z") }),
    ).rejects.toThrow(ValidationError);

    // Invalid seat additions (0, negative, decimal) are rejected at the service boundary
    for (const badSeats of [0, -5, 1.5]) {
      await expect(service.addSeats(first.id, badSeats)).rejects.toThrow(ValidationError);
    }
  });

  it("soft deletes an event and throws NotFoundError on subsequent get, update, or delete", async () => {
    const { service } = setup();

    const event = await service.createEvent({
      code: "SOFT-1",
      name: "Temp Event",
      venue: "Venue",
      category: "CONFERENCE",
      startsAt: new Date("2026-06-20T10:00:00.000Z"),
      priceCents: 1500,
      seatsAvailable: 25,
    });

    await service.softDeleteEvent(event.id);

    await expect(service.getEventById(event.id)).rejects.toThrow(NotFoundError);
    await expect(service.updateEvent(event.id, { name: "Nope" })).rejects.toThrow(NotFoundError);
    await expect(service.softDeleteEvent(event.id)).rejects.toThrow(NotFoundError);
  });
});
