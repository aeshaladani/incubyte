import type { Request, Response } from "express";
import { UnauthorizedError } from "../domain/errors.js";
import type { BookingService } from "../services/booking.service.js";
import { bookTicketsSchema } from "../validation/booking.validation.js";
import { requireParamId } from "./params.js";

export class BookingController {
  private readonly bookingService: BookingService;

  constructor(bookingService: BookingService) {
    this.bookingService = bookingService;
  }

  book = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError("Authentication required");
    }

    const eventId = requireParamId(req, "Event");
    const { tickets } = bookTicketsSchema.parse(req.body);
    const booking = await this.bookingService.bookTickets({
      userId: req.user.id,
      eventId,
      tickets,
    });

    res.status(201).json({ booking });
  };

  myBookings = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError("Authentication required");
    }

    const bookings = await this.bookingService.getMyBookings(req.user.id);
    res.status(200).json({ bookings });
  };

  cancel = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError("Authentication required");
    }

    const bookingId = requireParamId(req, "Booking");
    const booking = await this.bookingService.cancelBooking(req.user.id, bookingId);
    res.status(200).json({ booking });
  };
}
