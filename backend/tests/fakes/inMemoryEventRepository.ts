import { randomUUID } from "node:crypto";
import {
  DuplicateCodeError,
  EventStartedError,
  NotFoundError,
  SoldOutError,
} from "../../src/domain/errors.js";
import type {
  CreateEventInput,
  EventRecord,
  EventRepository,
  EventSearchFilters,
  PaginatedEventsResult,
  PaginationParams,
  UpdateEventInput,
} from "../../src/repositories/event.repository.js";

export class InMemoryEventRepository implements EventRepository {
  protected readonly events = new Map<string, EventRecord>();

  create(input: CreateEventInput): Promise<EventRecord> {
    const normalizedCode = input.code.trim().toUpperCase();
    for (const existing of this.events.values()) {
      if (existing.code === normalizedCode) {
        return Promise.reject(new DuplicateCodeError(normalizedCode));
      }
    }

    const now = new Date("2026-06-01T12:00:00.000Z");
    const record: EventRecord = {
      id: randomUUID(),
      code: normalizedCode,
      name: input.name,
      venue: input.venue,
      category: input.category,
      startsAt: new Date(input.startsAt.getTime()),
      priceCents: input.priceCents,
      seatsAvailable: input.seatsAvailable,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    this.events.set(record.id, record);
    return Promise.resolve({ ...record });
  }

  findById(id: string): Promise<EventRecord | null> {
    const found = this.events.get(id);
    if (!found) {
      return Promise.resolve(null);
    }
    if (found.deletedAt !== null) {
      return Promise.resolve(null);
    }
    return Promise.resolve({ ...found });
  }

  findAnyById(id: string): EventRecord | null {
    const found = this.events.get(id);
    return found ? { ...found } : null;
  }

  restoreSeats(eventId: string, seats: number, updatedAt: Date): void {
    const existing = this.events.get(eventId);
    if (!existing) {
      return;
    }
    this.events.set(eventId, {
      ...existing,
      seatsAvailable: existing.seatsAvailable + seats,
      updatedAt: new Date(updatedAt.getTime()),
    });
  }

  findByCode(code: string): Promise<EventRecord | null> {
    const normalized = code.trim().toUpperCase();
    for (const event of this.events.values()) {
      if (event.code === normalized) {
        return Promise.resolve({ ...event });
      }
    }
    return Promise.resolve(null);
  }

  findUpcoming(now: Date, pagination: PaginationParams): Promise<PaginatedEventsResult> {
    return this.searchUpcoming(now, {}, pagination);
  }

  searchUpcoming(
    now: Date,
    filters: EventSearchFilters,
    pagination: PaginationParams,
  ): Promise<PaginatedEventsResult> {
    const qLower = filters.q?.trim().toLowerCase();
    const venueLower = filters.venue?.trim().toLowerCase();

    const matched = [...this.events.values()]
      .filter((event) => {
        if (event.deletedAt !== null) {
          return false;
        }
        if (event.startsAt.getTime() <= now.getTime()) {
          return false;
        }
        if (qLower && !event.name.toLowerCase().includes(qLower)) {
          return false;
        }
        if (venueLower && !event.venue.toLowerCase().includes(venueLower)) {
          return false;
        }
        if (filters.category && event.category !== filters.category) {
          return false;
        }
        if (filters.dateFrom && event.startsAt.getTime() < filters.dateFrom.getTime()) {
          return false;
        }
        if (filters.dateTo && event.startsAt.getTime() > filters.dateTo.getTime()) {
          return false;
        }
        if (filters.minPrice !== undefined && event.priceCents < filters.minPrice) {
          return false;
        }
        if (filters.maxPrice !== undefined && event.priceCents > filters.maxPrice) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());

    const total = matched.length;
    const offset = (pagination.page - 1) * pagination.limit;
    const items = matched.slice(offset, offset + pagination.limit).map((e) => ({ ...e }));

    return Promise.resolve({ items, total });
  }

  update(id: string, input: UpdateEventInput): Promise<EventRecord | null> {
    const existing = this.events.get(id);
    if (!existing) {
      return Promise.resolve(null);
    }
    if (existing.deletedAt !== null) {
      return Promise.resolve(null);
    }

    if (input.code !== undefined) {
      const normalizedCode = input.code.trim().toUpperCase();
      for (const other of this.events.values()) {
        if (other.id !== id && other.code === normalizedCode) {
          return Promise.reject(new DuplicateCodeError(normalizedCode));
        }
      }
    }

    const updated: EventRecord = {
      ...existing,
      code: input.code !== undefined ? input.code.trim().toUpperCase() : existing.code,
      name: input.name ?? existing.name,
      venue: input.venue ?? existing.venue,
      category: input.category ?? existing.category,
      startsAt: input.startsAt ? new Date(input.startsAt.getTime()) : existing.startsAt,
      priceCents: input.priceCents ?? existing.priceCents,
      updatedAt: new Date(existing.updatedAt.getTime() + 1000),
    };

    this.events.set(id, updated);
    return Promise.resolve({ ...updated });
  }

  addSeats(id: string, seats: number, updatedAt: Date): Promise<EventRecord | null> {
    const existing = this.events.get(id);
    if (!existing) {
      return Promise.resolve(null);
    }
    if (existing.deletedAt !== null) {
      return Promise.resolve(null);
    }

    const updated: EventRecord = {
      ...existing,
      seatsAvailable: existing.seatsAvailable + seats,
      updatedAt: new Date(updatedAt.getTime()),
    };
    this.events.set(id, updated);
    return Promise.resolve({ ...updated });
  }

  reserveSeatsAtomic(eventId: string, tickets: number, now: Date): { priceCents: number } {
    const existing = this.events.get(eventId);
    if (!existing) {
      throw new NotFoundError("Event not found");
    }
    if (existing.deletedAt !== null) {
      throw new NotFoundError("Event not found");
    }
    if (existing.startsAt.getTime() <= now.getTime()) {
      throw new EventStartedError();
    }
    if (existing.seatsAvailable < tickets) {
      throw new SoldOutError();
    }

    this.events.set(eventId, {
      ...existing,
      seatsAvailable: existing.seatsAvailable - tickets,
      updatedAt: new Date(now.getTime()),
    });
    return { priceCents: existing.priceCents };
  }

  softDelete(id: string, deletedAt: Date): Promise<boolean> {
    const existing = this.events.get(id);
    if (!existing) {
      return Promise.resolve(false);
    }
    if (existing.deletedAt !== null) {
      return Promise.resolve(false);
    }

    this.events.set(id, {
      ...existing,
      deletedAt: new Date(deletedAt.getTime()),
      updatedAt: new Date(deletedAt.getTime()),
    });
    return Promise.resolve(true);
  }
}
