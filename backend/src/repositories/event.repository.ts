export type EventCategory = "CONCERT" | "CONFERENCE" | "SPORTS" | "THEATRE";

export interface EventRecord {
  id: string;
  code: string;
  name: string;
  venue: string;
  category: EventCategory;
  startsAt: Date;
  priceCents: number;
  seatsAvailable: number;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface PublicEvent {
  id: string;
  code: string;
  name: string;
  venue: string;
  category: EventCategory;
  startsAt: Date;
  priceCents: number;
  seatsAvailable: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateEventInput {
  code: string;
  name: string;
  venue: string;
  category: EventCategory;
  startsAt: Date;
  priceCents: number;
  seatsAvailable: number;
}

export interface UpdateEventInput {
  code?: string | undefined;
  name?: string | undefined;
  venue?: string | undefined;
  category?: EventCategory | undefined;
  startsAt?: Date | undefined;
  priceCents?: number | undefined;
}

export interface PaginationParams {
  page: number;
  limit: number;
}

export interface EventSearchFilters {
  q?: string | undefined;
  venue?: string | undefined;
  category?: EventCategory | undefined;
  dateFrom?: Date | undefined;
  dateTo?: Date | undefined;
  minPrice?: number | undefined;
  maxPrice?: number | undefined;
}

export interface PaginatedEventsResult {
  items: EventRecord[];
  total: number;
}

export interface EventRepository {
  create(input: CreateEventInput): Promise<EventRecord>;
  findById(id: string): Promise<EventRecord | null>;
  findByCode(code: string): Promise<EventRecord | null>;
  findUpcoming(now: Date, pagination: PaginationParams): Promise<PaginatedEventsResult>;
  searchUpcoming(
    now: Date,
    filters: EventSearchFilters,
    pagination: PaginationParams,
  ): Promise<PaginatedEventsResult>;
  update(id: string, input: UpdateEventInput): Promise<EventRecord | null>;
  addSeats(id: string, seats: number, updatedAt: Date): Promise<EventRecord | null>;
  softDelete(id: string, deletedAt: Date): Promise<boolean>;
}

export function toPublicEvent(event: EventRecord): PublicEvent {
  return {
    id: event.id,
    code: event.code,
    name: event.name,
    venue: event.venue,
    category: event.category,
    startsAt: event.startsAt,
    priceCents: event.priceCents,
    seatsAvailable: event.seatsAvailable,
    createdAt: event.createdAt,
    updatedAt: event.updatedAt,
  };
}
