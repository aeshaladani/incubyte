import { DuplicateCodeError, NotFoundError, ValidationError } from "../domain/errors.js";
import type { Clock } from "../lib/clock.js";
import {
  toPublicEvent,
  type CreateEventInput,
  type EventRepository,
  type PaginationParams,
  type PublicEvent,
  type UpdateEventInput,
} from "../repositories/event.repository.js";

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedEventsResponse {
  events: PublicEvent[];
  pagination: PaginationMeta;
}

export class EventService {
  private readonly eventRepo: EventRepository;
  private readonly clock: Clock;

  constructor(eventRepo: EventRepository, clock: Clock) {
    this.eventRepo = eventRepo;
    this.clock = clock;
  }

  async createEvent(input: CreateEventInput): Promise<PublicEvent> {
    const normalizedCode = input.code.trim().toUpperCase();
    const now = this.clock.now();

    if (input.startsAt.getTime() <= now.getTime()) {
      throw new ValidationError("Event start time must be in the future", [
        { path: "startsAt", message: "startsAt must be in the future" },
      ]);
    }

    const existing = await this.eventRepo.findByCode(normalizedCode);
    if (existing) {
      throw new DuplicateCodeError(normalizedCode);
    }

    const created = await this.eventRepo.create({
      ...input,
      code: normalizedCode,
      name: input.name.trim(),
      venue: input.venue.trim(),
    });

    return toPublicEvent(created);
  }

  async listUpcomingEvents(pagination: PaginationParams): Promise<PaginatedEventsResponse> {
    const { items, total } = await this.eventRepo.findUpcoming(this.clock.now(), pagination);
    const totalPages = total === 0 ? 0 : Math.ceil(total / pagination.limit);

    return {
      events: items.map(toPublicEvent),
      pagination: {
        page: pagination.page,
        limit: pagination.limit,
        total,
        totalPages,
      },
    };
  }

  async getEventById(id: string): Promise<PublicEvent> {
    const event = await this.eventRepo.findById(id);
    if (!event) {
      throw new NotFoundError("Event not found");
    }
    return toPublicEvent(event);
  }

  async updateEvent(id: string, input: UpdateEventInput): Promise<PublicEvent> {
    const existing = await this.eventRepo.findById(id);
    if (!existing) {
      throw new NotFoundError("Event not found");
    }

    if (input.startsAt !== undefined && input.startsAt.getTime() <= this.clock.now().getTime()) {
      throw new ValidationError("Event start time must be in the future", [
        { path: "startsAt", message: "startsAt must be in the future" },
      ]);
    }

    let normalizedCode: string | undefined;
    if (input.code !== undefined) {
      normalizedCode = input.code.trim().toUpperCase();
      const collision = await this.eventRepo.findByCode(normalizedCode);
      if (collision && collision.id !== id) {
        throw new DuplicateCodeError(normalizedCode);
      }
    }

    const updated = await this.eventRepo.update(id, {
      ...input,
      code: normalizedCode,
      name: input.name?.trim(),
      venue: input.venue?.trim(),
    });

    if (!updated) {
      throw new NotFoundError("Event not found");
    }

    return toPublicEvent(updated);
  }

  async softDeleteEvent(id: string): Promise<void> {
    const deleted = await this.eventRepo.softDelete(id, this.clock.now());
    if (!deleted) {
      throw new NotFoundError("Event not found");
    }
  }
}
