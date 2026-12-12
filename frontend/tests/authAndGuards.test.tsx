import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { server } from "./setup";
import { renderApp } from "./testUtils";

describe("Authentication & Route Guards", () => {
  it("redirects unauthenticated visitors from protected routes to /login", () => {
    renderApp({ initialEntries: ["/bookings"] });

    expect(screen.getByRole("heading", { name: /sign in/i })).toBeInTheDocument();
  });

  it("blocks standard USER from /admin with 403 view and allows ADMIN", async () => {
    const standardUser = {
      id: "u1",
      name: "Alice",
      email: "alice@example.com",
      role: "USER" as const,
      createdAt: "2026-06-01T10:00:00.000Z",
    };

    const { unmount } = renderApp({
      initialEntries: ["/admin"],
      authUser: standardUser,
      token: "user-jwt",
    });

    expect(screen.getByRole("heading", { name: /admin access required/i })).toBeInTheDocument();
    unmount();

    server.use(
      http.get("/api/events", () =>
        HttpResponse.json({
          events: [],
          pagination: { page: 1, limit: 12, total: 0, totalPages: 0 },
        }),
      ),
    );

    renderApp({
      initialEntries: ["/admin"],
      authUser: { ...standardUser, role: "ADMIN" },
      token: "admin-jwt",
    });

    expect(await screen.findByRole("heading", { name: /event console/i })).toBeInTheDocument();
  });

  it("validates login form inputs inline, shows server error, and logs in on valid credentials", async () => {
    const user = userEvent.setup();

    server.use(
      http.post("/api/auth/login", async ({ request }) => {
        const body = (await request.json()) as { email: string; password: string };
        if (body.password === "WrongPass1") {
          return HttpResponse.json(
            { error: { code: "UNAUTHORIZED", message: "Invalid email or password" } },
            { status: 401 },
          );
        }
        return HttpResponse.json({
          user: {
            id: "u1",
            name: "Alice",
            email: body.email,
            role: "USER",
            createdAt: "2026-06-01T10:00:00.000Z",
          },
          token: "valid-jwt-token",
        });
      }),
      http.get("/api/events", () =>
        HttpResponse.json({
          events: [],
          pagination: { page: 1, limit: 9, total: 0, totalPages: 0 },
        }),
      ),
    );

    renderApp({ initialEntries: ["/login"] });

    // Submit empty form -> inline validation
    await user.click(screen.getByRole("button", { name: /^sign in$/i }));
    expect(screen.getByText(/enter a valid email address/i)).toBeInTheDocument();
    expect(screen.getByText(/password is required/i)).toBeInTheDocument();

    // Submit wrong password -> server error alert
    await user.type(screen.getByLabelText(/email/i), "alice@example.com");
    await user.type(screen.getByLabelText(/password/i), "WrongPass1");
    await user.click(screen.getByRole("button", { name: /^sign in$/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/invalid email or password/i);

    // Submit valid password -> navigates to Events dashboard
    await user.clear(screen.getByLabelText(/password/i));
    await user.type(screen.getByLabelText(/password/i), "CorrectPass1");
    await user.click(screen.getByRole("button", { name: /^sign in$/i }));

    expect(
      await screen.findByRole("heading", { name: /discover live events/i }),
    ).toBeInTheDocument();
  });

  it("logs the user out centrally when an authenticated API call returns 401", async () => {
    server.use(
      http.get("/api/events", () =>
        HttpResponse.json(
          { error: { code: "UNAUTHORIZED", message: "Invalid or expired token" } },
          { status: 401 },
        ),
      ),
    );

    renderApp({
      initialEntries: ["/"],
      authUser: {
        id: "u1",
        name: "Alice",
        email: "alice@example.com",
        role: "USER",
        createdAt: "2026-06-01T10:00:00.000Z",
      },
      token: "expired-jwt",
    });

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /sign in/i })).toBeInTheDocument();
    });
    expect(window.localStorage.getItem("stagepass_auth")).toBeNull();
  });

  it("validates register form inputs and signs in upon registration", async () => {
    const user = userEvent.setup();

    server.use(
      http.post("/api/auth/register", async ({ request }) => {
        const body = (await request.json()) as { name: string; email: string };
        return HttpResponse.json(
          {
            user: {
              id: "u-new",
              name: body.name,
              email: body.email,
              role: "USER",
              createdAt: "2026-06-01T10:00:00.000Z",
            },
            token: "new-user-jwt",
          },
          { status: 201 },
        );
      }),
      http.get("/api/events", () =>
        HttpResponse.json({
          events: [],
          pagination: { page: 1, limit: 9, total: 0, totalPages: 0 },
        }),
      ),
    );

    renderApp({ initialEntries: ["/register"] });

    await user.click(screen.getByRole("button", { name: /create account/i }));
    expect(screen.getByText(/name must be at least 2 characters/i)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/full name/i), "Alex Rivera");
    await user.type(screen.getByLabelText(/email/i), "alex@example.com");
    await user.type(screen.getByLabelText(/password/i), "Password123");
    await user.click(screen.getByRole("button", { name: /create account/i }));

    expect(
      await screen.findByRole("heading", { name: /discover live events/i }),
    ).toBeInTheDocument();
  });
});
