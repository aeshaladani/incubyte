import { randomUUID } from "node:crypto";
import type {
  AtomicBookInput,
  BookingRecord,
  BookingRepository,
} from "../../src/repositories/booking.repository.js";
import type { InMemoryEventRepository } from "./inMemoryEventRepository.js";

export class InMemoryBookingRepository implements BookingRepository {
  private readonly bookings = new Map<string, BookingRecord>();
  private readonly eventRepo: InMemoryEventRepository;

  constructor(eventRepo: InMemoryEventRepository) {
    this.eventRepo = eventRepo;
  }

  bookAtomic(input: AtomicBookInput): Promise<BookingRecord> {
    // Synchronous execution before returning Promise prevents interleaved races
    const reserved = this.eventRepo.reserveSeatsAtomic(input.eventId, input.tickets, input.now);

    const record: BookingRecord = {
      id: randomUUID(),
      userId: input.userId,
      eventId: input.eventId,
      tickets: input.tickets,
      totalPriceCents: reserved.priceCents * input.tickets,
      bookedAt: new Date(input.now.getTime()),
      status: "CONFIRMED",
      cancelledAt: null,
    };

    this.bookings.set(record.id, record);
    return Promise.resolve({ ...record });
  }
}
