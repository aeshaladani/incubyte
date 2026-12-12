import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { JwtTokenService } from "../../src/lib/security.js";
import { EventService } from "../../src/services/event.service.js";
import { InMemoryEventRepository } from "../fakes/inMemoryEventRepository.js";
import { FakeClock } from "../helpers/fakeClock.js";

describe("GET /api/events/search", () => {
  async function setup() {
    const eventRepo = new InMemoryEventRepository();
    const clock = new FakeClock("2026-06-01T12:00:00.000Z");
    const tokenService = new JwtTokenService("search-test-jwt-secret-123456", "1h");
    const eventService = new EventService(eventRepo, clock);
    const app = createApp({ eventService, tokenService });
    const userToken = tokenService.sign({ sub: "user-1", role: "USER" });

    await eventService.createEvent({
      code: "JAZZ-1",
      name: "Blue Note Jazz",
      venue: "Downtown Club",
      category: "CONCERT",
      startsAt: new Date("2026-06-10T20:00:00.000Z"),
      priceCents: 4500,
      seatsAvailable: 50,
    });
    await eventService.createEvent({
      code: "TECH-1",
      name: "TypeScript Conf",
      venue: "Tech Hub",
      category: "CONFERENCE",
      startsAt: new Date("2026-06-15T09:00:00.000Z"),
      priceCents: 12000,
      seatsAvailable: 100,
    });

    return { app, userToken };
  }

  it("matches /api/events/search before /:id and combines query filters with pagination", async () => {
    const { app, userToken } = await setup();

    const res = await request(app)
      .get("/api/events/search?q=jazz&category=concert&minPrice=4000&maxPrice=5000&page=1&limit=5")
      .set("Authorization", `Bearer ${userToken}`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      events: [{ code: "JAZZ-1", name: "Blue Note Jazz" }],
      pagination: { page: 1, limit: 5, total: 1, totalPages: 1 },
    });
  });

  it("returns 400 when date range or price range query parameters are invalid", async () => {
    const { app, userToken } = await setup();

    const badPrice = await request(app)
      .get("/api/events/search?minPrice=5000&maxPrice=1000")
      .set("Authorization", `Bearer ${userToken}`);
    expect(badPrice.status).toBe(400);

    const badDate = await request(app)
      .get("/api/events/search?dateFrom=2026-06-20&dateTo=2026-06-10")
      .set("Authorization", `Bearer ${userToken}`);
    expect(badDate.status).toBe(400);
  });

  it("requires authentication", async () => {
    const { app } = await setup();

    const res = await request(app).get("/api/events/search?q=jazz");
    expect(res.status).toBe(401);
  });
});
