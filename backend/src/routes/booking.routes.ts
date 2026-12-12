import { Router } from "express";
import { BookingController } from "../controllers/booking.controller.js";
import type { TokenService } from "../lib/security.js";
import { authenticate } from "../middleware/auth.js";
import type { BookingService } from "../services/booking.service.js";

export function createBookingRouter(
  bookingService: BookingService,
  tokenService: TokenService,
): Router {
  const router = Router();
  const controller = new BookingController(bookingService);

  router.use(authenticate(tokenService));

  router.get("/me", controller.myBookings);
  router.post("/:id/cancel", controller.cancel);

  return router;
}
