import type { PrismaClient } from "@prisma/client";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../../src/app.js";
import { SystemClock } from "../../../src/lib/clock.js";
import { createPrismaClient } from "../../../src/lib/prisma.js";
import { BcryptPasswordHasher, JwtTokenService } from "../../../src/lib/security.js";
import { PrismaBookingRepository } from "../../../src/repositories/prismaBooking.repository.js";
import { PrismaEventRepository } from "../../../src/repositories/prismaEvent.repository.js";
import { PrismaUserRepository } from "../../../src/repositories/prismaUser.repository.js";
import { AuthService } from "../../../src/services/auth.service.js";
import { BookingService } from "../../../src/services/booking.service.js";
import { EventService } from "../../../src/services/event.service.js";

const testDbUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDbUrl)("PostgreSQL Booking Concurrency & Persistence Integration", () => {
  let prisma: PrismaClient;
  let app: ReturnType<typeof createApp>;
  let tokenService: JwtTokenService;

  beforeAll(async () => {
    if (!testDbUrl) {
      throw new Error("TEST_DATABASE_URL is required for DB integration tests");
    }
    prisma = createPrismaClient(testDbUrl);
    await prisma.$connect();

    const clock = new SystemClock();
    const userRepo = new PrismaUserRepository(prisma);
    const eventRepo = new PrismaEventRepository(prisma);
    const bookingRepo = new PrismaBookingRepository(prisma);
    const passwordHasher = new BcryptPasswordHasher(4);
    tokenService = new JwtTokenService("db-integration-test-jwt-secret-1234", "1h");

    const authService = new AuthService(userRepo, passwordHasher, tokenService);
    const eventService = new EventService(eventRepo, clock);
    const bookingService = new BookingService(bookingRepo, clock);

    app = createApp({ authService, eventService, bookingService, tokenService });
  }, 30_000);

  beforeEach(async () => {
    await prisma.$executeRawUnsafe('TRUNCATE TABLE "Booking", "Event", "User" CASCADE');
  }, 30_000);

  afterAll(async () => {
    await prisma.$disconnect();
  }, 30_000);

  it("sells exactly 5 tickets across 20 parallel booking requests and rejects the rest with 409", async () => {
    const admin = await prisma.user.create({
      data: {
        name: "Admin",
        email: "admin-conc@example.com",
        passwordHash: "hash",
        role: "ADMIN",
      },
    });
    const adminToken = tokenService.sign({ sub: admin.id, role: "ADMIN" });

    const users = await prisma.user.createManyAndReturn({
      data: Array.from({ length: 20 }, (_, idx) => ({
        name: `User ${String(idx)}`,
        email: `user-${String(idx)}@example.com`,
        passwordHash: "hash",
        role: "USER" as const,
      })),
    });
    const userTokens = users.map((u) => tokenService.sign({ sub: u.id, role: "USER" }));

    const createEventRes = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        code: "CONC-5",
        name: "Limited Seats Concert",
        venue: "Intimate Hall",
        category: "CONCERT",
        startsAt: new Date(Date.now() + 86_400_000).toISOString(),
        priceCents: 3000,
        seatsAvailable: 5,
      });
    expect(createEventRes.status).toBe(201);
    const eventId = (createEventRes.body as { event: { id: string } }).event.id;

    const responses = await Promise.all(
      userTokens.map((token) =>
        request(app)
          .post(`/api/events/${eventId}/book`)
          .set("Authorization", `Bearer ${token}`)
          .send({ tickets: 1 }),
      ),
    );

    const created = responses.filter((r) => r.status === 201);
    const conflicts = responses.filter((r) => r.status === 409);

    expect(created).toHaveLength(5);
    expect(conflicts).toHaveLength(15);

    const dbEvent = await prisma.event.findUniqueOrThrow({ where: { id: eventId } });
    expect(dbEvent.seatsAvailable).toBe(0);

    const dbBookingCount = await prisma.booking.count({
      where: { eventId, status: "CONFIRMED" },
    });
    expect(dbBookingCount).toBe(5);
  }, 60_000);

  it("maps PostgreSQL unique violation on duplicate event code to 409 and keeps bookings after soft delete", async () => {
    const admin = await prisma.user.create({
      data: {
        name: "Admin",
        email: "admin-dup@example.com",
        passwordHash: "hash",
        role: "ADMIN",
      },
    });
    const user = await prisma.user.create({
      data: {
        name: "Buyer",
        email: "buyer@example.com",
        passwordHash: "hash",
        role: "USER",
      },
    });
    const adminToken = tokenService.sign({ sub: admin.id, role: "ADMIN" });
    const userToken = tokenService.sign({ sub: user.id, role: "USER" });

    const createRes = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        code: "UNIQUE-DB",
        name: "DB Event",
        venue: "Main",
        category: "SPORTS",
        startsAt: new Date(Date.now() + 86_400_000).toISOString(),
        priceCents: 2000,
        seatsAvailable: 10,
      });
    expect(createRes.status).toBe(201);
    const eventId = (createRes.body as { event: { id: string } }).event.id;

    const dupRes = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        code: "unique-db",
        name: "Duplicate",
        venue: "Other",
        category: "SPORTS",
        startsAt: new Date(Date.now() + 86_400_000).toISOString(),
        priceCents: 2000,
        seatsAvailable: 10,
      });
    expect(dupRes.status).toBe(409);

    const bookRes = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set("Authorization", `Bearer ${userToken}`)
      .send({ tickets: 2 });
    expect(bookRes.status).toBe(201);

    const delRes = await request(app)
      .delete(`/api/events/${eventId}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(delRes.status).toBe(204);

    const bookingCount = await prisma.booking.count({ where: { eventId } });
    expect(bookingCount).toBe(1);
  }, 30_000);

  it("cancels booking atomically under concurrent cancel requests and restores seats once", async () => {
    const admin = await prisma.user.create({
      data: {
        name: "Admin",
        email: "admin-cancel@example.com",
        passwordHash: "hash",
        role: "ADMIN",
      },
    });
    const user = await prisma.user.create({
      data: {
        name: "Canceller",
        email: "canceller@example.com",
        passwordHash: "hash",
        role: "USER",
      },
    });
    const adminToken = tokenService.sign({ sub: admin.id, role: "ADMIN" });
    const userToken = tokenService.sign({ sub: user.id, role: "USER" });

    const createRes = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        code: "CANCEL-DB",
        name: "Cancelable Concert",
        venue: "Main",
        category: "CONCERT",
        startsAt: new Date(Date.now() + 86_400_000).toISOString(),
        priceCents: 2500,
        seatsAvailable: 10,
      });
    const eventId = (createRes.body as { event: { id: string } }).event.id;

    const bookRes = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set("Authorization", `Bearer ${userToken}`)
      .send({ tickets: 4 });
    const bookingId = (bookRes.body as { booking: { id: string } }).booking.id;

    const [cancelA, cancelB] = await Promise.all([
      request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set("Authorization", `Bearer ${userToken}`),
      request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set("Authorization", `Bearer ${userToken}`),
    ]);

    const statuses = [cancelA.status, cancelB.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);

    const dbEvent = await prisma.event.findUniqueOrThrow({ where: { id: eventId } });
    expect(dbEvent.seatsAvailable).toBe(10);
  }, 30_000);
});
