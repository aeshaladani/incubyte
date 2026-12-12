import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { JwtTokenService } from "../../src/lib/security.js";
import { BookingService } from "../../src/services/booking.service.js";
import { EventService } from "../../src/services/event.service.js";
import { InMemoryBookingRepository } from "../fakes/inMemoryBookingRepository.js";
import { InMemoryEventRepository } from "../fakes/inMemoryEventRepository.js";
import { FakeClock } from "../helpers/fakeClock.js";

describe("My Bookings & Cancel API (/api/bookings)", () => {
  async function setup(initialTime = "2026-06-01T12:00:00.000Z") {
    const eventRepo = new InMemoryEventRepository();
    const bookingRepo = new InMemoryBookingRepository(eventRepo);
    const clock = new FakeClock(initialTime);
    const tokenService = new JwtTokenService("bookings-me-cancel-secret-12345", "1h");
    const eventService = new EventService(eventRepo, clock);
    const bookingService = new BookingService(bookingRepo, clock);
    const app = createApp({ eventService, bookingService, tokenService });

    const user1Token = tokenService.sign({ sub: "user-1", role: "USER" });
    const user2Token = tokenService.sign({ sub: "user-2", role: "USER" });

    const event = await eventService.createEvent({
      code: "OPERA-1",
      name: "Grand Opera",
      venue: "Opera House",
      category: "THEATRE",
      startsAt: new Date("2026-06-15T19:00:00.000Z"),
      priceCents: 6000,
      seatsAvailable: 10,
    });

    return { app, clock, user1Token, user2Token, event };
  }

  it("requires authentication on GET /api/bookings/me and POST /api/bookings/:id/cancel", async () => {
    const { app } = await setup();

    expect((await request(app).get("/api/bookings/me")).status).toBe(401);
    expect((await request(app).post("/api/bookings/b1/cancel")).status).toBe(401);
  });

  it("lists the logged-in user's bookings newest first and handles cancellation rules", async () => {
    const { app, clock, user1Token, user2Token, event } = await setup();

    const firstBook = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", `Bearer ${user1Token}`)
      .send({ tickets: 2 });
    clock.advanceByMs(10_000);
    const secondBook = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", `Bearer ${user1Token}`)
      .send({ tickets: 3 });

    const firstId = (firstBook.body as { booking: { id: string } }).booking.id;
    const secondId = (secondBook.body as { booking: { id: string } }).booking.id;

    // List bookings newest first
    const meRes = await request(app)
      .get("/api/bookings/me")
      .set("Authorization", `Bearer ${user1Token}`);
    expect(meRes.status).toBe(200);
    const meBookings = (meRes.body as { bookings: Array<{ id: string; event: { code: string } }> })
      .bookings;
    expect(meBookings.map((b) => b.id)).toEqual([secondId, firstId]);
    expect(meBookings[0]?.event.code).toBe("OPERA-1");

    // Wrong owner -> 403
    const forbiddenRes = await request(app)
      .post(`/api/bookings/${firstId}/cancel`)
      .set("Authorization", `Bearer ${user2Token}`);
    expect(forbiddenRes.status).toBe(403);

    // Unknown id -> 404
    const notFoundRes = await request(app)
      .post("/api/bookings/non-existent/cancel")
      .set("Authorization", `Bearer ${user1Token}`);
    expect(notFoundRes.status).toBe(404);

    // Owner cancels -> 200 and seats restored from 5 to 7
    const cancelRes = await request(app)
      .post(`/api/bookings/${firstId}/cancel`)
      .set("Authorization", `Bearer ${user1Token}`);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body).toMatchObject({
      booking: {
        id: firstId,
        status: "CANCELLED",
      },
    });

    const eventAfterCancel = await request(app)
      .get(`/api/events/${event.id}`)
      .set("Authorization", `Bearer ${user1Token}`);
    expect(eventAfterCancel.body).toMatchObject({ event: { seatsAvailable: 7 } });

    // Double cancel -> 409
    const doubleCancelRes = await request(app)
      .post(`/api/bookings/${firstId}/cancel`)
      .set("Authorization", `Bearer ${user1Token}`);
    expect(doubleCancelRes.status).toBe(409);

    // After event start -> 409
    clock.setNow("2026-06-15T19:00:00.000Z");
    const afterStartRes = await request(app)
      .post(`/api/bookings/${secondId}/cancel`)
      .set("Authorization", `Bearer ${user1Token}`);
    expect(afterStartRes.status).toBe(409);
  });
});
