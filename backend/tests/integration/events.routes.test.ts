import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { JwtTokenService } from "../../src/lib/security.js";
import { EventService } from "../../src/services/event.service.js";
import { InMemoryEventRepository } from "../fakes/inMemoryEventRepository.js";
import { FakeClock } from "../helpers/fakeClock.js";

function setupEventsApp() {
  const eventRepo = new InMemoryEventRepository();
  const clock = new FakeClock("2026-06-01T12:00:00.000Z");
  const tokenService = new JwtTokenService("events-test-jwt-secret-123456", "1h");
  const eventService = new EventService(eventRepo, clock);
  const app = createApp({ eventService, tokenService });

  const userToken = tokenService.sign({ sub: "user-1", role: "USER" });
  const adminToken = tokenService.sign({ sub: "admin-1", role: "ADMIN" });

  return { app, userToken, adminToken, clock };
}

describe("Events API (/api/events)", () => {
  it("requires authentication on all event endpoints", async () => {
    const { app } = setupEventsApp();

    expect((await request(app).get("/api/events")).status).toBe(401);
    expect((await request(app).get("/api/events/some-id")).status).toBe(401);
    expect((await request(app).post("/api/events").send({})).status).toBe(401);
    expect((await request(app).put("/api/events/some-id").send({})).status).toBe(401);
    expect((await request(app).delete("/api/events/some-id")).status).toBe(401);
  });

  it("forbids non-ADMIN users from creating, updating, or deleting events", async () => {
    const { app, userToken } = setupEventsApp();

    const createRes = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${userToken}`)
      .send({
        code: "EV-1",
        name: "Concert",
        venue: "Hall",
        category: "CONCERT",
        startsAt: "2026-06-15T19:00:00.000Z",
        priceCents: 2500,
        seatsAvailable: 50,
      });
    expect(createRes.status).toBe(403);

    const updateRes = await request(app)
      .put("/api/events/123")
      .set("Authorization", `Bearer ${userToken}`)
      .send({ name: "Updated" });
    expect(updateRes.status).toBe(403);

    const deleteRes = await request(app)
      .delete("/api/events/123")
      .set("Authorization", `Bearer ${userToken}`);
    expect(deleteRes.status).toBe(403);
  });

  it("creates, lists upcoming, fetches by id, updates without changing seats, and soft-deletes events", async () => {
    const { app, userToken, adminToken } = setupEventsApp();

    const createRes = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        code: "  jazz-night ",
        name: "Jazz Night",
        venue: "Blue Note",
        category: "concert",
        startsAt: "2026-06-20T20:00:00.000Z",
        priceCents: 5000,
        seatsAvailable: 80,
      });

    expect(createRes.status).toBe(201);
    const created = (createRes.body as { event: { id: string; code: string; category: string } })
      .event;
    expect(created.code).toBe("JAZZ-NIGHT");
    expect(created.category).toBe("CONCERT");

    // Duplicate code -> 409
    const dupRes = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        code: "JAZZ-NIGHT",
        name: "Duplicate",
        venue: "Somewhere",
        category: "CONCERT",
        startsAt: "2026-06-25T20:00:00.000Z",
        priceCents: 3000,
        seatsAvailable: 20,
      });
    expect(dupRes.status).toBe(409);

    // List upcoming as USER
    const listRes = await request(app)
      .get("/api/events?page=1&limit=10")
      .set("Authorization", `Bearer ${userToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body).toMatchObject({
      pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
    });

    // Get by id
    const getRes = await request(app)
      .get(`/api/events/${created.id}`)
      .set("Authorization", `Bearer ${userToken}`);
    expect(getRes.status).toBe(200);

    // Update: seatsAvailable in payload must NOT change seatsAvailable
    const putRes = await request(app)
      .put(`/api/events/${created.id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Jazz Night Deluxe",
        priceCents: 6500,
        seatsAvailable: 999,
      });
    expect(putRes.status).toBe(200);
    expect(putRes.body).toMatchObject({
      event: {
        id: created.id,
        name: "Jazz Night Deluxe",
        priceCents: 6500,
        seatsAvailable: 80,
      },
    });

    // Soft delete -> 204, then 404 on get
    const delRes = await request(app)
      .delete(`/api/events/${created.id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(delRes.status).toBe(204);

    const afterDelGet = await request(app)
      .get(`/api/events/${created.id}`)
      .set("Authorization", `Bearer ${userToken}`);
    expect(afterDelGet.status).toBe(404);
  });

  it("rejects creating an event with past startsAt or invalid fields with 400", async () => {
    const { app, adminToken } = setupEventsApp();

    const res = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        code: "PAST",
        name: "Past Event",
        venue: "Arena",
        category: "SPORTS",
        startsAt: "2026-05-01T10:00:00.000Z",
        priceCents: 1000,
        seatsAvailable: 10,
      });

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ error: { code: "VALIDATION_ERROR" } });
  });
});
