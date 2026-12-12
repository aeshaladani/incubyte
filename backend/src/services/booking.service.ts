import { ValidationError } from "../domain/errors.js";
import type { Clock } from "../lib/clock.js";
import type { BookingRecord, BookingRepository } from "../repositories/booking.repository.js";

export interface BookTicketsInput {
  userId: string;
  eventId: string;
  tickets: number;
}

export class BookingService {
  private readonly bookingRepo: BookingRepository;
  private readonly clock: Clock;

  constructor(bookingRepo: BookingRepository, clock: Clock) {
    this.bookingRepo = bookingRepo;
    this.clock = clock;
  }

  async bookTickets(input: BookTicketsInput): Promise<BookingRecord> {
    if (!Number.isInteger(input.tickets) || input.tickets < 1) {
      throw new ValidationError("tickets must be a whole number of at least 1", [
        { path: "tickets", message: "tickets must be a whole number >= 1" },
      ]);
    }

    return this.bookingRepo.bookAtomic({
      userId: input.userId,
      eventId: input.eventId,
      tickets: input.tickets,
      now: this.clock.now(),
    });
  }
}
