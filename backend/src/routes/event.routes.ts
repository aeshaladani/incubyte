import { Router } from "express";
import { BookingController } from "../controllers/booking.controller.js";
import { EventController } from "../controllers/event.controller.js";
import type { TokenService } from "../lib/security.js";
import { authenticate, requireRole } from "../middleware/auth.js";
import type { BookingService } from "../services/booking.service.js";
import type { EventService } from "../services/event.service.js";

export function createEventRouter(
  eventService: EventService,
  tokenService: TokenService,
  bookingService?: BookingService,
): Router {
  const router = Router();
  const controller = new EventController(eventService);
  const authGuard = authenticate(tokenService);
  const adminGuard = requireRole("ADMIN");

  router.use(authGuard);

  router.post("/", adminGuard, controller.create);
  router.get("/", controller.listUpcoming);
  // Register /search before /:id so "search" is never interpreted as an event id.
  router.get("/search", controller.search);
  router.get("/:id", controller.getById);
  router.put("/:id", adminGuard, controller.update);
  router.post("/:id/add-seats", adminGuard, controller.addSeats);
  router.delete("/:id", adminGuard, controller.softDelete);

  if (bookingService) {
    const bookingController = new BookingController(bookingService);
    router.post("/:id/book", bookingController.book);
  }

  return router;
}
