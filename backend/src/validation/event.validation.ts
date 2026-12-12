import { z } from "zod";
import type { EventCategory } from "../repositories/event.repository.js";

const categorySchema = z.preprocess(
  (value) => (typeof value === "string" ? value.trim().toUpperCase() : value),
  z.enum([
    "CONCERT",
    "CONFERENCE",
    "SPORTS",
    "THEATRE",
  ] as const satisfies readonly EventCategory[]),
);

const futureOrIsoDateSchema = z
  .string()
  .trim()
  .refine((val) => !Number.isNaN(Date.parse(val)), "startsAt must be a valid ISO-8601 date-time")
  .transform((val) => new Date(val));

export const createEventSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, "Event code must be at least 2 characters")
    .max(50, "Event code must be at most 50 characters")
    .transform((val) => val.toUpperCase()),
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(200),
  venue: z.string().trim().min(2, "Venue must be at least 2 characters").max(200),
  category: categorySchema,
  startsAt: futureOrIsoDateSchema,
  priceCents: z.number().int("priceCents must be a whole number").min(0),
  seatsAvailable: z.number().int("seatsAvailable must be a whole number").min(0),
});

// Explicitly excludes seatsAvailable so PUT can never alter seat inventory.
export const updateEventSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(2, "Event code must be at least 2 characters")
      .max(50, "Event code must be at most 50 characters")
      .transform((val) => val.toUpperCase())
      .optional(),
    name: z.string().trim().min(2, "Name must be at least 2 characters").max(200).optional(),
    venue: z.string().trim().min(2, "Venue must be at least 2 characters").max(200).optional(),
    category: categorySchema.optional(),
    startsAt: futureOrIsoDateSchema.optional(),
    priceCents: z.number().int("priceCents must be a whole number").min(0).optional(),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    error: "At least one updatable field must be provided",
  });

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
});
