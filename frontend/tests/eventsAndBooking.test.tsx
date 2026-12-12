import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import type { EventItem } from "../src/types/api";
import { server } from "./setup";
import { renderApp } from "./testUtils";

const AUTH_USER = {
  id: "u1",
  name: "Alice",
  email: "alice@example.com",
  role: "USER" as const,
  createdAt: "2026-06-01T10:00:00.000Z",
};

describe("Events Dashboard & Booking Modal", () => {
  it("disables Book button with explanatory tooltip for sold-out and started events", async () => {
    const events: EventItem[] = [
      {
        id: "ev-open",
        code: "OPEN-1",
        name: "Open Jazz Night",
        venue: "Blue Note",
        category: "CONCERT",
        startsAt: "2099-07-01T20:00:00.000Z",
        priceCents: 2500,
        seatsAvailable: 12,
        createdAt: "2026-06-01T10:00:00.000Z",
        updatedAt: "2026-06-01T10:00:00.000Z",
      },
      {
        id: "ev-sold",
        code: "SOLD-1",
        name: "Sold Out Derby",
        venue: "National Stadium",
        category: "SPORTS",
        startsAt: "2099-07-05T18:00:00.000Z",
        priceCents: 4000,
        seatsAvailable: 0,
        createdAt: "2026-06-01T10:00:00.000Z",
        updatedAt: "2026-06-01T10:00:00.000Z",
      },
      {
        id: "ev-past",
        code: "PAST-1",
        name: "Started Keynote",
        venue: "Convention Hall",
        category: "CONFERENCE",
        startsAt: "2020-01-01T10:00:00.000Z",
        priceCents: 1500,
        seatsAvailable: 5,
        createdAt: "2020-01-01T00:00:00.000Z",
        updatedAt: "2020-01-01T00:00:00.000Z",
      },
    ];

    server.use(
      http.get("/api/events", () =>
        HttpResponse.json({
          events,
          pagination: { page: 1, limit: 9, total: 3, totalPages: 1 },
        }),
      ),
    );

    renderApp({ initialEntries: ["/"], authUser: AUTH_USER, token: "jwt-1" });

    const openCard = (await screen.findByText("Open Jazz Night")).closest("article");
    const soldCard = screen.getByText("Sold Out Derby").closest("article");
    const pastCard = screen.getByText("Started Keynote").closest("article");

    if (!openCard || !soldCard || !pastCard) {
      throw new Error("Expected all three event cards to be rendered");
    }

    const openBtn = within(openCard).getByRole("button", { name: /^book$/i });
    const soldBtn = within(soldCard).getByRole("button", { name: /^book$/i });
    const pastBtn = within(pastCard).getByRole("button", { name: /^book$/i });

    expect(openBtn).toBeEnabled();
    expect(soldBtn).toBeDisabled();
    expect(soldBtn).toHaveAttribute("title", "Event is sold out");
    expect(pastBtn).toBeDisabled();
    expect(pastBtn).toHaveAttribute("title", "Event has already started");
  });

  it("opens booking modal, updates total with stepper, and confirms booking with cache invalidation", async () => {
    const user = userEvent.setup();
    let remainingSeats = 5;

    server.use(
      http.get("/api/events", () =>
        HttpResponse.json({
          events: [
            {
              id: "ev-1",
              code: "ROCK-1",
              name: "Arena Rock Live",
              venue: "Grand Arena",
              category: "CONCERT",
              startsAt: "2099-08-10T19:00:00.000Z",
              priceCents: 3500,
              seatsAvailable: remainingSeats,
              createdAt: "2026-06-01T10:00:00.000Z",
              updatedAt: "2026-06-01T10:00:00.000Z",
            },
          ],
          pagination: { page: 1, limit: 9, total: 1, totalPages: 1 },
        }),
      ),
      http.post("/api/events/ev-1/book", async ({ request }) => {
        const body = (await request.json()) as { tickets: number };
        remainingSeats -= body.tickets;
        return HttpResponse.json(
          {
            booking: {
              id: "b-1",
              userId: AUTH_USER.id,
              eventId: "ev-1",
              tickets: body.tickets,
              totalPriceCents: body.tickets * 3500,
              bookedAt: "2026-06-01T12:00:00.000Z",
              status: "CONFIRMED",
              cancelledAt: null,
            },
          },
          { status: 201 },
        );
      }),
    );

    renderApp({ initialEntries: ["/"], authUser: AUTH_USER, token: "jwt-1" });

    const bookBtn = await screen.findByRole("button", { name: /^book$/i });
    await user.click(bookBtn);

    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByTestId("booking-total-price")).toHaveTextContent("$35.00");

    await user.click(within(dialog).getByRole("button", { name: /increase tickets/i }));
    await user.click(within(dialog).getByRole("button", { name: /increase tickets/i }));
    expect(within(dialog).getByTestId("booking-total-price")).toHaveTextContent("$105.00");

    await user.click(within(dialog).getByRole("button", { name: /confirm booking/i }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(await screen.findByText(/2 seats available/i)).toBeInTheDocument();
  });

  it("queries /api/events/search when search filters are applied", async () => {
    const user = userEvent.setup();
    let capturedUrl = "";

    server.use(
      http.get("/api/events", () =>
        HttpResponse.json({
          events: [],
          pagination: { page: 1, limit: 9, total: 0, totalPages: 0 },
        }),
      ),
      http.get("/api/events/search", ({ request }) => {
        capturedUrl = request.url;
        return HttpResponse.json({
          events: [
            {
              id: "ev-search",
              code: "CONF-9",
              name: "TypeScript Summit",
              venue: "Tech Center",
              category: "CONFERENCE",
              startsAt: "2099-09-12T09:00:00.000Z",
              priceCents: 5000,
              seatsAvailable: 40,
              createdAt: "2026-06-01T10:00:00.000Z",
              updatedAt: "2026-06-01T10:00:00.000Z",
            },
          ],
          pagination: { page: 1, limit: 9, total: 1, totalPages: 1 },
        });
      }),
    );

    renderApp({ initialEntries: ["/"], authUser: AUTH_USER, token: "jwt-1" });

    await screen.findByText(/no upcoming events found/i);
    await user.type(screen.getByLabelText(/event name/i), "TypeScript");
    await user.selectOptions(screen.getByLabelText(/category/i), "CONFERENCE");
    await user.type(screen.getByLabelText(/min price/i), "25");
    await user.click(screen.getByRole("button", { name: /apply filters/i }));

    expect(await screen.findByText("TypeScript Summit")).toBeInTheDocument();
    expect(capturedUrl).toContain("q=TypeScript");
    expect(capturedUrl).toContain("category=CONFERENCE");
    expect(capturedUrl).toContain("minPrice=2500");
  });
});
