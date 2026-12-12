export type UserRole = "USER" | "ADMIN";
export type EventCategory = "CONCERT" | "CONFERENCE" | "SPORTS" | "THEATRE";
export type BookingStatus = "CONFIRMED" | "CANCELLED";

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: string;
}

export interface AuthResponse {
  user: User;
  token: string;
}

export interface EventItem {
  id: string;
  code: string;
  name: string;
  venue: string;
  category: EventCategory;
  startsAt: string;
  priceCents: number;
  seatsAvailable: number;
  createdAt: string;
  updatedAt: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedEventsResponse {
  events: EventItem[];
  pagination: PaginationMeta;
}

export interface EventSearchFilters {
  q?: string | undefined;
  venue?: string | undefined;
  category?: EventCategory | "" | undefined;
  dateFrom?: string | undefined;
  dateTo?: string | undefined;
  minPrice?: number | undefined;
  maxPrice?: number | undefined;
  page?: number | undefined;
  limit?: number | undefined;
}

export interface CreateEventPayload {
  code: string;
  name: string;
  venue: string;
  category: EventCategory;
  startsAt: string;
  priceCents: number;
  seatsAvailable: number;
}

export interface UpdateEventPayload {
  code?: string;
  name?: string;
  venue?: string;
  category?: EventCategory;
  startsAt?: string;
  priceCents?: number;
}

export interface Booking {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  totalPriceCents: number;
  bookedAt: string;
  status: BookingStatus;
  cancelledAt: string | null;
}

export interface BookingEventSummary {
  id: string;
  code: string;
  name: string;
  venue: string;
  category: EventCategory;
  startsAt: string;
  priceCents: number;
  deletedAt: string | null;
}

export interface BookingWithEvent extends Booking {
  event: BookingEventSummary;
}

export interface ApiErrorDetail {
  path?: string;
  message: string;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: ApiErrorDetail[];
  };
}
