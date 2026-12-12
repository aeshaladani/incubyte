import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { JwtTokenService } from "../../src/lib/security.js";
import { BookingService } from "../../src/services/booking.service.js";
import { EventService } from "../../src/services/event.service.js";
import { InMemoryBookingRepository } from "../fakes/inMemoryBookingRepository.js";
import { InMemoryEventRepository } from "../fakes/inMemoryEventRepository.js";
import { FakeClock } from "../helpers/fakeClock.js";

describe("Booking & Add-Seats API", () => {
  async function setup(initialTime = "2026-06-01T12:00:00.000Z") {
    const eventRepo = new InMemoryEventRepository();
    const bookingRepo = new InMemoryBookingRepository(eventRepo);
    const clock = new FakeClock(initialTime);
    const tokenService = new JwtTokenService("booking-test-jwt-secret-123456", "1h");
    const eventService = new EventService(eventRepo, clock);
    const bookingService = new BookingService(bookingRepo, clock);
    const app = createApp({ eventService, bookingService, tokenService });

    const userToken = tokenService.sign({ sub: "user-1", role: "USER" });
    const adminToken = tokenService.sign({ sub: "admin-1", role: "ADMIN" });

    const event = await eventService.createEvent({
      code: "SHOW-1",
      name: "Evening Theatre",
      venue: "Royal Stage",
      category: "THEATRE",
      startsAt: new Date("2026-06-15T19:00:00.000Z"),
      priceCents: 4000,
      seatsAvailable: 4,
    });

    return { app, clock, userToken, adminToken, event };
  }

  it("enforces authentication and ADMIN role on POST /api/events/:id/add-seats", async () => {
    const { app, userToken, adminToken, event } = await setup();

    expect(
      (await request(app).post(`/api/events/${event.id}/add-seats`).send({ seats: 10 })).status,
    ).toBe(401);

    const userRes = await request(app)
      .post(`/api/events/${event.id}/add-seats`)
      .set("Authorization", `Bearer ${userToken}`)
      .send({ seats: 10 });
    expect(userRes.status).toBe(403);

    const badRes = await request(app)
      .post(`/api/events/${event.id}/add-seats`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ seats: 0 });
    expect(badRes.status).toBe(400);

    const adminRes = await request(app)
      .post(`/api/events/${event.id}/add-seats`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ seats: 10 });
    expect(adminRes.status).toBe(200);
    expect(adminRes.body).toMatchObject({ event: { seatsAvailable: 14 } });
  });

  it("validates ticket counts strictly on POST /api/events/:id/book without changing seatsAvailable", async () => {
    const { app, userToken, event } = await setup();

    for (const payload of [
      {},
      { tickets: 0 },
      { tickets: -2 },
      { tickets: 1.5 },
      { tickets: "2" },
      { tickets: null },
    ]) {
      const res = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set("Authorization", `Bearer ${userToken}`)
        .send(payload);
      expect(res.status).toBe(400);
    }

    const detail = await request(app)
      .get(`/api/events/${event.id}`)
      .set("Authorization", `Bearer ${userToken}`);
    expect(detail.body).toMatchObject({ event: { seatsAvailable: 4 } });
  });

  it("books tickets (201), snapshots price across edits, and rejects overselling or started events (409)", async () => {
    const { app, clock, userToken, adminToken, event } = await setup();

    const bookRes = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", `Bearer ${userToken}`)
      .send({ tickets: 3 });

    expect(bookRes.status).toBe(201);
    expect(bookRes.body).toMatchObject({
      booking: {
        userId: "user-1",
        eventId: event.id,
        tickets: 3,
        totalPriceCents: 12000,
        status: "CONFIRMED",
      },
    });

    // Update price afterwards -> booking snapshot remains 12000
    await request(app)
      .put(`/api/events/${event.id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ priceCents: 9000 });

    const bookingPayload = (bookRes.body as { booking: { totalPriceCents: number } }).booking;
    expect(bookingPayload.totalPriceCents).toBe(12000);

    // Only 1 seat left -> requesting 2 returns 409
    const oversellRes = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", `Bearer ${userToken}`)
      .send({ tickets: 2 });
    expect(oversellRes.status).toBe(409);
    expect(oversellRes.body).toMatchObject({ error: { code: "SOLD_OUT" } });

    // Advance clock to start time -> requesting remaining 1 seat returns 409 EVENT_STARTED
    clock.setNow("2026-06-15T19:00:00.000Z");
    const startedRes = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", `Bearer ${userToken}`)
      .send({ tickets: 1 });
    expect(startedRes.status).toBe(409);
    expect(startedRes.body).toMatchObject({ error: { code: "EVENT_STARTED" } });
  });
});
