import type { Request, Response } from "express";
import { NotFoundError } from "../domain/errors.js";
import type { EventService } from "../services/event.service.js";
import { addSeatsSchema } from "../validation/booking.validation.js";
import {
  createEventSchema,
  paginationQuerySchema,
  searchEventsQuerySchema,
  updateEventSchema,
} from "../validation/event.validation.js";

function requireEventId(req: Request): string {
  const id = req.params.id;
  if (typeof id !== "string" || id.trim().length === 0) {
    throw new NotFoundError("Event not found");
  }
  return id;
}

export class EventController {
  private readonly eventService: EventService;

  constructor(eventService: EventService) {
    this.eventService = eventService;
  }

  create = async (req: Request, res: Response): Promise<void> => {
    const input = createEventSchema.parse(req.body);
    const event = await this.eventService.createEvent(input);
    res.status(201).json({ event });
  };

  listUpcoming = async (req: Request, res: Response): Promise<void> => {
    const pagination = paginationQuerySchema.parse(req.query);
    const result = await this.eventService.listUpcomingEvents(pagination);
    res.status(200).json(result);
  };

  search = async (req: Request, res: Response): Promise<void> => {
    const { page, limit, ...filters } = searchEventsQuerySchema.parse(req.query);
    const result = await this.eventService.searchEvents(filters, { page, limit });
    res.status(200).json(result);
  };

  getById = async (req: Request, res: Response): Promise<void> => {
    const event = await this.eventService.getEventById(requireEventId(req));
    res.status(200).json({ event });
  };

  update = async (req: Request, res: Response): Promise<void> => {
    const input = updateEventSchema.parse(req.body);
    const event = await this.eventService.updateEvent(requireEventId(req), input);
    res.status(200).json({ event });
  };

  addSeats = async (req: Request, res: Response): Promise<void> => {
    const { seats } = addSeatsSchema.parse(req.body);
    const event = await this.eventService.addSeats(requireEventId(req), seats);
    res.status(200).json({ event });
  };

  softDelete = async (req: Request, res: Response): Promise<void> => {
    await this.eventService.softDeleteEvent(requireEventId(req));
    res.status(204).send();
  };
}
