import type { Request, Response } from "express";
import { NotFoundError, UnauthorizedError } from "../domain/errors.js";
import type { BookingService } from "../services/booking.service.js";
import { bookTicketsSchema } from "../validation/booking.validation.js";

export class BookingController {
  private readonly bookingService: BookingService;

  constructor(bookingService: BookingService) {
    this.bookingService = bookingService;
  }

  book = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError("Authentication required");
    }

    const eventId = req.params.id;
    if (typeof eventId !== "string" || eventId.trim().length === 0) {
      throw new NotFoundError("Event not found");
    }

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

    const bookingId = req.params.id;
    if (typeof bookingId !== "string" || bookingId.trim().length === 0) {
      throw new NotFoundError("Booking not found");
    }

    const booking = await this.bookingService.cancelBooking(req.user.id, bookingId);
    res.status(200).json({ booking });
  };
}
