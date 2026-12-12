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

export interface AtomicBookInput {
  userId: string;
  eventId: string;
  tickets: number;
  now: Date;
}

export interface BookingRepository {
  bookAtomic(input: AtomicBookInput): Promise<BookingRecord>;
}
