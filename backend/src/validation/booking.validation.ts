import { z } from "zod";

export const bookTicketsSchema = z.object({
  tickets: z
    .number({ error: "tickets must be a whole number of at least 1" })
    .int("tickets must be a whole number")
    .min(1, "tickets must be at least 1"),
});

export const addSeatsSchema = z.object({
  seats: z
    .number({ error: "seats must be a whole number of at least 1" })
    .int("seats must be a whole number")
    .min(1, "seats must be at least 1"),
});
