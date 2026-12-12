import type {
  ApiErrorBody,
  ApiErrorDetail,
  AuthResponse,
  Booking,
  BookingWithEvent,
  CreateEventPayload,
  EventItem,
  EventSearchFilters,
  PaginatedEventsResponse,
  UpdateEventPayload,
} from "../types/api";

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: ApiErrorDetail[] | undefined;

  constructor(status: number, code: string, message: string, details?: ApiErrorDetail[]) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

type TokenGetter = () => string | null;
type UnauthorizedHandler = () => void;

let getToken: TokenGetter = () => null;
let onUnauthorized: UnauthorizedHandler = () => undefined;

export function configureApiAuth(
  tokenGetter: TokenGetter,
  unauthorizedHandler: UnauthorizedHandler,
) {
  getToken = tokenGetter;
  onUnauthorized = unauthorizedHandler;
}

function getBaseUrl(): string {
  const envUrl: unknown = import.meta.env.VITE_API_URL;
  if (typeof envUrl === "string") {
    return envUrl.replace(/\/+$/, "");
  }
  return "";
}

async function requestJson<T>(
  path: string,
  options: RequestInit & { skipUnauthorizedLogout?: boolean } = {},
): Promise<T> {
  const { skipUnauthorizedLogout = false, headers: customHeaders, ...rest } = options;
  const headers = new Headers(customHeaders);

  if (rest.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const token = getToken();
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(`${getBaseUrl()}${path}`, {
    ...rest,
    headers,
  });

  if (response.status === 204) {
    return undefined as T;
  }

  let parsed: unknown = null;
  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    parsed = await response.json();
  }

  if (!response.ok) {
    if (response.status === 401 && !skipUnauthorizedLogout) {
      onUnauthorized();
    }

    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "error" in parsed &&
      typeof (parsed as ApiErrorBody).error === "object"
    ) {
      const apiErr = (parsed as ApiErrorBody).error;
      throw new ApiClientError(response.status, apiErr.code, apiErr.message, apiErr.details);
    }

    if (response.status >= 502 && response.status <= 504) {
      throw new ApiClientError(
        response.status,
        "SERVICE_UNAVAILABLE",
        `Backend API unavailable (${String(response.status)}). Ensure the backend server and database are running.`,
      );
    }

    throw new ApiClientError(
      response.status,
      "HTTP_ERROR",
      `Request failed with status ${String(response.status)}`,
    );
  }

  return parsed as T;
}

export const authApi = {
  register(payload: { name: string; email: string; password: string }): Promise<AuthResponse> {
    return requestJson<AuthResponse>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
      skipUnauthorizedLogout: true,
    });
  },

  login(payload: { email: string; password: string }): Promise<AuthResponse> {
    return requestJson<AuthResponse>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
      skipUnauthorizedLogout: true,
    });
  },
};

export const eventsApi = {
  list(page = 1, limit = 9): Promise<PaginatedEventsResponse> {
    const params = new URLSearchParams({
      page: String(page),
      limit: String(limit),
    });
    return requestJson<PaginatedEventsResponse>(`/api/events?${params.toString()}`);
  },

  search(filters: EventSearchFilters): Promise<PaginatedEventsResponse> {
    const params = new URLSearchParams();
    if (filters.q) params.set("q", filters.q);
    if (filters.venue) params.set("venue", filters.venue);
    if (filters.category) params.set("category", filters.category);
    if (filters.dateFrom) params.set("dateFrom", filters.dateFrom);
    if (filters.dateTo) params.set("dateTo", filters.dateTo);
    if (filters.minPrice !== undefined) params.set("minPrice", String(filters.minPrice));
    if (filters.maxPrice !== undefined) params.set("maxPrice", String(filters.maxPrice));
    params.set("page", String(filters.page ?? 1));
    params.set("limit", String(filters.limit ?? 9));

    return requestJson<PaginatedEventsResponse>(`/api/events/search?${params.toString()}`);
  },

  getById(id: string): Promise<{ event: EventItem }> {
    return requestJson<{ event: EventItem }>(`/api/events/${id}`);
  },

  create(payload: CreateEventPayload): Promise<{ event: EventItem }> {
    return requestJson<{ event: EventItem }>("/api/events", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  update(id: string, payload: UpdateEventPayload): Promise<{ event: EventItem }> {
    return requestJson<{ event: EventItem }>(`/api/events/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },

  remove(id: string): Promise<void> {
    return requestJson<undefined>(`/api/events/${id}`, {
      method: "DELETE",
    });
  },

  addSeats(id: string, seats: number): Promise<{ event: EventItem }> {
    return requestJson<{ event: EventItem }>(`/api/events/${id}/add-seats`, {
      method: "POST",
      body: JSON.stringify({ seats }),
    });
  },

  book(id: string, tickets: number): Promise<{ booking: Booking }> {
    return requestJson<{ booking: Booking }>(`/api/events/${id}/book`, {
      method: "POST",
      body: JSON.stringify({ tickets }),
    });
  },
};

export const bookingsApi = {
  me(): Promise<{ bookings: BookingWithEvent[] }> {
    return requestJson<{ bookings: BookingWithEvent[] }>("/api/bookings/me");
  },

  cancel(id: string): Promise<{ booking: Booking }> {
    return requestJson<{ booking: Booking }>(`/api/bookings/${id}/cancel`, {
      method: "POST",
    });
  },
};
