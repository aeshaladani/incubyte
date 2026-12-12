import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useRef, useState } from "react";
import { useToast } from "../context/ToastContext";
import { ApiClientError, eventsApi } from "../lib/apiClient";
import { formatCents, formatLocalDateTime } from "../lib/format";
import type { EventItem } from "../types/api";

interface BookingModalProps {
  event: EventItem | null;
  onClose: () => void;
}

export function BookingModal({ event, onClose }: BookingModalProps) {
  const titleId = useId();
  const [tickets, setTickets] = useState(1);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const decreaseBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!event) return;
    setTickets(1);
    setErrorMessage(null);
    decreaseBtnRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [event, onClose]);

  const mutation = useMutation({
    mutationFn: ({ eventId, count }: { eventId: string; count: number }) =>
      eventsApi.book(eventId, count),
    onSuccess: async (_data, variables) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["events"] }),
        queryClient.invalidateQueries({ queryKey: ["events-search"] }),
        queryClient.invalidateQueries({ queryKey: ["bookings", "me"] }),
      ]);
      notify({
        variant: "success",
        title: "Booking confirmed",
        description: `Reserved ${String(variables.count)} ${variables.count === 1 ? "ticket" : "tickets"} for ${event?.name ?? "event"}.`,
      });
      onClose();
    },
    onError: (err: unknown) => {
      if (err instanceof ApiClientError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage("Could not complete your booking. Please try again.");
      }
    },
  });

  if (!event) {
    return null;
  }

  const maxSeats = Math.max(1, event.seatsAvailable);
  const totalPriceCents = event.priceCents * tickets;

  const handleStep = (delta: number) => {
    setErrorMessage(null);
    setTickets((prev) => Math.min(maxSeats, Math.max(1, prev + delta)));
  };

  const handleSubmit = (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!Number.isInteger(tickets) || tickets < 1 || tickets > event.seatsAvailable) {
      setErrorMessage(
        `Please select between 1 and ${String(event.seatsAvailable)} available tickets.`,
      );
      return;
    }
    mutation.mutate({ eventId: event.id, count: tickets });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#121620]/55 p-4 backdrop-blur-xs"
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-md rounded-2xl border border-[#E5DFD3] bg-white p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-mono text-xs uppercase tracking-wider text-[#C84B31]">
              {event.code} · {event.category}
            </p>
            <h2 id={titleId} className="mt-1 text-2xl font-bold text-[#121620]">
              {event.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close booking modal"
            className="rounded-lg p-1.5 text-sm text-[#535C6E] hover:bg-[#F3EFE6] hover:text-[#121620]"
          >
            ✕
          </button>
        </div>

        <div className="mt-3 rounded-xl bg-[#FAF8F4] px-4 py-3 text-sm text-[#374151]">
          <p className="font-medium text-[#121620]">{event.venue}</p>
          <p className="mt-0.5 text-xs text-[#535C6E]">{formatLocalDateTime(event.startsAt)}</p>
          <p className="mt-1 font-mono text-xs text-[#535C6E]">
            {formatCents(event.priceCents)} / ticket · {String(event.seatsAvailable)} seats left
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="ticket-quantity" className="block text-sm font-semibold text-[#121620]">
              Number of tickets
            </label>
            <div className="mt-2 flex items-center gap-3">
              <button
                ref={decreaseBtnRef}
                type="button"
                onClick={() => handleStep(-1)}
                disabled={tickets <= 1 || mutation.isPending}
                aria-label="Decrease tickets"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#D7CFC0] bg-white text-lg font-bold text-[#121620] transition hover:bg-[#F3EFE6] disabled:cursor-not-allowed disabled:opacity-40"
              >
                −
              </button>
              <input
                id="ticket-quantity"
                type="number"
                min={1}
                max={event.seatsAvailable}
                value={tickets}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setErrorMessage(null);
                  setTickets(Number.isNaN(val) ? 1 : val);
                }}
                className="h-10 w-20 rounded-xl border border-[#D7CFC0] text-center font-mono text-base font-semibold text-[#121620]"
              />
              <button
                type="button"
                onClick={() => handleStep(1)}
                disabled={tickets >= event.seatsAvailable || mutation.isPending}
                aria-label="Increase tickets"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#D7CFC0] bg-white text-lg font-bold text-[#121620] transition hover:bg-[#F3EFE6] disabled:cursor-not-allowed disabled:opacity-40"
              >
                +
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-[#EFE9DC] pt-4">
            <span className="text-sm text-[#535C6E]">Total price</span>
            <span
              data-testid="booking-total-price"
              className="font-mono text-xl font-bold text-[#121620]"
            >
              {formatCents(totalPriceCents)}
            </span>
          </div>

          {errorMessage ? (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800"
            >
              {errorMessage}
            </div>
          ) : null}

          <div className="flex justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={mutation.isPending}
              className="rounded-xl border border-[#D7CFC0] bg-white px-4 py-2.5 text-sm font-semibold text-[#121620] hover:bg-[#F3EFE6]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={mutation.isPending}
              className="rounded-xl bg-[#C84B31] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#AE3D25] disabled:opacity-50"
            >
              {mutation.isPending ? "Booking..." : "Confirm booking"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
