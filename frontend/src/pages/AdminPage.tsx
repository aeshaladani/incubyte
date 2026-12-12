import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { EmptyState } from "../components/EmptyState";
import { useToast } from "../context/ToastContext";
import { ApiClientError, eventsApi } from "../lib/apiClient";
import {
  dollarsToCents,
  formatCents,
  formatLocalDateTime,
  localDateTimeToIsoUtc,
  toDateTimeLocalValue,
} from "../lib/format";
import type {
  CreateEventPayload,
  EventCategory,
  EventItem,
  UpdateEventPayload,
} from "../types/api";

interface EventFormState {
  code: string;
  name: string;
  venue: string;
  category: EventCategory;
  startsAtLocal: string;
  priceDollars: string;
  seatsAvailable: string;
}

const DEFAULT_FORM_STATE: EventFormState = {
  code: "",
  name: "",
  venue: "",
  category: "CONCERT",
  startsAtLocal: "",
  priceDollars: "",
  seatsAvailable: "50",
};

export function AdminPage() {
  const [page, setPage] = useState(1);
  const [formMode, setFormMode] = useState<"create" | "edit" | null>(null);
  const [editingEvent, setEditingEvent] = useState<EventItem | null>(null);
  const [formState, setFormState] = useState<EventFormState>(DEFAULT_FORM_STATE);
  const [formError, setFormError] = useState<string | null>(null);

  const [addSeatsEvent, setAddSeatsEvent] = useState<EventItem | null>(null);
  const [seatsToAdd, setSeatsToAdd] = useState("25");
  const [seatsError, setSeatsError] = useState<string | null>(null);

  const [eventToDelete, setEventToDelete] = useState<EventItem | null>(null);

  const queryClient = useQueryClient();
  const { notify } = useToast();

  const eventsQuery = useQuery({
    queryKey: ["events", "admin", page],
    queryFn: () => eventsApi.list(page, 12),
  });

  const invalidateEvents = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["events"] }),
      queryClient.invalidateQueries({ queryKey: ["events-search"] }),
    ]);
  };

  const createMutation = useMutation({
    mutationFn: (payload: CreateEventPayload) => eventsApi.create(payload),
    onSuccess: async () => {
      await invalidateEvents();
      notify({ variant: "success", title: "Event created" });
      setFormMode(null);
    },
    onError: (err: unknown) => {
      setFormError(err instanceof ApiClientError ? err.message : "Failed to create event.");
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateEventPayload }) =>
      eventsApi.update(id, payload),
    onSuccess: async () => {
      await invalidateEvents();
      notify({ variant: "success", title: "Event updated" });
      setFormMode(null);
      setEditingEvent(null);
    },
    onError: (err: unknown) => {
      setFormError(err instanceof ApiClientError ? err.message : "Failed to update event.");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => eventsApi.remove(id),
    onSuccess: async () => {
      await invalidateEvents();
      notify({ variant: "success", title: "Event deleted" });
      setEventToDelete(null);
    },
    onError: (err: unknown) => {
      notify({
        variant: "error",
        title: "Delete failed",
        description: err instanceof ApiClientError ? err.message : "Could not delete event.",
      });
      setEventToDelete(null);
    },
  });

  const addSeatsMutation = useMutation({
    mutationFn: ({ id, seats }: { id: string; seats: number }) => eventsApi.addSeats(id, seats),
    onSuccess: async (_data, variables) => {
      await invalidateEvents();
      notify({
        variant: "success",
        title: "Seats added",
        description: `Added ${String(variables.seats)} seats to ${addSeatsEvent?.name ?? "event"}.`,
      });
      setAddSeatsEvent(null);
    },
    onError: (err: unknown) => {
      setSeatsError(err instanceof ApiClientError ? err.message : "Could not add seats.");
    },
  });

  const openCreateModal = () => {
    setFormError(null);
    setEditingEvent(null);
    setFormState(DEFAULT_FORM_STATE);
    setFormMode("create");
  };

  const openEditModal = (event: EventItem) => {
    setFormError(null);
    setEditingEvent(event);
    setFormState({
      code: event.code,
      name: event.name,
      venue: event.venue,
      category: event.category,
      startsAtLocal: toDateTimeLocalValue(event.startsAt),
      priceDollars: (event.priceCents / 100).toFixed(2),
      seatsAvailable: String(event.seatsAvailable),
    });
    setFormMode("edit");
  };

  const handleFormSubmit = (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);

    const priceCents = dollarsToCents(formState.priceDollars);
    const startsAtIso = localDateTimeToIsoUtc(formState.startsAtLocal);

    if (formState.code.trim().length < 2 || formState.name.trim().length < 2) {
      setFormError("Event code and name must each be at least 2 characters.");
      return;
    }
    if (formState.venue.trim().length < 2) {
      setFormError("Venue must be at least 2 characters.");
      return;
    }
    if (!startsAtIso) {
      setFormError("Provide a valid start date and time.");
      return;
    }
    if (priceCents === undefined) {
      setFormError("Provide a valid non-negative price.");
      return;
    }

    if (formMode === "create") {
      const seats = Number(formState.seatsAvailable);
      if (!Number.isInteger(seats) || seats < 0) {
        setFormError("Initial seats must be a non-negative whole number.");
        return;
      }

      createMutation.mutate({
        code: formState.code.trim().toUpperCase(),
        name: formState.name.trim(),
        venue: formState.venue.trim(),
        category: formState.category,
        startsAt: startsAtIso,
        priceCents,
        seatsAvailable: seats,
      });
    } else if (formMode === "edit" && editingEvent) {
      // Never send seatsAvailable on PUT; seat inventory is managed solely via add-seats.
      updateMutation.mutate({
        id: editingEvent.id,
        payload: {
          code: formState.code.trim().toUpperCase(),
          name: formState.name.trim(),
          venue: formState.venue.trim(),
          category: formState.category,
          startsAt: startsAtIso,
          priceCents,
        },
      });
    }
  };

  const handleAddSeatsSubmit = (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSeatsError(null);
    const seats = Number(seatsToAdd);
    if (!Number.isInteger(seats) || seats < 1) {
      setSeatsError("Seats to add must be a whole number of at least 1.");
      return;
    }
    if (addSeatsEvent) {
      addSeatsMutation.mutate({ id: addSeatsEvent.id, seats });
    }
  };

  const events = eventsQuery.data?.events ?? [];
  const pagination = eventsQuery.data?.pagination;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-[#E5DFD3] pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-[#C84B31]">
            Admin Operations
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-[#121620]">Event Console</h1>
          <p className="mt-1 text-sm text-[#535C6E]">
            Create events, update schedule or pricing, replenish seat inventory, and remove
            listings.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center rounded-xl bg-[#C84B31] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#AE3D25]"
        >
          + Create event
        </button>
      </div>

      {eventsQuery.isLoading ? (
        <div className="h-48 animate-pulse rounded-2xl border border-[#E5DFD3] bg-white" />
      ) : eventsQuery.isError ? (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-900"
        >
          {eventsQuery.error instanceof ApiClientError
            ? eventsQuery.error.message
            : "Could not load admin events."}
        </div>
      ) : events.length === 0 ? (
        <EmptyState
          title="No upcoming events"
          description="Create your first upcoming event to start accepting bookings."
          action={
            <button
              type="button"
              onClick={openCreateModal}
              className="rounded-xl bg-[#C84B31] px-4 py-2 text-sm font-semibold text-white"
            >
              Create event
            </button>
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#E5DFD3] bg-white shadow-xs">
          <table className="min-w-full divide-y divide-[#EFE9DC] text-left text-sm">
            <thead className="bg-[#FAF8F4] font-mono text-xs uppercase tracking-wider text-[#535C6E]">
              <tr>
                <th className="px-4 py-3.5">Code</th>
                <th className="px-4 py-3.5">Event</th>
                <th className="px-4 py-3.5">Starts At</th>
                <th className="px-4 py-3.5">Price</th>
                <th className="px-4 py-3.5">Seats</th>
                <th className="px-4 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F5F0E6]">
              {events.map((event) => (
                <tr key={event.id} className="hover:bg-[#FAF8F4]/60">
                  <td className="px-4 py-3.5 font-mono text-xs font-semibold text-[#121620]">
                    {event.code}
                  </td>
                  <td className="px-4 py-3.5">
                    <p className="font-semibold text-[#121620]">{event.name}</p>
                    <p className="text-xs text-[#535C6E]">
                      {event.venue} · {event.category}
                    </p>
                  </td>
                  <td className="px-4 py-3.5 font-mono text-xs text-[#374151]">
                    {formatLocalDateTime(event.startsAt)}
                  </td>
                  <td className="px-4 py-3.5 font-mono font-semibold text-[#121620]">
                    {formatCents(event.priceCents)}
                  </td>
                  <td className="px-4 py-3.5 font-mono text-[#121620]">
                    {String(event.seatsAvailable)}
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <div className="inline-flex flex-wrap justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setSeatsError(null);
                          setSeatsToAdd("25");
                          setAddSeatsEvent(event);
                        }}
                        className="rounded-lg border border-[#D7CFC0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#121620] hover:bg-[#F3EFE6]"
                      >
                        Add seats
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(event)}
                        className="rounded-lg border border-[#D7CFC0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#121620] hover:bg-[#F3EFE6]"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setEventToDelete(event)}
                        className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100"
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pagination && pagination.totalPages > 1 ? (
        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            disabled={pagination.page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="rounded-xl border border-[#D7CFC0] bg-white px-4 py-2 text-sm font-semibold disabled:opacity-40"
          >
            Previous
          </button>
          <span className="font-mono text-xs text-[#535C6E]">
            Page {pagination.page} of {pagination.totalPages}
          </span>
          <button
            type="button"
            disabled={pagination.page >= pagination.totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="rounded-xl border border-[#D7CFC0] bg-white px-4 py-2 text-sm font-semibold disabled:opacity-40"
          >
            Next
          </button>
        </div>
      ) : null}

      {formMode !== null ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#121620]/50 p-4 backdrop-blur-xs"
          role="presentation"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-event-form-title"
            className="w-full max-w-lg rounded-2xl border border-[#E5DFD3] bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 id="admin-event-form-title" className="text-2xl font-bold text-[#121620]">
                {formMode === "create" ? "Create event" : `Edit ${editingEvent?.code ?? "event"}`}
              </h2>
              <button
                type="button"
                aria-label="Close event form"
                onClick={() => setFormMode(null)}
                className="rounded-lg p-1.5 text-sm text-[#535C6E] hover:bg-[#F3EFE6]"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleFormSubmit} className="mt-4 space-y-3.5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="admin-code" className="block text-xs font-semibold">
                    Event code
                  </label>
                  <input
                    id="admin-code"
                    type="text"
                    required
                    value={formState.code}
                    onChange={(e) => setFormState((s) => ({ ...s, code: e.target.value }))}
                    placeholder="ROCK-2026"
                    className="mt-1 w-full rounded-xl border border-[#D7CFC0] px-3 py-2 font-mono text-sm uppercase"
                  />
                </div>
                <div>
                  <label htmlFor="admin-category" className="block text-xs font-semibold">
                    Category
                  </label>
                  <select
                    id="admin-category"
                    value={formState.category}
                    onChange={(e) =>
                      setFormState((s) => ({
                        ...s,
                        category: e.target.value as EventCategory,
                      }))
                    }
                    className="mt-1 w-full rounded-xl border border-[#D7CFC0] bg-white px-3 py-2 text-sm"
                  >
                    <option value="CONCERT">CONCERT</option>
                    <option value="CONFERENCE">CONFERENCE</option>
                    <option value="SPORTS">SPORTS</option>
                    <option value="THEATRE">THEATRE</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="admin-name" className="block text-xs font-semibold">
                  Event name
                </label>
                <input
                  id="admin-name"
                  type="text"
                  required
                  value={formState.name}
                  onChange={(e) => setFormState((s) => ({ ...s, name: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-[#D7CFC0] px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label htmlFor="admin-venue" className="block text-xs font-semibold">
                  Venue
                </label>
                <input
                  id="admin-venue"
                  type="text"
                  required
                  value={formState.venue}
                  onChange={(e) => setFormState((s) => ({ ...s, venue: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-[#D7CFC0] px-3 py-2 text-sm"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="admin-starts-at" className="block text-xs font-semibold">
                    Starts at (local time)
                  </label>
                  <input
                    id="admin-starts-at"
                    type="datetime-local"
                    required
                    value={formState.startsAtLocal}
                    onChange={(e) => setFormState((s) => ({ ...s, startsAtLocal: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-[#D7CFC0] px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="admin-price" className="block text-xs font-semibold">
                    Ticket price ($)
                  </label>
                  <input
                    id="admin-price"
                    type="number"
                    min={0}
                    step="0.01"
                    required
                    value={formState.priceDollars}
                    onChange={(e) => setFormState((s) => ({ ...s, priceDollars: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-[#D7CFC0] px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {formMode === "create" ? (
                <div>
                  <label htmlFor="admin-seats" className="block text-xs font-semibold">
                    Initial seats available
                  </label>
                  <input
                    id="admin-seats"
                    type="number"
                    min={0}
                    step={1}
                    required
                    value={formState.seatsAvailable}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, seatsAvailable: e.target.value }))
                    }
                    className="mt-1 w-full rounded-xl border border-[#D7CFC0] px-3 py-2 text-sm"
                  />
                </div>
              ) : (
                <p className="text-xs text-[#535C6E]">
                  Seat inventory is preserved during edits. Use &ldquo;Add seats&rdquo; to increase
                  capacity.
                </p>
              )}

              {formError ? (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
                >
                  {formError}
                </div>
              ) : null}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFormMode(null)}
                  className="rounded-xl border border-[#D7CFC0] px-4 py-2 text-sm font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createMutation.isPending || updateMutation.isPending}
                  className="rounded-xl bg-[#121620] px-4 py-2 text-sm font-semibold text-white hover:bg-[#232B3E] disabled:opacity-50"
                >
                  {createMutation.isPending || updateMutation.isPending
                    ? "Saving..."
                    : formMode === "create"
                      ? "Create event"
                      : "Save changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {addSeatsEvent ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#121620]/50 p-4 backdrop-blur-xs"
          role="presentation"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-seats-title"
            className="w-full max-w-sm rounded-2xl border border-[#E5DFD3] bg-white p-6 shadow-2xl"
          >
            <h2 id="add-seats-title" className="text-xl font-bold text-[#121620]">
              Add seats to {addSeatsEvent.name}
            </h2>
            <p className="mt-1 text-xs text-[#535C6E]">
              Currently {String(addSeatsEvent.seatsAvailable)} seats available.
            </p>

            <form onSubmit={handleAddSeatsSubmit} className="mt-4 space-y-4">
              <div>
                <label htmlFor="seats-to-add" className="block text-xs font-semibold">
                  Seats to add
                </label>
                <input
                  id="seats-to-add"
                  type="number"
                  min={1}
                  step={1}
                  required
                  value={seatsToAdd}
                  onChange={(e) => setSeatsToAdd(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#D7CFC0] px-3 py-2 font-mono text-sm"
                />
              </div>

              {seatsError ? (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
                >
                  {seatsError}
                </div>
              ) : null}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAddSeatsEvent(null)}
                  className="rounded-xl border border-[#D7CFC0] px-4 py-2 text-sm font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addSeatsMutation.isPending}
                  className="rounded-xl bg-[#C84B31] px-4 py-2 text-sm font-semibold text-white hover:bg-[#AE3D25] disabled:opacity-50"
                >
                  {addSeatsMutation.isPending ? "Adding..." : "Add seats"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={eventToDelete !== null}
        title="Delete this event?"
        description={
          eventToDelete
            ? `Soft-deleting "${eventToDelete.name}" (${eventToDelete.code}) removes it from upcoming listings while keeping existing user bookings.`
            : ""
        }
        confirmLabel="Delete event"
        isPending={deleteMutation.isPending}
        onCancel={() => setEventToDelete(null)}
        onConfirm={() => {
          if (eventToDelete) {
            deleteMutation.mutate(eventToDelete.id);
          }
        }}
      />
    </div>
  );
}
