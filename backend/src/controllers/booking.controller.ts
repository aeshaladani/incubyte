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
}
