import type { EventCategory } from "./event.repository.js";

export type BookingStatus = "CONFIRMED" | "CANCELLED";

export interface BookingRecord {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  totalPriceCents: number;
  bookedAt: Date;
  status: BookingStatus;
  cancelledAt: Date | null;
}

export interface BookingEventSummary {
  id: string;
  code: string;
  name: string;
  venue: string;
  category: EventCategory;
  startsAt: Date;
  priceCents: number;
  deletedAt: Date | null;
}

export interface BookingWithEvent extends BookingRecord {
  event: BookingEventSummary;
}

export interface AtomicBookInput {
  userId: string;
  eventId: string;
  tickets: number;
  now: Date;
}

export interface CancelBookingInput {
  userId: string;
  bookingId: string;
  now: Date;
}

export interface BookingRepository {
  bookAtomic(input: AtomicBookInput): Promise<BookingRecord>;
  findByUserIdWithEvent(userId: string): Promise<BookingWithEvent[]>;
  cancelAtomic(input: CancelBookingInput): Promise<BookingRecord>;
}
