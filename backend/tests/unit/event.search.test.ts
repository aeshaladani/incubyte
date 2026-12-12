import { describe, expect, it } from "vitest";
import { ValidationError } from "../../src/domain/errors.js";
import { EventService } from "../../src/services/event.service.js";
import { InMemoryEventRepository } from "../fakes/inMemoryEventRepository.js";
import { FakeClock } from "../helpers/fakeClock.js";

describe("EventService.searchEvents", () => {
  async function seedEvents() {
    const eventRepo = new InMemoryEventRepository();
    const clock = new FakeClock("2026-06-01T12:00:00.000Z");
    const service = new EventService(eventRepo, clock);

    const e1 = await service.createEvent({
      code: "ROCK-1",
      name: "Midnight Rock Concert",
      venue: "Madison Square",
      category: "CONCERT",
      startsAt: new Date("2026-06-05T20:00:00.000Z"),
      priceCents: 5000,
      seatsAvailable: 100,
    });
    const e2 = await service.createEvent({
      code: "CONF-1",
      name: "Cloud Native Summit",
      venue: "Moscone Center",
      category: "CONFERENCE",
      startsAt: new Date("2026-06-10T09:00:00.000Z"),
      priceCents: 15000,
      seatsAvailable: 200,
    });
    const e3 = await service.createEvent({
      code: "ROCK-2",
      name: "Acoustic Rock Evening",
      venue: "Blue Note Arena",
      category: "CONCERT",
      startsAt: new Date("2026-06-15T19:00:00.000Z"),
      priceCents: 3500,
      seatsAvailable: 60,
    });
    const deleted = await service.createEvent({
      code: "ROCK-DEL",
      name: "Cancelled Rock Show",
      venue: "Madison Square",
      category: "CONCERT",
      startsAt: new Date("2026-06-08T19:00:00.000Z"),
      priceCents: 4000,
      seatsAvailable: 50,
    });
    await service.softDeleteEvent(deleted.id);

    // Advance clock past e1? Keep at June 1 first, then advance in specific test
    return { service, clock, e1, e2, e3 };
  }

  it("filters by case-insensitive name query q, venue, and category", async () => {
    const { service, e1, e3 } = await seedEvents();

    const byQ = await service.searchEvents({ q: "rock" }, { page: 1, limit: 10 });
    expect(byQ.events.map((e) => e.id)).toEqual([e1.id, e3.id]);

    const byVenueAndCategory = await service.searchEvents(
      { venue: "blue note", category: "CONCERT" },
      { page: 1, limit: 10 },
    );
    expect(byVenueAndCategory.events.map((e) => e.id)).toEqual([e3.id]);
  });

  it("filters by date range, price range, and excludes past events", async () => {
    const { service, clock, e2, e3 } = await seedEvents();

    // Advance clock past e1
    clock.setNow("2026-06-06T00:00:00.000Z");

    const upcomingAll = await service.searchEvents({}, { page: 1, limit: 10 });
    expect(upcomingAll.events.map((e) => e.id)).toEqual([e2.id, e3.id]);

    const priceFiltered = await service.searchEvents(
      { minPrice: 3000, maxPrice: 5000 },
      { page: 1, limit: 10 },
    );
    expect(priceFiltered.events.map((e) => e.id)).toEqual([e3.id]);

    const dateFiltered = await service.searchEvents(
      {
        dateFrom: new Date("2026-06-09T00:00:00.000Z"),
        dateTo: new Date("2026-06-12T23:59:59.999Z"),
      },
      { page: 1, limit: 10 },
    );
    expect(dateFiltered.events.map((e) => e.id)).toEqual([e2.id]);
  });

  it("rejects inverted date or price ranges with ValidationError", async () => {
    const { service } = await seedEvents();

    await expect(
      service.searchEvents(
        {
          dateFrom: new Date("2026-06-20T00:00:00.000Z"),
          dateTo: new Date("2026-06-10T00:00:00.000Z"),
        },
        { page: 1, limit: 10 },
      ),
    ).rejects.toThrow(ValidationError);

    await expect(
      service.searchEvents({ minPrice: 5000, maxPrice: 1000 }, { page: 1, limit: 10 }),
    ).rejects.toThrow(ValidationError);
  });

  it("paginates search results sorted by startsAt ascending", async () => {
    const { service, e2, e3 } = await seedEvents();

    const page2 = await service.searchEvents({}, { page: 2, limit: 1 });
    expect(page2.events.map((e) => e.id)).toEqual([e2.id]);
    expect(page2.pagination).toEqual({ page: 2, limit: 1, total: 3, totalPages: 3 });

    const page3 = await service.searchEvents({}, { page: 3, limit: 1 });
    expect(page3.events.map((e) => e.id)).toEqual([e3.id]);
  });
});
