import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import type { BookingWithEvent, EventItem } from "../src/types/api";
import { server } from "./setup";
import { renderApp } from "./testUtils";

const USER_ACCOUNT = {
  id: "u1",
  name: "Alice",
  email: "alice@example.com",
  role: "USER" as const,
  createdAt: "2026-06-01T10:00:00.000Z",
};

const ADMIN_ACCOUNT = {
  id: "a1",
  name: "Admin",
  email: "admin@example.com",
  role: "ADMIN" as const,
  createdAt: "2026-06-01T10:00:00.000Z",
};

describe("My Bookings Cancel Flow & Admin Console", () => {
  it("shows Cancel button only for CONFIRMED upcoming bookings and cancels after confirmation", async () => {
    const user = userEvent.setup();
    let status: "CONFIRMED" | "CANCELLED" = "CONFIRMED";

    const makeBookings = (): BookingWithEvent[] => [
      {
        id: "b-future",
        userId: "u1",
        eventId: "e-future",
        tickets: 2,
        totalPriceCents: 9000,
        bookedAt: "2026-06-01T12:00:00.000Z",
        status,
        cancelledAt: status === "CANCELLED" ? "2026-06-02T10:00:00.000Z" : null,
        event: {
          id: "e-future",
          code: "FUT-1",
          name: "Future Theatre Night",
          venue: "Royal Theatre",
          category: "THEATRE",
          startsAt: "2099-07-01T19:00:00.000Z",
          priceCents: 4500,
          deletedAt: null,
        },
      },
      {
        id: "b-past",
        userId: "u1",
        eventId: "e-past",
        tickets: 1,
        totalPriceCents: 3000,
        bookedAt: "2020-01-01T08:00:00.000Z",
        status: "CONFIRMED",
        cancelledAt: null,
        event: {
          id: "e-past",
          code: "OLD-1",
          name: "Already Started Match",
          venue: "Old Stadium",
          category: "SPORTS",
          startsAt: "2020-01-02T18:00:00.000Z",
          priceCents: 3000,
          deletedAt: null,
        },
      },
    ];

    server.use(
      http.get("/api/bookings/me", () => HttpResponse.json({ bookings: makeBookings() })),
      http.post("/api/bookings/b-future/cancel", () => {
        status = "CANCELLED";
        return HttpResponse.json({ booking: makeBookings()[0] });
      }),
    );

    renderApp({ initialEntries: ["/bookings"], authUser: USER_ACCOUNT, token: "jwt-u1" });

    const futureCard = (await screen.findByText("Future Theatre Night")).closest("article");
    const pastCard = screen.getByText("Already Started Match").closest("article");
    if (!futureCard || !pastCard) {
      throw new Error("Expected both booking cards to render");
    }

    expect(within(futureCard).getByRole("button", { name: /cancel booking/i })).toBeInTheDocument();
    expect(
      within(pastCard).queryByRole("button", { name: /cancel booking/i }),
    ).not.toBeInTheDocument();

    await user.click(within(futureCard).getByRole("button", { name: /cancel booking/i }));
    const confirmDialog = screen.getByRole("dialog");
    await user.click(within(confirmDialog).getByRole("button", { name: /confirm cancel/i }));

    await waitFor(() => {
      expect(
        within(futureCard).queryByRole("button", { name: /cancel booking/i }),
      ).not.toBeInTheDocument();
    });
    expect(within(futureCard).getByText("CANCELLED")).toBeInTheDocument();
  });

  it("supports admin event edit (without changing seats), add-seats, and delete confirmation", async () => {
    const user = userEvent.setup();
    let eventRecord: EventItem = {
      id: "ev-adm",
      code: "ADM-1",
      name: "Admin Symphony",
      venue: "Symphony Hall",
      category: "CONCERT",
      startsAt: "2099-08-15T19:00:00.000Z",
      priceCents: 5000,
      seatsAvailable: 20,
      createdAt: "2026-06-01T10:00:00.000Z",
      updatedAt: "2026-06-01T10:00:00.000Z",
    };
    let deleted = false;
    let putPayload: Record<string, unknown> | null = null;

    server.use(
      http.get("/api/events", () =>
        HttpResponse.json({
          events: deleted ? [] : [eventRecord],
          pagination: { page: 1, limit: 12, total: deleted ? 0 : 1, totalPages: deleted ? 0 : 1 },
        }),
      ),
      http.put("/api/events/ev-adm", async ({ request }) => {
        putPayload = (await request.json()) as Record<string, unknown>;
        eventRecord = {
          ...eventRecord,
          name: typeof putPayload.name === "string" ? putPayload.name : eventRecord.name,
          priceCents:
            typeof putPayload.priceCents === "number"
              ? putPayload.priceCents
              : eventRecord.priceCents,
        };
        return HttpResponse.json({ event: eventRecord });
      }),
      http.post("/api/events/ev-adm/add-seats", async ({ request }) => {
        const body = (await request.json()) as { seats: number };
        eventRecord = { ...eventRecord, seatsAvailable: eventRecord.seatsAvailable + body.seats };
        return HttpResponse.json({ event: eventRecord });
      }),
      http.delete("/api/events/ev-adm", () => {
        deleted = true;
        return new HttpResponse(null, { status: 204 });
      }),
    );

    renderApp({ initialEntries: ["/admin"], authUser: ADMIN_ACCOUNT, token: "jwt-admin" });

    expect(await screen.findByText("Admin Symphony")).toBeInTheDocument();

    // Edit without sending seatsAvailable
    await user.click(screen.getByRole("button", { name: /^edit$/i }));
    const editDialog = screen.getByRole("dialog");
    const nameInput = within(editDialog).getByLabelText(/event name/i);
    await user.clear(nameInput);
    await user.type(nameInput, "Admin Symphony Gala");
    await user.click(within(editDialog).getByRole("button", { name: /save changes/i }));

    expect(await screen.findByText("Admin Symphony Gala")).toBeInTheDocument();
    expect(putPayload).not.toBeNull();
    expect(putPayload).not.toHaveProperty("seatsAvailable");

    // Add 10 seats -> 30 total
    await user.click(screen.getByRole("button", { name: /add seats/i }));
    const seatsDialog = screen.getByRole("dialog");
    const seatsInput = within(seatsDialog).getByLabelText(/seats to add/i);
    await user.clear(seatsInput);
    await user.type(seatsInput, "10");
    await user.click(within(seatsDialog).getByRole("button", { name: /^add seats$/i }));

    expect(await screen.findByText("30")).toBeInTheDocument();

    // Delete with confirmation
    await user.click(screen.getByRole("button", { name: /^delete$/i }));
    const deleteDialog = screen.getByRole("dialog");
    await user.click(within(deleteDialog).getByRole("button", { name: /delete event/i }));

    expect(await screen.findByText(/no upcoming events/i)).toBeInTheDocument();
  });

  it("supports admin creating a new event", async () => {
    const user = userEvent.setup();
    const events: EventItem[] = [];

    server.use(
      http.get("/api/events", () =>
        HttpResponse.json({
          events,
          pagination: {
            page: 1,
            limit: 12,
            total: events.length,
            totalPages: events.length ? 1 : 0,
          },
        }),
      ),
      http.post("/api/events", async ({ request }) => {
        const body = (await request.json()) as {
          code: string;
          name: string;
          venue: string;
          category: EventItem["category"];
          startsAt: string;
          priceCents: number;
          seatsAvailable: number;
        };
        const created: EventItem = {
          id: "ev-created",
          ...body,
          createdAt: "2026-06-01T10:00:00.000Z",
          updatedAt: "2026-06-01T10:00:00.000Z",
        };
        events.push(created);
        return HttpResponse.json({ event: created }, { status: 201 });
      }),
    );

    renderApp({ initialEntries: ["/admin"], authUser: ADMIN_ACCOUNT, token: "jwt-admin" });

    await screen.findByText(/no upcoming events/i);
    await user.click(screen.getByRole("button", { name: /\+ create event/i }));

    const dialog = screen.getByRole("dialog");
    await user.type(within(dialog).getByLabelText(/event code/i), "jazz-2026");
    await user.type(within(dialog).getByLabelText(/event name/i), "Late Night Jazz");
    await user.type(within(dialog).getByLabelText(/venue/i), "Blue Note");
    await user.type(within(dialog).getByLabelText(/starts at/i), "2099-07-01T20:00");
    await user.type(within(dialog).getByLabelText(/ticket price/i), "45.50");
    await user.clear(within(dialog).getByLabelText(/initial seats/i));
    await user.type(within(dialog).getByLabelText(/initial seats/i), "80");

    await user.click(within(dialog).getByRole("button", { name: /^create event$/i }));

    expect(await screen.findByText("Late Night Jazz")).toBeInTheDocument();
    expect(screen.getByText("JAZZ-2026")).toBeInTheDocument();
  });
});
