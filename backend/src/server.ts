import { loadConfig } from "./config/env.js";
import { createApp } from "./app.js";
import { SystemClock } from "./lib/clock.js";
import { createPrismaClient } from "./lib/prisma.js";
import { BcryptPasswordHasher, JwtTokenService } from "./lib/security.js";
import { PrismaBookingRepository } from "./repositories/prismaBooking.repository.js";
import { PrismaEventRepository } from "./repositories/prismaEvent.repository.js";
import { PrismaUserRepository } from "./repositories/prismaUser.repository.js";
import { AuthService } from "./services/auth.service.js";
import { BookingService } from "./services/booking.service.js";
import { EventService } from "./services/event.service.js";

try {
  process.loadEnvFile();
} catch {
  // .env file is optional when environment variables are provided by the host.
}

const config = loadConfig();
const prisma = createPrismaClient();
const clock = new SystemClock();

const userRepo = new PrismaUserRepository(prisma);
const eventRepo = new PrismaEventRepository(prisma);
const bookingRepo = new PrismaBookingRepository(prisma);
const passwordHasher = new BcryptPasswordHasher();
const tokenService = new JwtTokenService(config.jwtSecret, config.jwtExpiresIn);

const authService = new AuthService(userRepo, passwordHasher, tokenService);
const eventService = new EventService(eventRepo, clock);
const bookingService = new BookingService(bookingRepo, clock);

const app = createApp({
  authService,
  eventService,
  bookingService,
  tokenService,
  corsOrigins: config.corsOrigins,
});

app.listen(config.port, () => {
  console.log(`Server listening on port ${String(config.port)} (${config.nodeEnv})`);
});
